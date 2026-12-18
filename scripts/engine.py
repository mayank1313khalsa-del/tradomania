#!/usr/bin/env python3
"""Tradomania engine: runs the 11 desks of the Day Trader skill on India (NSE) and crypto.

  python3 scripts/engine.py                # writes site/data/*.json, reads/writes state/*.json

Desks, in order (the same chain as the setup guide):
   1 Scanner       the repo's own trader-scanner (orb + daily) on the whole list
   2 News          the repo's own trader-news (Google News / Yahoo headlines) for the candidates
   3 Entry         opening range and first close above it, per symbol
   4 Exit          stop and target for every pattern variant
   5 Time Machine  bootstrap replays of the rest of the session (same time of day, last 60 days)
                   and the same rule on every past session
   6 Budget        position size from your max loss, budget and caps
   7 Risk          PASS / BLOCK against every rule in trader/config.json
   8 Broker        paper only: opens and manages simulated trades, keeps a public journal
   9 Alerts        stops, targets, the bell, flat-by, new hits, volume spikes
  10 Analyst       trend, momentum, volatility and 52-week range from daily bars
  11 Big money     unusual volume versus the same time of day on past sessions

Free, unofficial Yahoo Finance data; it can lag. A simulation is not a prediction.
Educational only. Not investment advice.
"""
import concurrent.futures as cf
import datetime as dt
import json
import math
import os
import re
import subprocess
import sys
import time
import urllib.parse
import urllib.request

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "site", "data")
STATE = os.path.join(ROOT, "state")
UA = {"User-Agent": "Mozilla/5.0 (tradomania engine)"}
IST = dt.timezone(dt.timedelta(hours=5, minutes=30))
UTC = dt.timezone.utc
HOSTS = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"]
REPLAYS = int(os.environ.get("TM_REPLAYS", "20000"))       # per symbol, shared by all variants
DEEP_REPLAYS = int(os.environ.get("TM_DEEP", "100000"))     # for the final candidates
SEED = 19
LOG = []
T0 = time.time()


def log(desk, msg):
    LOG.append({"t": round(time.time() - T0, 2), "desk": desk, "msg": msg})
    print("[%6.1fs] %-12s %s" % (time.time() - T0, desk, msg), flush=True)


# ----------------------------------------------------------------- data
def chart(sym, rng, interval):
    q = urllib.parse.quote(sym)
    last = None
    for host in HOSTS:
        for attempt in range(2):
            url = "https://%s/v8/finance/chart/%s?range=%s&interval=%s" % (host, q, rng, interval)
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=20) as r:
                    res = json.load(r)["chart"]["result"]
                if res:
                    return res[0]
            except Exception as e:
                last = e
                time.sleep(0.4 + attempt)
    print("skip %s %s: %s" % (sym, interval, last), file=sys.stderr)
    return None


def r(x, nd=2):
    return None if x is None or (isinstance(x, float) and not math.isfinite(x)) else round(float(x), nd)


def nd_for(p):
    return 2 if not p or p >= 1 else 4 if p >= 0.01 else 8


def group_days(res, tz):
    ts = res.get("timestamp") or []
    q = res["indicators"]["quote"][0]
    days = {}
    for i, t in enumerate(ts):
        o, h, l, c = q["open"][i], q["high"][i], q["low"][i], q["close"][i]
        if None in (o, h, l, c):
            continue
        w = dt.datetime.fromtimestamp(t, tz)
        d = days.setdefault(w.strftime("%Y-%m-%d"), {"d": w.strftime("%Y-%m-%d"), "t": [], "b": [], "v": []})
        m = w.hour * 60 + w.minute
        m -= m % 5  # the live, unfinished bar carries the current time; put it in its 5-minute slot
        if d["t"] and d["t"][-1] == m:
            d["b"][-1] = [d["b"][-1][0], max(d["b"][-1][1], h), min(d["b"][-1][2], l), c]
            d["v"][-1] += int(q["volume"][i] or 0)
            continue
        d["t"].append(m)
        d["b"].append([o, h, l, c])
        d["v"].append(int(q["volume"][i] or 0))
    return [days[k] for k in sorted(days)]


def quote(res):
    m = res["meta"]
    price = m.get("regularMarketPrice")
    pct = m.get("regularMarketChangePercent")
    prev = m.get("chartPreviousClose") or m.get("previousClose")
    if pct is not None and price:
        prev = price / (1 + pct / 100.0)
    return {"price": price, "prev": prev, "chg": (price - prev) / prev * 100 if price and prev else None,
            "high": m.get("regularMarketDayHigh"), "low": m.get("regularMarketDayLow"),
            "vol": m.get("regularMarketVolume") or 0, "time": m.get("regularMarketTime")}


def daily_arrays(res):
    q = res["indicators"]["quote"][0]
    rows = [(c, h, l, v) for c, h, l, v in zip(q["close"], q["high"], q["low"], q["volume"]) if c is not None and h is not None and l is not None]
    if not rows:
        return None
    a = np.array(rows, dtype=float)
    return {"c": a[:, 0], "h": a[:, 1], "l": a[:, 2], "v": a[:, 3]}


def fetch(kind, item):
    if kind == "indices":
        res = chart(item["sym"], "1d", "5m")
        return kind, item, res, None, IST
    if kind == "stocks":
        y, tz, rng = item["sym"] + ".NS", IST, "60d"
    else:
        y, tz, rng = item["sym"] + "-USD", UTC, "30d"
    res = chart(y, rng, "5m")
    daily = chart(y, "1y", "1d")
    return kind, item, res, daily, tz


# ----------------------------------------------------------------- desks
def run_skill(args, market):
    env = dict(os.environ, TRADER_MARKET=market)
    cmd = [sys.executable] + args
    try:
        p = subprocess.run(cmd, env=env, cwd=ROOT, capture_output=True, text=True, timeout=900)
        s = p.stdout.strip()
        return json.loads(s) if s.startswith("{") else None
    except Exception as e:
        print("skill failed %s: %s" % (args[0], e), file=sys.stderr)
        return None


def analyst(D):
    """Desk 10: trend, momentum, volatility and range from a year of daily closes."""
    if not D or len(D["c"]) < 30:
        return None
    c, h, l = D["c"], D["h"], D["l"]
    price = c[-1]
    sma = lambda n: float(c[-n:].mean()) if len(c) >= n else None
    s20, s50, s200 = sma(20), sma(50), sma(200)
    d = np.diff(c[-15:])
    up, dn = d[d > 0].sum(), -d[d < 0].sum()
    rsi = 100.0 if dn == 0 else 100 - 100 / (1 + up / dn)
    tr = np.maximum(h[1:] - l[1:], np.maximum(abs(h[1:] - c[:-1]), abs(l[1:] - c[:-1])))
    atr = float(tr[-14:].mean())
    ret = lambda n: float(price / c[-n - 1] - 1) * 100 if len(c) > n else None
    hi52, lo52 = float(h[-250:].max()), float(l[-250:].min())
    trend = sum([price > (s20 or 0), (s20 or 0) > (s50 or 0), (s50 or 0) > (s200 or 0) if s200 else 0])
    vol20 = float(np.std(np.diff(np.log(c[-21:]))) * math.sqrt(252) * 100)
    return {"sma20": r(s20), "sma50": r(s50), "sma200": r(s200), "rsi": r(rsi, 1), "atr_pct": r(atr / price * 100),
            "ret_1w": r(ret(5)), "ret_1m": r(ret(21)), "ret_3m": r(ret(63)), "ret_1y": r(ret(len(c) - 2)),
            "hi52": r(hi52), "lo52": r(lo52), "from_hi52": r((price / hi52 - 1) * 100), "trend": int(trend),
            "vol_annual": r(vol20, 1), "avg_vol20": float(D["v"][-21:-1].mean()) if len(D["v"]) > 21 else None}


def big_money(days, start):
    """Desk 11: today's volume so far versus the same time of day on past sessions."""
    if len(days) < 6:
        return None
    today = days[-1]
    if not today["t"]:
        return None
    upto = today["t"][-1]
    now_vol = sum(today["v"])
    past = []
    for d in days[:-1][-20:]:
        past.append(sum(v for t, v in zip(d["t"], d["v"]) if t <= upto))
    past = [p for p in past if p > 0]
    if not past:
        return None
    base = float(np.median(past))
    return {"ratio": r(now_vol / base if base else None), "today": now_vol, "usual": int(base), "upto": upto}


def pool_ratios(days, full):
    """Ratios [o,h,l,c] / previous close, keyed by minute of day, from full past sessions."""
    by = {}
    for d in days:
        if len(d["b"]) < full - 1:
            continue
        b = d["b"]
        for i in range(1, len(b)):
            pc = b[i - 1][3]
            if pc:
                by.setdefault(d["t"][i], []).append([b[i][0] / pc, b[i][1] / pc, b[i][2] / pc, b[i][3] / pc])
    return {k: np.array(v) for k, v in by.items()}


def simulate(by, entry, minutes, n, rng):
    """Bootstrap n paths of (high, low, close) per future bar, drawn from the same time of day +-2 bars."""
    steps = []
    for m in minutes:
        cand = [by[k] for k in range(m - 10, m + 11, 5) if k in by]
        if cand:
            steps.append(np.concatenate(cand))
    if not steps:
        return None
    H = np.empty((n, len(steps)))
    L = np.empty((n, len(steps)))
    C = np.empty((n, len(steps)))
    p = np.full(n, entry, dtype=float)
    for j, pool in enumerate(steps):
        pick = pool[rng.integers(0, len(pool), n)]
        H[:, j] = p * pick[:, 1]
        L[:, j] = p * pick[:, 2]
        p = p * pick[:, 3]
        C[:, j] = p
    return H, L, C


def evaluate(H, L, C, entry, stop, target):
    """Stop first, then target, bar by bar (a bar touching both counts as the stop)."""
    n, k = C.shape
    hs = L <= stop
    ht = H >= target
    first_s = np.where(hs.any(1), hs.argmax(1), k)
    first_t = np.where(ht.any(1), ht.argmax(1), k)
    stop_first = (first_s <= first_t) & (first_s < k)
    tgt_first = (first_t < first_s)
    neither = ~stop_first & ~tgt_first
    risk = entry - stop
    R = np.where(stop_first, -1.0, np.where(tgt_first, (target - entry) / risk, (C[:, -1] - entry) / risk))
    return {"tf": float(tgt_first.mean()), "sf": float(stop_first.mean()), "nei": float(neither.mean()),
            "ev": float(R.mean()), "R": R}


def verdict(tf, sf, tR):
    side = tf + sf
    if side <= 0:
        return "Too few replays hit either side"
    share, be = tf / side * 100, 100 / (1 + tR)
    a = share - be
    if abs(a) < 5:
        return "Close to a coin flip" if tR == 1 else "Close to break-even"
    return ("Leans toward the " if abs(a) < 15 else "Strongly toward the ") + ("target" if a > 0 else "stop")


def history(days, full, start, or_min, until, stop_kind, stop_val, tR, mode, at_min, win_a, win_b):
    """The same rule on every past full session: what really happened."""
    res = {"fired": 0, "t": 0, "s": 0, "n": 0, "R": 0.0}
    for d in days:
        if len(d["b"]) < full - 1:
            continue
        b, t = d["b"], d["t"]
        orb = [x for x, m in zip(b, t) if m < start + or_min]
        if not orb:
            continue
        hi, lo = max(x[1] for x in orb), min(x[2] for x in orb)
        ei = -1
        if mode == "orb":
            for i in range(len(b)):
                end = t[i] + 5
                if t[i] < start + or_min or end > win_b:
                    continue
                if end >= win_a and b[i][3] > hi:
                    ei = i
                    break
        else:  # enter at the same time of day as now
            for i in range(len(b)):
                if t[i] + 5 >= at_min:
                    ei = i
                    break
        if ei < 0:
            continue
        e = b[ei][3]
        s = (hi + lo) / 2 if stop_kind == "or_mid" else lo if stop_kind == "or_low" else e * (1 - stop_val / 100)
        if e - s <= 0:
            continue
        tg = e + tR * (e - s)
        res["fired"] += 1
        out = 0
        last = e
        for j in range(ei + 1, len(b)):
            if t[j] + 5 > until:
                break
            last = b[j][3]
            if b[j][2] <= s:
                out = -1
                break
            if b[j][1] >= tg:
                out = 1
                break
        if out == 1:
            res["t"] += 1
            res["R"] += tR
        elif out == -1:
            res["s"] += 1
            res["R"] -= 1
        else:
            res["n"] += 1
            res["R"] += (last - e) / (e - s)
    res["avgR"] = r(res["R"] / res["fired"], 3) if res["fired"] else None
    res["R"] = r(res["R"], 2)
    return res


def size(rules, entry, stop, crypto):
    risk = entry - stop
    budget = float(rules["budget"])
    avail = budget * (1 - float(rules.get("cash_buffer_pct", 0)) / 100)
    cap = min(float(rules["max_loss_per_trade_usd"]) / risk,
              budget * float(rules.get("max_position_pct", 100)) / 100 / entry,
              float(rules.get("max_order_usd") or 1e18) / entry, avail / entry)
    qty = math.floor(cap * 1e6) / 1e6 if crypto else math.floor(cap)
    return max(qty, 0)


def hm(m):
    h, mm = divmod(int(m), 60)
    return "%d:%02d %s" % (h % 12 or 12, mm, "AM" if h < 12 else "PM")


def tmin(s):
    h, m = (s or "0:0").split(":")
    return int(h) * 60 + int(m)


# ----------------------------------------------------------------- main per-symbol pipeline
def tm_symbol(sym, kind, days, rules, now_min, in_session, scan_hit, n, rng, deep=False):
    crypto = kind == "crypto"
    start, full, or_min = (0, 288, 15) if crypto else (555, 75, 15)
    win_a, win_b = tmin(rules["no_entries_before"]), tmin(rules["no_entries_after"])
    until = tmin(rules["flat_by"])
    past = days[:-1]
    if len([d for d in past if len(d["b"]) >= full - 1]) < 15:
        return None
    by = pool_ratios(past, full)
    today = days[-1]
    if in_session and today["b"] and win_a <= now_min <= win_b:
        mode, entry_min = "now", today["t"][-1] + 5
        entry = today["b"][-1][3]
        orb = [x for x, m in zip(today["b"], today["t"]) if m < start + or_min]
        OR = (max(x[1] for x in orb), min(x[2] for x in orb)) if orb else None
    else:  # plan for the next session's first entry window
        mode, entry_min = "next", win_a
        entry = (today["b"][-1][3] if today["b"] else None)
        OR = None
    if not entry:
        return None
    minutes = list(range(entry_min, until, 5))
    if len(minutes) < 3:
        return None
    sim = simulate(by, entry, minutes, n, rng)
    if not sim:
        return None
    H, L, C = sim
    variants = []
    stops = [("pct", 0.5), ("pct", 1.0), ("pct", 1.5)]
    if OR and OR[1] < entry:
        stops = [("or_mid", None), ("or_low", None)] + stops
    for sk, sv in stops:
        stop = (OR[0] + OR[1]) / 2 if sk == "or_mid" else OR[1] if sk == "or_low" else entry * (1 - sv / 100)
        if entry - stop <= 0:
            continue
        for tR in (1.0, 1.5, 2.0):
            target = entry + tR * (entry - stop)
            e = evaluate(H, L, C, entry, stop, target)
            hist = history(past, full, start, or_min, until, sk, sv or 1.0, tR,
                           "orb" if sk.startswith("or") else "time", entry_min, win_a, win_b)
            variants.append({"stop_kind": sk, "stop_pct": sv, "tR": tR, "entry": entry, "stop": stop, "target": target,
                             "tf": e["tf"], "sf": e["sf"], "nei": e["nei"], "ev": e["ev"], "hist": hist,
                             "_R": e["R"]})
    if not variants:
        return None
    # best variant: replay EV, nudged toward what really happened on past sessions
    def score(v):
        h = v["hist"]
        hev = h["avgR"] if h["avgR"] is not None and h["fired"] >= 8 else 0
        return v["ev"] * 0.7 + hev * 0.3
    best = max(variants, key=score)
    out = {"mode": mode, "entry_min": entry_min, "until": until, "replays": n, "variants_tested": len(variants),
           "sessions": len([d for d in past if len(d["b"]) >= full - 1]), "OR": [r(OR[0], 6), r(OR[1], 6)] if OR else None}
    nd = nd_for(entry)
    out["best"] = {k: (r(v, nd) if k in ("entry", "stop", "target") else r(v, 4) if isinstance(v, float) else v)
                   for k, v in best.items() if not k.startswith("_")}
    out["best"]["verdict"] = verdict(best["tf"], best["sf"], best["tR"])
    out["best"]["score"] = r(score(best), 4)
    out["table"] = [{"stop": ("OR mid" if v["stop_kind"] == "or_mid" else "OR low" if v["stop_kind"] == "or_low" else "%.1f%%" % v["stop_pct"]),
                     "tR": v["tR"], "tf": r(v["tf"], 3), "sf": r(v["sf"], 3), "ev": r(v["ev"], 3),
                     "hist_fired": v["hist"]["fired"], "hist_avgR": v["hist"]["avgR"]} for v in variants]
    if deep:
        # fan chart: percentile bands of the close and 40 sample paths, for the page
        idx = np.linspace(0, C.shape[1] - 1, min(C.shape[1], 40)).astype(int)
        Cs = C[:, idx]
        out["fan"] = {"minutes": [minutes[i] + 5 for i in idx],
                      "p5": [r(x, nd) for x in np.percentile(Cs, 5, 0)], "p25": [r(x, nd) for x in np.percentile(Cs, 25, 0)],
                      "p50": [r(x, nd) for x in np.percentile(Cs, 50, 0)], "p75": [r(x, nd) for x in np.percentile(Cs, 75, 0)],
                      "p95": [r(x, nd) for x in np.percentile(Cs, 95, 0)],
                      "paths": [[r(x, nd) for x in Cs[i]] for i in range(0, min(len(Cs), 40))]}
        Rb = best["_R"]
        hist_bins = np.histogram(np.clip(Rb, -1.5, best["tR"] + 0.5), bins=24)
        out["hist_R"] = {"counts": [int(x) for x in hist_bins[0]], "edges": [r(x, 3) for x in hist_bins[1]]}
    return out


NEG = re.compile(r"\b(cut|cuts|downgrade|falls?|fell|slump|slumps|plunge|probe|loss|losses|sell|penalty|fraud|raid|weak|drop|drops|decline|declines|lower|resign|default|ban)\b", re.I)
POS = re.compile(r"\b(raise[sd]?|upgrade[sd]?|beat|beats|surge[sd]?|gain[s]?|jump[s]?|record|wins?|order[s]?|rall(y|ies)|soar[s]?|buy|strong|approval|approves|profit|higher|expands?|bags?)\b", re.I)


JUNK = re.compile(r"exchange rate|converter|calculator|price prediction|live price|to [A-Z]{2,10} -", re.I)


def sentiment(title):
    p, n = len(POS.findall(title)), len(NEG.findall(title))
    return 1 if p > n else -1 if n > p else 0


# ----------------------------------------------------------------- paper broker
def load_state(name, default):
    try:
        with open(os.path.join(STATE, name)) as fh:
            return json.load(fh)
    except Exception:
        return default


# Estimated charges, the same schedule as the site (site/js/core/fin.js, checked 2026-12-18):
# India intraday at a typical discount broker, crypto at a standard 0.1 % spot fee.
INDIA_COSTS = {"brokerage_pct": 0.0003, "brokerage_cap": 20.0, "stt_sell_pct": 0.00025, "stamp_buy_pct": 0.00003,
               "exchange_pct": 0.0000297, "sebi_pct": 0.000001, "gst_pct": 0.18}
CRYPTO_FEE_PCT = 0.001


def fill_costs(crypto, side, qty, price):
    """Charges for one fill, rounded to 4 places like the site."""
    value = abs(qty * price)
    if value <= 0:
        return 0.0
    if crypto:
        return round(value * CRYPTO_FEE_PCT, 4)
    c = INDIA_COSTS
    brokerage = min(c["brokerage_cap"], value * c["brokerage_pct"])
    exchange, sebi = value * c["exchange_pct"], value * c["sebi_pct"]
    stt = value * c["stt_sell_pct"] if side == "sell" else 0.0
    stamp = value * c["stamp_buy_pct"] if side == "buy" else 0.0
    gst = (brokerage + exchange + sebi) * c["gst_pct"]
    return round(brokerage + stt + exchange + sebi + stamp + gst, 4)


def round_trip_costs(crypto, qty, entry, exit_px):
    return round(fill_costs(crypto, "buy", qty, entry) + fill_costs(crypto, "sell", qty, exit_px), 4)


def exit_from_bars(p, bars, flat):
    """Where a position's bracket closed, from the 5-minute bars of its own day.

    Only bars that start at or after the entry (the close of the bar it was opened on) count, so
    nothing that happened before the entry can stop it out or reach the target. The stop is checked
    first on every bar. A bar that opens below the stop fills at that open (a gap), not at the stop.
    The target fills at the target. Returns (price, why) or (None, None)."""
    if not bars:
        return None, None
    start = p["opened_min"] + 5
    for t, bar in zip(bars["t"], bars["b"]):
        if t < start:
            continue
        if t + 5 > flat:
            break
        if bar[2] <= p["stop"]:
            px = min(p["stop"], bar[0])
            return px, ("Stop hit at %s" % hm(t + 5)) + (" (opened below the stop)" if px < p["stop"] else "")
        if bar[1] >= p["target"]:
            return p["target"], "Target hit at %s" % hm(t + 5)
    return None, None


def flat_price(p, bars, flat):
    """The close of the last bar that ended by the flat-by time, or None."""
    if not bars:
        return None
    px = None
    for t, bar in zip(bars["t"], bars["b"]):
        if t + 5 <= flat:
            px = bar[3]
    return px


def broker(book, picks, prices, bars_by_day, rules, now_local, today_key, crypto, in_session, events):
    """Desk 8: paper only. Opens the top picks that PASS, manages stops/targets/flat-by from 5-minute bars.

    bars_by_day: {sym: {day: {"t": [...], "b": [...]}}} for the last sessions, so a position is
    always judged on the bars of the day it was opened. Estimated costs come off the cash."""
    cur = "$" if crypto else "₹"
    book.setdefault("cash", float(rules["budget"]))
    book.setdefault("start", float(rules["budget"]))
    book.setdefault("open", [])
    book.setdefault("closed", [])
    book.setdefault("curve", [])
    book.setdefault("days", {})
    now_min = now_local.hour * 60 + now_local.minute
    flat = tmin(rules["flat_by"])
    # manage open positions
    still = []
    for p in book["open"]:
        sym = p["sym"]
        bars = (bars_by_day.get(sym) or {}).get(p["day"])
        exit_px, why = exit_from_bars(p, bars, flat)
        if exit_px is None and (p["day"] != today_key or now_min >= flat):
            fp = flat_price(p, bars, flat)
            if fp is not None:
                exit_px, why = fp, "Closed at the flat-by time %s" % hm(flat)
            else:
                exit_px, why = prices.get(sym, p["entry"]), "Closed after the flat-by time %s at the last price" % hm(flat)
        if exit_px is None:
            p["last"] = prices.get(sym, p["entry"])
            p["upnl"] = round((p["last"] - p["entry"]) * p["qty"], 2)
            still.append(p)
            continue
        pnl = round((exit_px - p["entry"]) * p["qty"], 2)
        costs = round_trip_costs(crypto, p["qty"], p["entry"], exit_px)
        net = round(pnl - costs, 2)
        risk = (p["entry"] - p["stop"]) * p["qty"]
        rr = (exit_px - p["entry"]) / (p["entry"] - p["stop"])
        book["cash"] += exit_px * p["qty"] - costs
        c = dict(p, exit=exit_px, pnl=pnl, costs=costs, net=net, R=round(rr, 2), R_net=round(net / risk, 2) if risk > 0 else None,
                 why_exit=why, closed_at=now_local.isoformat(timespec="minutes"))
        c.pop("last", None)
        c.pop("upnl", None)
        book["closed"].append(c)
        day = book["days"].setdefault(p["day"], {"trades": 0, "pnl": 0.0})
        day["pnl"] = round(day["pnl"] + net, 2)
        events.append({"kind": "exit", "sym": sym, "text": "%s %s: %s, %s%s after estimated costs (%+.2fR before costs)" % (
            "Sold", sym, why, "+" if net >= 0 else "−", cur + format(abs(net), ",.2f"), rr)})
    book["open"] = still
    # open new ones
    day = book["days"].setdefault(today_key, {"trades": 0, "pnl": 0.0})
    win_a, win_b = tmin(rules["no_entries_before"]), tmin(rules["no_entries_after"])
    if in_session and win_a <= now_min <= win_b:
        held = {p["sym"] for p in book["open"]} | {c["sym"] for c in book["closed"] if c["day"] == today_key}
        for pk in picks:
            if day["trades"] >= int(rules["max_trades_per_day"]):
                break
            if -day["pnl"] >= float(rules["max_daily_loss_usd"]):
                events.append({"kind": "risk", "sym": "", "text": "Daily loss limit reached; no new paper trades today"})
                break
            if pk["sym"] in held or pk["risk"]["verdict"] != "PASS" or pk["plan"]["qty"] <= 0:
                continue
            if pk["tm"]["best"]["ev"] <= 0:
                continue
            pl = pk["plan"]
            cost = pl["entry"] * pl["qty"]
            if cost > book["cash"]:
                continue
            book["cash"] -= cost
            day["trades"] += 1
            book["open"].append({"sym": pk["sym"], "name": pk["name"], "day": today_key, "opened_min": pk["tm"]["entry_min"] - 5,
                                 "opened_at": now_local.isoformat(timespec="minutes"), "entry": pl["entry"], "stop": pl["stop"],
                                 "target": pl["target"], "qty": pl["qty"], "score": pk["score"], "why": pk["why"][:4],
                                 "odds": {"tf": pk["tm"]["best"]["tf"], "sf": pk["tm"]["best"]["sf"], "ev": pk["tm"]["best"]["ev"]}})
            events.append({"kind": "entry", "sym": pk["sym"], "text": "Paper buy %s %s at %s%s, stop %s, target %s" % (
                pl["qty"], pk["sym"], cur, format(pl["entry"], ","), format(pl["stop"], ","), format(pl["target"], ","))})
    equity = book["cash"] + sum(prices.get(p["sym"], p["entry"]) * p["qty"] for p in book["open"])
    book["equity"] = round(equity, 2)
    book["curve"].append([now_local.isoformat(timespec="minutes"), round(equity, 2)])
    book["curve"] = book["curve"][-3000:]
    cl = book["closed"]
    net_of = lambda c: c.get("net", c["pnl"])
    wins = [c for c in cl if net_of(c) > 0]
    book["stats"] = {"trades": len(cl), "wins": len(wins), "win_rate": r(len(wins) / len(cl) * 100, 1) if cl else None,
                     "pnl": r(sum(c["pnl"] for c in cl)), "net": r(sum(net_of(c) for c in cl)),
                     "costs": r(sum(c.get("costs", 0) for c in cl)),
                     "avgR": r(sum(c["R"] for c in cl) / len(cl), 2) if cl else None,
                     "return_pct": r((equity / book["start"] - 1) * 100)}
    return book


# ----------------------------------------------------------------- main
def main():
    uni = json.load(open(os.path.join(ROOT, "scripts", "universe.json")))
    rules = {m: json.load(open(os.path.join(ROOT, "trader-budget", "config.%s.example.json" % m))) for m in ("india", "crypto")}
    os.makedirs(os.path.join(OUT, "bars"), exist_ok=True)
    os.makedirs(STATE, exist_ok=True)
    now_ist = dt.datetime.now(IST)
    now_utc = dt.datetime.now(UTC)
    nse_min = now_ist.hour * 60 + now_ist.minute
    stats = {"symbols": 0, "bars": 0, "daily_bars": 0, "replays": 0, "variants": 0, "sessions_backtested": 0,
             "headlines": 0, "checks": 0, "scanned": 0}
    desks = {}

    # ---- fetch
    log("Data", "Fetching 5-minute and daily charts for %d symbols" % sum(len(v) for v in uni.values()))
    t = time.time()
    rows = {"indices": [], "stocks": [], "crypto": []}
    S = {}
    jobs = [(k, it) for k in ("indices", "stocks", "crypto") for it in uni[k]]
    with cf.ThreadPoolExecutor(10) as ex:
        for kind, item, res, daily, tz in ex.map(lambda j: fetch(*j), jobs):
            if not res:
                continue
            q = quote(res)
            days = group_days(res, tz)
            stats["bars"] += sum(len(d["b"]) for d in days)
            today = days[-1] if days else None
            nd = nd_for(q["price"])
            closes = [b[3] for b in today["b"]] if today else []
            step = max(1, len(closes) // 40)
            row = dict(item, price=r(q["price"], nd), prev=r(q["prev"], nd), chg=r(q["chg"], 3), high=r(q["high"], nd),
                       low=r(q["low"], nd), vol=q["vol"], time=q["time"], day=today["d"] if today else None,
                       spark=[r(c, nd) for c in closes[::step]])
            rows[kind].append(row)
            if kind == "indices":
                continue
            D = daily_arrays(daily) if daily else None
            if D is not None:
                stats["daily_bars"] += len(D["c"])
            S[item["sym"]] = {"kind": "crypto" if kind == "crypto" else "stock", "item": item, "row": row, "days": days, "D": D}
            fn = item["sym"].replace("&", "_") + ".json"
            with open(os.path.join(OUT, "bars", fn), "w") as fh:
                # v: volume per bar (Yahoo's, 0 where it reports none), so the site can read liquidity
                slim = [{"d": d["d"], "t": d["t"], "b": [[r(x, nd) for x in b] for b in d["b"]], "v": d["v"]} for d in days]
                json.dump({"sym": item["sym"], "tz": "UTC" if kind == "crypto" else "IST", "days": slim}, fh, separators=(",", ":"))
    for k in rows:
        order = [i["sym"] for i in uni[k]]
        rows[k].sort(key=lambda x: order.index(x["sym"]))
    stats["symbols"] = sum(len(v) for v in rows.values())
    log("Data", "%d symbols, %s five-minute bars, %s daily bars in %.1fs" % (stats["symbols"], format(stats["bars"], ","), format(stats["daily_bars"], ","), time.time() - t))

    def session(kind):
        if kind == "crypto":
            return True, now_utc.hour * 60 + now_utc.minute, now_utc
        wd = now_ist.weekday()
        last_day = max((s["days"][-1]["d"] for s in S.values() if s["kind"] == "stock" and s["days"]), default=None)
        open_ = wd < 5 and 555 <= nse_min < 930 and last_day == now_ist.strftime("%Y-%m-%d")
        return open_, nse_min, now_ist

    # ---- 1 scanner
    t = time.time()
    stocks = [s["sym"] for s in uni["stocks"]]
    coins = [c["sym"] for c in uni["crypto"]]
    scan = {}
    for key, market, mode, syms in (("india_orb", "india", "orb", stocks), ("india_daily", "india", "daily", stocks),
                                    ("crypto_orb", "crypto", "orb", coins), ("crypto_daily", "crypto", "daily", coins)):
        doc = run_skill([os.path.join(ROOT, "trader-scanner", "scan.py"), mode, "--symbols", ",".join(syms),
                         "--json", "--no-write", "--quiet"], market)
        scan[key] = {k: doc.get(k) for k in ("mode", "as_of", "scanned", "hits", "note")} if doc else None
        stats["scanned"] += (doc or {}).get("scanned") or 0
    hits = {}
    for key, doc in scan.items():
        for h in (doc or {}).get("hits") or []:
            hits.setdefault(h["symbol"], []).extend(h.get("setups", []))
    desks["scanner"] = {"ran": scan, "hit_count": len(hits), "seconds": r(time.time() - t, 1)}
    log("Scanner", "trader-scanner orb + daily: %d charts scanned, %d symbols with a setup" % (stats["scanned"], len(hits)))

    # ---- 10 analyst, 11 big money (cheap, for everyone)
    t = time.time()
    for sym, s in S.items():
        s["an"] = analyst(s["D"])
        s["bm"] = big_money(s["days"], 0 if s["kind"] == "crypto" else 555)
    desks["analyst"] = {"seconds": r(time.time() - t, 2), "count": sum(1 for s in S.values() if s["an"])}
    spikes = sorted([(s["bm"]["ratio"], sym) for sym, s in S.items() if s["bm"] and s["bm"]["ratio"]], reverse=True)
    desks["bigmoney"] = {"top": [{"sym": sym, "ratio": rt, "name": S[sym]["item"]["name"], "chg": S[sym]["row"]["chg"]} for rt, sym in spikes[:12]],
                         "seconds": r(time.time() - t, 2)}
    log("Analyst", "Trend, momentum, RSI, ATR and 52-week range for %d symbols" % desks["analyst"]["count"])
    log("Big money", "Volume vs the same time of day: %d symbols above 1.5x" % sum(1 for x in spikes if x[0] >= 1.5))

    # ---- 3-5 entry, exit, time machine for every symbol
    t = time.time()
    rng = np.random.default_rng(SEED)
    for sym, s in S.items():
        rl = rules["crypto" if s["kind"] == "crypto" else "india"]
        ins, mn, _ = session(s["kind"])
        s["tm"] = tm_symbol(sym, s["kind"], s["days"], rl, mn, ins, sym in hits, REPLAYS, rng)
        if s["tm"]:
            stats["replays"] += REPLAYS
            stats["variants"] += s["tm"]["variants_tested"]
            stats["sessions_backtested"] += s["tm"]["sessions"] * s["tm"]["variants_tested"]
    tm_ok = [sym for sym, s in S.items() if s.get("tm")]
    desks["timemachine"] = {"seconds": r(time.time() - t, 1), "symbols": len(tm_ok)}
    log("Entry/Exit", "Opening ranges, triggers and up to 15 stop/target variants per symbol")
    log("Time Machine", "%s replays across %d symbols, %d variants, %s past sessions replayed by rule" % (
        format(stats["replays"], ","), len(tm_ok), stats["variants"], format(stats["sessions_backtested"], ",")))

    # ---- scoring
    def score_symbol(sym, s):
        tm, an, bm = s["tm"], s["an"] or {}, s["bm"] or {}
        b = tm["best"]
        parts = []
        ev = b["ev"]
        parts.append(("Time Machine edge", max(-25, min(25, ev * 60)), "%s, average %+.2fR over %s replays (target first %.0f%%, stop first %.0f%%)" % (
            b["verdict"], ev, format(tm["replays"], ","), b["tf"] * 100, b["sf"] * 100)))
        h = b["hist"]
        if h["fired"]:
            parts.append(("Past sessions", max(-10, min(10, (h["avgR"] or 0) * 20)), "Same rule on %d past sessions: %d targets, %d stops, average %+.2fR" % (
                h["fired"], h["t"], h["s"], h["avgR"] or 0)))
        if hits.get(sym):
            names = sorted(set(hits[sym]))
            parts.append(("Scanner setup", 4 + 1.5 * len(names), "trader-scanner found: " + ", ".join(names)))
        tr = an.get("trend", 0)
        parts.append(("Trend", (tr - 1.5) * 3, "%d of 3 trend checks up (price > 20-day > 50-day > 200-day average)" % tr))
        rsi = an.get("rsi")
        if rsi is not None:
            pts = -8 if rsi > 78 else 4 if 50 <= rsi <= 70 else -3 if rsi < 35 else 0
            parts.append(("Momentum", pts, "RSI %.0f%s" % (rsi, " (overbought)" if rsi > 78 else " (healthy)" if 50 <= rsi <= 70 else "")))
        if bm.get("ratio"):
            parts.append(("Big money", max(-2, min(6, (bm["ratio"] - 1) * 4)), "Volume %.1fx the usual for this time of day" % bm["ratio"]))
        if s.get("news"):
            sc = sum(x["sent"] for x in s["news"])
            parts.append(("News", max(-5, min(5, sc * 2)), "%d headlines, tone %s (keyword-based)" % (len(s["news"]), "positive" if sc > 0 else "negative" if sc < 0 else "neutral")))
        total = 45 + sum(p[1] for p in parts)
        return max(0, min(100, total)), parts

    for sym in tm_ok:
        S[sym]["score"], S[sym]["parts"] = score_symbol(sym, S[sym])

    # ---- 2 news for the strongest candidates
    t = time.time()
    shortlist = sorted(tm_ok, key=lambda x: -S[x]["score"])
    news_syms = [x for x in shortlist if S[x]["kind"] == "stock"][:15] + [x for x in shortlist if S[x]["kind"] == "crypto"][:5]
    news_items = []
    for market, syms in (("india", [x for x in news_syms if S[x]["kind"] == "stock"]), ("crypto", [x for x in news_syms if S[x]["kind"] == "crypto"])):
        if not syms:
            continue
        doc = run_skill([os.path.join(ROOT, "trader-news", "news.py"), "--tickers"] + syms + ["--no-sec", "--no-moves", "--hours", "48",
                        "--json", "--dry-run", "--state", os.path.join(STATE, "news-seen.json")], market)
        for it in (doc or {}).get("items") or []:
            tk = it.get("ticker")
            if tk in S and not JUNK.search(it.get("title", "")):
                n = {"title": it.get("title", "")[:220], "time": it.get("time"), "source": it.get("source"), "link": it.get("link"),
                     "sent": sentiment(it.get("title", ""))}
                S[tk].setdefault("news", []).append(n)
                news_items.append(dict(n, sym=tk))
    stats["headlines"] = len(news_items)
    for sym in news_syms:
        S[sym]["news"] = sorted(S[sym].get("news", []), key=lambda x: x["time"] or "", reverse=True)[:6]
        S[sym]["score"], S[sym]["parts"] = score_symbol(sym, S[sym])
    news_items.sort(key=lambda x: x["time"] or "", reverse=True)
    desks["news"] = {"items": news_items[:40], "seconds": r(time.time() - t, 1), "symbols": len(news_syms)}
    log("News", "trader-news read %d headlines for the %d strongest candidates" % (len(news_items), len(news_syms)))

    # ---- deep Time Machine on the finalists, then 6 budget, 7 risk
    t = time.time()
    picks = {"stock": [], "crypto": []}
    for kind in ("stock", "crypto"):
        cands = [x for x in sorted(tm_ok, key=lambda x: -S[x]["score"]) if S[x]["kind"] == kind][:8 if kind == "stock" else 5]
        for sym in cands:
            s = S[sym]
            rl = rules["crypto" if kind == "crypto" else "india"]
            ins, mn, _ = session(kind)
            deep = tm_symbol(sym, kind, s["days"], rl, mn, ins, sym in hits, DEEP_REPLAYS, np.random.default_rng(SEED), deep=True)
            if not deep:
                continue
            stats["replays"] += DEEP_REPLAYS
            s["tm"] = deep
            s["score"], s["parts"] = score_symbol(sym, s)
            b = deep["best"]
            qty = size(rl, b["entry"], b["stop"], kind == "crypto")
            cost, loss, gain = qty * b["entry"], qty * (b["entry"] - b["stop"]), qty * (b["target"] - b["entry"])
            em = deep["entry_min"]
            checks = [
                (b["stop"] < b["entry"], "Stop below the entry"),
                (qty > 0, "Size %s %s" % (qty, "coins" if kind == "crypto" else "shares")),
                (loss <= float(rl["max_loss_per_trade_usd"]) + 1e-6, "Loss at stop %.2f within max %.2f" % (loss, float(rl["max_loss_per_trade_usd"]))),
                (cost >= float(rl.get("min_order_usd", 0)), "Order %.2f above the minimum %.2f" % (cost, float(rl.get("min_order_usd", 0)))),
                (b["tR"] >= float(rl.get("min_reward_risk", 1)), "Reward to risk %.1f vs minimum %.1f" % (b["tR"], float(rl.get("min_reward_risk", 1)))),
                (tmin(rl["no_entries_before"]) <= em <= tmin(rl["no_entries_after"]), "Entry %s inside %s to %s" % (hm(em), rl["no_entries_before"], rl["no_entries_after"])),
                (sym not in (rl.get("blocked") or []), "Not on the blocked list"),
                (b["ev"] > 0, "Positive average R in the replays"),
                (rl.get("paper", True), "Paper trading on"),
            ]
            stats["checks"] += len(checks)
            verdict_ = "PASS" if all(c[0] for c in checks) else "BLOCK"
            why = [p[2] for p in sorted(s["parts"], key=lambda p: -abs(p[1]))]
            picks[kind].append({
                "sym": sym, "name": s["item"]["name"], "sector": s["item"].get("sector", "Crypto"), "kind": kind,
                "price": s["row"]["price"], "chg": s["row"]["chg"], "score": r(s["score"], 1),
                "parts": [{"name": p[0], "pts": r(p[1], 1), "text": p[2]} for p in s["parts"]],
                "why": why, "tm": deep, "an": s["an"], "bm": s["bm"], "news": s.get("news", [])[:4],
                "plan": {"entry": b["entry"], "stop": b["stop"], "target": b["target"], "tR": b["tR"], "qty": qty,
                         "cost": r(cost), "loss": r(loss), "gain": r(gain), "stop_rule": b["stop_kind"],
                         "entry_time": hm(em), "flat_by": rl["flat_by"], "mode": deep["mode"]},
                "risk": {"verdict": verdict_, "checks": [{"ok": bool(c[0]), "text": c[1]} for c in checks]},
            })
        picks[kind].sort(key=lambda p: (p["risk"]["verdict"] != "PASS", -p["score"]))
    desks["budget"] = {"sized": sum(len(v) for v in picks.values())}
    desks["risk"] = {"checks": stats["checks"], "pass": sum(1 for v in picks.values() for p in v if p["risk"]["verdict"] == "PASS"),
                     "block": sum(1 for v in picks.values() for p in v if p["risk"]["verdict"] == "BLOCK")}
    log("Time Machine", "Deep run: %s replays each for %d finalists" % (format(DEEP_REPLAYS, ","), desks["budget"]["sized"]))
    log("Budget", "Sized %d finalists to max loss, budget and order caps" % desks["budget"]["sized"])
    log("Risk", "%d checks: %d PASS, %d BLOCK" % (stats["checks"], desks["risk"]["pass"], desks["risk"]["block"]))

    # ---- 8 broker (paper), 9 alerts
    events = []
    prices = {sym: s["row"]["price"] for sym, s in S.items()}
    bars_by_day = {sym: {d["d"]: {"t": d["t"], "b": d["b"]} for d in s["days"][-3:]} for sym, s in S.items() if s["days"]}
    books = {}
    for kind, key in (("stock", "india"), ("crypto", "crypto")):
        ins, mn, now_local = session(kind)
        book = load_state("book-%s.json" % key, {})
        books[key] = broker(book, picks[kind][:5], prices, bars_by_day, rules[key], now_local,
                            now_local.strftime("%Y-%m-%d"), kind == "crypto", ins, events)
        with open(os.path.join(STATE, "book-%s.json" % key), "w") as fh:
            json.dump(books[key], fh, separators=(",", ":"))
    log("Broker", "Paper only. India: %d open, %d closed. Crypto: %d open, %d closed" % (
        len(books["india"]["open"]), len(books["india"]["closed"]), len(books["crypto"]["open"]), len(books["crypto"]["closed"])))
    old_alerts = load_state("alerts.json", [])
    stamp = now_ist.isoformat(timespec="minutes")
    for sym, rt in [(x[1], x[0]) for x in spikes[:5] if x[0] >= 2]:
        events.append({"kind": "volume", "sym": sym, "text": "%s volume %.1fx the usual for this time of day" % (sym, rt)})
    for sym in list(hits)[:8]:
        events.append({"kind": "scan", "sym": sym, "text": "%s: %s" % (sym, ", ".join(sorted(set(hits[sym]))))})
    if 555 <= nse_min < 560 and now_ist.weekday() < 5:
        events.append({"kind": "bell", "sym": "", "text": "NSE opening bell"})
    seen = {(a["sym"], a["text"]) for a in old_alerts[-300:]}
    fresh = [dict(e, at=stamp) for e in events if (e["sym"], e["text"]) not in seen]
    alerts = (old_alerts + fresh)[-300:]
    with open(os.path.join(STATE, "alerts.json"), "w") as fh:
        json.dump(alerts, fh, separators=(",", ":"))
    log("Alerts", "%d new alerts" % len(fresh))

    # ---- write
    leader = sorted([{"sym": sym, "name": S[sym]["item"]["name"], "kind": S[sym]["kind"], "score": r(S[sym]["score"], 1),
                      "ev": S[sym]["tm"]["best"]["ev"], "tf": S[sym]["tm"]["best"]["tf"], "sf": S[sym]["tm"]["best"]["sf"],
                      "verdict": S[sym]["tm"]["best"]["verdict"], "stop": S[sym]["tm"]["best"]["stop_kind"], "stop_pct": S[sym]["tm"]["best"]["stop_pct"],
                      "tR": S[sym]["tm"]["best"]["tR"], "replays": S[sym]["tm"]["replays"],
                      "hist": S[sym]["tm"]["best"]["hist"], "variants": S[sym]["tm"]["table"]} for sym in tm_ok], key=lambda x: -x["score"])
    analyst_table = [dict({"sym": sym, "name": s["item"]["name"], "kind": s["kind"], "price": s["row"]["price"], "chg": s["row"]["chg"]}, **(s["an"] or {}))
                     for sym, s in S.items() if s["an"]]
    for a in analyst_table:
        a.pop("avg_vol20", None)
    market = dict(rows, scanner={k: scan[k] for k in ("india_orb", "india_daily", "crypto_orb")}, rules=rules,
                  built_at=int(time.time()), built_ist=now_ist.strftime("%-d %b %Y, %-I:%M %p IST"))
    with open(os.path.join(OUT, "market.json"), "w") as fh:
        json.dump(market, fh, separators=(",", ":"))
    engine = {"built_at": market["built_at"], "built_ist": market["built_ist"], "seconds": r(time.time() - T0, 1),
              "stats": stats, "log": LOG, "picks": picks, "leader": leader, "analyst": analyst_table,
              "desks": desks, "alerts": alerts[-80:][::-1],
              "books": {k: {kk: vv for kk, vv in b.items() if kk != "curve"} | {"curve": b["curve"][-600:], "closed": b["closed"][-100:]}
                        for k, b in books.items()},
              "session": {"nse_open": session("stock")[0]}}
    with open(os.path.join(OUT, "engine.json"), "w") as fh:
        json.dump(engine, fh, separators=(",", ":"))
    log("Done", "Engine finished in %.1fs" % (time.time() - T0))
    return 0 if rows["stocks"] else 1


if __name__ == "__main__":
    sys.exit(main())
