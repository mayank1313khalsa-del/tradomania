#!/usr/bin/env python3
"""Tradomania engine 3.0: research, forecasts and a public paper portfolio for NSE stocks and crypto.

  python3 scripts/engine.py      # writes site/data/*.json, reads and writes state/*.json

Each run (GitHub Actions: every 5 minutes in NSE hours, hourly otherwise):
   1 Data          5-minute and daily bars: Yahoo Finance for NSE, Binance spot (USDT) for crypto
   2 Data checks   completed bars only; duplicates, order, future times, gaps, spikes, splits,
                   staleness, a second provider for crypto; bad data is quarantined (dataqc.py)
   3 Regimes       trend and volatility of each symbol and its market, from data before the day
   4 Scanner       the repo's own trader-scanner (orb + daily) on the whole list
   5 Rule evidence the breakout rule on every past session after every cost, its variant chosen
                   walk-forward, pooled per market with a session bootstrap (strategies.py)
   6 Triggers      today's opening range and the first completed bar that closes above it
   7 Time Machine  block-bootstrap replays of the rest of the session for a fresh trigger
   8 Gates, risk   every gate of docs/engine/CALC_SPEC.md section 8; any failure is a rejection
   9 Broker        paper only: fills with spread, slippage and charges; stops, targets, flat-by
  10 Ledger        every forecast before its outcome, the outcome after, calibration scores
  11 Context       alerts, analyst scorecards, unusual volume, headlines (never a signal)

scripts/engine_v2.py is the 2.0 engine, kept for rollback. Free, unofficial data; it can lag.
A simulation is not a prediction. Educational only. Not investment advice. Never real money.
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
from collections import Counter

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dataqc  # noqa: E402
import ledger  # noqa: E402
import quant  # noqa: E402
import strategies as ST  # noqa: E402

VERSION = "3.0.0"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "site", "data")
STATE = os.environ.get("TM_STATE") or os.path.join(ROOT, "state")
UA = {"User-Agent": "Mozilla/5.0 (tradomania engine)"}
IST = dt.timezone(dt.timedelta(hours=5, minutes=30))
UTC = dt.timezone.utc
HOSTS = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"]
BINANCE = ["https://data-api.binance.vision/api/v3/", "https://api.binance.com/api/v3/"]
REPLAYS = int(os.environ.get("TM_REPLAYS", "20000"))      # first batch of Time Machine paths
DEEP_REPLAYS = int(os.environ.get("TM_DEEP", "100000"))    # most paths, added while the error is large
SEED = 19
FRESH_MIN = 10           # a trigger older than this when the engine sees it is not traded
CHASE = 0.3              # skip when the price has run more than this share of the risk past the trigger
RISK = {"max_open": 2, "weekly_loss_mult": 2.0, "max_dd_pct": 5.0, "shock_pct": {"india": 3.0, "crypto": 8.0},
        "shock_max_pct": 3.0, "max_corr": 0.7, "max_adv_pct": 2.0, "sector_max": 1}
LOG = []
T0 = time.time()


def log(desk, msg):
    LOG.append({"t": round(time.time() - T0, 2), "desk": desk, "msg": msg})
    print("[%6.1fs] %-13s %s" % (time.time() - T0, desk, msg), flush=True)


def r(x, nd=2):
    return None if x is None or (isinstance(x, float) and not math.isfinite(x)) else round(float(x), nd)


def nd_for(p):
    return 2 if not p or p >= 1 else 4 if p >= 0.01 else 8


def hm(m):
    h, mm = divmod(int(m), 60)
    return "%d:%02d %s" % (h % 12 or 12, mm, "AM" if h < 12 else "PM")


def tmin(s):
    h, m = (s or "0:0").split(":")
    return int(h) * 60 + int(m)


# ----------------------------------------------------------------- data
def chart(sym, rng, interval):
    q = urllib.parse.quote(sym)
    last = None
    for host in HOSTS:
        for attempt in range(2):
            url = "https://%s/v8/finance/chart/%s?range=%s&interval=%s" % (host, q, rng, interval)
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=20) as resp:
                    res = json.load(resp)["chart"]["result"]
                if res:
                    return res[0]
            except Exception as e:
                last = e
                time.sleep(0.4 + attempt)
    print("skip %s %s: %s" % (sym, interval, last), file=sys.stderr)
    return None


def binance(path, params):
    q = urllib.parse.urlencode(params)
    last = None
    for base in BINANCE:
        for attempt in range(2):
            try:
                with urllib.request.urlopen(urllib.request.Request(base + path + "?" + q, headers=UA), timeout=20) as resp:
                    return json.load(resp)
            except Exception as e:
                last = e
                time.sleep(0.4 + attempt)
    print("skip binance %s %s: %s" % (path, params.get("symbol", ""), last), file=sys.stderr)
    return None


def binance_chart(sym, days, interval="5m"):
    """Binance spot klines (USDT pair) as a Yahoo-shaped chart result. Volume is the quote volume."""
    step = {"5m": 300, "1d": 86400}[interval]
    end = int(time.time() * 1000)
    cur = end - days * 86400 * 1000
    rows = {}
    while cur < end:
        k = binance("klines", {"symbol": sym + "USDT", "interval": interval, "startTime": cur, "limit": 1000})
        if not k:
            return None
        for x in k:
            rows[x[0]] = x
        if len(k) < 1000:
            break
        cur = k[-1][0] + step * 1000
    ks = [rows[t] for t in sorted(rows)]
    if not ks:
        return None
    col = lambda i: [float(x[i]) for x in ks]
    return {"meta": {"currency": "USDT", "symbol": sym + "USDT", "provider": "Binance spot"},
            "timestamp": [x[0] // 1000 for x in ks],
            "indicators": {"quote": [{"open": col(1), "high": col(2), "low": col(3), "close": col(4), "volume": col(7)}]}}


def binance_rules(syms):
    """Tick size and lot step per coin from Binance's exchange information, or {}."""
    info = binance("exchangeInfo", {"symbols": json.dumps([s + "USDT" for s in syms], separators=(",", ":"))})
    out = {}
    for s in (info or {}).get("symbols", []):
        f = {x["filterType"]: x for x in s.get("filters", [])}
        out[s["baseAsset"]] = {"tick": float(f.get("PRICE_FILTER", {}).get("tickSize") or 0) or None,
                               "step": float(f.get("LOT_SIZE", {}).get("stepSize") or 0) or None,
                               "min_notional": float((f.get("NOTIONAL") or f.get("MIN_NOTIONAL") or {}).get("minNotional") or 0) or None}
    return out


def quote(res, days, partial):
    """Last price and change. Yahoo gives the previous close; for Binance the change is over 24 hours."""
    m = res.get("meta") or {}
    if m.get("provider") == "Binance spot":
        last = (partial or {}).get("b", [None] * 4)[3] if partial else (days[-1]["b"][-1][3] if days and days[-1]["b"] else None)
        flat = [(d["d"], t, b) for d in days for t, b in zip(d["t"], d["b"])]
        prev = flat[-288][2][3] if len(flat) >= 288 else (flat[0][2][0] if flat else None)
        bars_today = days[-1]["b"] if days else []
        return {"price": last, "prev": prev, "chg": (last / prev - 1) * 100 if last and prev else None,
                "high": max([b[1] for b in bars_today] or [None]) if bars_today else None,
                "low": min([b[2] for b in bars_today]) if bars_today else None, "vol": 0, "time": int(time.time())}
    price = m.get("regularMarketPrice")
    pct = m.get("regularMarketChangePercent")
    prev = m.get("chartPreviousClose") or m.get("previousClose")
    if pct is not None and price:
        prev = price / (1 + pct / 100.0)
    return {"price": price, "prev": prev, "chg": (price - prev) / prev * 100 if price and prev else None,
            "high": m.get("regularMarketDayHigh"), "low": m.get("regularMarketDayLow"),
            "vol": m.get("regularMarketVolume") or 0, "time": m.get("regularMarketTime")}


def daily_rows(res, tz):
    """[(date, open, high, low, close, volume)] from a daily chart, complete rows only."""
    if not res:
        return []
    ts = res.get("timestamp") or []
    q = res["indicators"]["quote"][0]
    out = {}
    for i, t in enumerate(ts):
        o, h, l, c = q["open"][i], q["high"][i], q["low"][i], q["close"][i]
        if None in (o, h, l, c):
            continue
        out[dt.datetime.fromtimestamp(t, tz).strftime("%Y-%m-%d")] = (o, h, l, c, float(q["volume"][i] or 0))
    return [(d,) + out[d] for d in sorted(out)]


def save_daily(sym, rows):
    """Daily bars for the Strategy Lab and the pages: [[date, open, high, low, close, volume]]."""
    os.makedirs(os.path.join(OUT, "daily"), exist_ok=True)
    nd = nd_for(rows[-1][4]) + 2 if rows else 2
    with open(os.path.join(OUT, "daily", sym.replace("&", "_").replace("^", "_") + ".json"), "w") as fh:
        json.dump({"sym": sym, "rows": [[x[0]] + [r(v, nd) for v in x[1:5]] + [x[5]] for x in rows]}, fh, separators=(",", ":"))


def daily_arrays(rows):
    if not rows:
        return None
    a = np.array([[x[4], x[2], x[3], x[5]] for x in rows], dtype=float)
    return {"c": a[:, 0], "h": a[:, 1], "l": a[:, 2], "v": a[:, 3]}


def fetch(kind, item):
    if kind == "indices":
        daily = chart(item["sym"], "1y", "1d") if item["sym"] in ("^NSEI", "^INDIAVIX") else None
        return kind, item, chart(item["sym"], "1d", "5m"), daily, IST, None
    if kind == "stocks":
        y = item["sym"] + ".NS"
        return kind, item, chart(y, "60d", "5m"), chart(y, "1y", "1d"), IST, None
    res = binance_chart(item["sym"], 30, "5m")
    if res:
        return kind, item, res, binance_chart(item["sym"], 365, "1d"), UTC, chart(item["sym"] + "-USD", "1d", "5m")
    y = item["sym"] + "-USD"     # Binance unreachable: Yahoo's USD price, flagged
    return kind, item, chart(y, "30d", "5m"), chart(y, "1y", "1d"), UTC, None


# ----------------------------------------------------------------- desks
def run_skill(args, market):
    env = dict(os.environ, TRADER_MARKET=market)
    try:
        p = subprocess.run([sys.executable] + args, env=env, cwd=ROOT, capture_output=True, text=True, timeout=900)
        s = p.stdout.strip()
        return json.loads(s) if s.startswith("{") else None
    except Exception as e:
        print("skill failed %s: %s" % (args[0], e), file=sys.stderr)
        return None


def analyst(D):
    """Trend, momentum, volatility and range from a year of daily closes."""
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
    """Today's volume so far versus the same time of day on past sessions."""
    if len(days) < 6 or not days[-1]["t"]:
        return None
    today = days[-1]
    upto = today["t"][-1]
    now_vol = sum(today["v"])
    past = [sum(v for t, v in zip(d["t"], d["v"]) if t <= upto) for d in days[:-1][-20:]]
    past = [p for p in past if p > 0]
    if not past:
        return None
    base = float(np.median(past))
    return {"ratio": r(now_vol / base if base else None), "today": now_vol, "usual": int(base), "upto": upto}


def regime_at(rows, before):
    """Trend and volatility from daily rows dated before `before` (nothing from that day or later)."""
    rows = [x for x in rows if x[0] < before]
    if len(rows) < 60:
        return None
    c = [x[4] for x in rows]
    h = [x[2] for x in rows]
    lo = [x[3] for x in rows]
    sma20, sma50, sma20_prev = sum(c[-20:]) / 20, sum(c[-50:]) / 50, sum(c[-25:-5]) / 20
    slope = sma20 / sma20_prev - 1
    trend = "up" if c[-1] > sma20 > sma50 and slope > 0 else "down" if c[-1] < sma20 < sma50 and slope < 0 else "range"
    trs = [max(h[i] - lo[i], abs(h[i] - c[i - 1]), abs(lo[i] - c[i - 1])) / c[i - 1] for i in range(1, len(c))]
    atr = [sum(trs[i - 13:i + 1]) / 14 for i in range(13, len(trs))]
    hist = atr[-250:]
    rank = sum(1 for x in hist if x <= atr[-1]) / len(hist)
    return {"trend": trend, "vol": "low" if rank < 0.3 else "high" if rank > 0.7 else "normal",
            "atr_pct": round(atr[-1] * 100, 3), "vol_rank": round(rank, 3), "slope20_pct": round(slope * 100, 3)}


def corr_daily(a, b, n=60):
    """Correlation of daily returns over the last n common days, or None."""
    da = {x[0]: x[4] for x in a}
    db = {x[0]: x[4] for x in b}
    common = sorted(set(da) & set(db))[-(n + 1):]
    if len(common) < 20:
        return None
    ra = np.diff(np.log([da[d] for d in common]))
    rb = np.diff(np.log([db[d] for d in common]))
    if ra.std() == 0 or rb.std() == 0:
        return None
    return float(np.corrcoef(ra, rb)[0, 1])


# ----------------------------------------------------------------- headlines: context and a veto, never a score
NEG = re.compile(r"\b(cut|cuts|downgrade|falls?|fell|slump|slumps|plunge|probe|loss|losses|sell|penalty|fraud|raid|weak|drop|drops|decline|declines|lower|resign|default|ban)\b", re.I)
POS = re.compile(r"\b(raise[sd]?|upgrade[sd]?|beat|beats|surge[sd]?|gain[s]?|jump[s]?|record|wins?|order[s]?|rall(y|ies)|soar[s]?|buy|strong|approval|approves|profit|higher|expands?|bags?)\b", re.I)
JUNK = re.compile(r"exchange rate|converter|calculator|price prediction|live price|to [A-Z]{2,10} -", re.I)
EVENTS = [
    ("results", re.compile(r"\b(q[1-4]|quarter|results?|earnings|net profit|revenue|ebitda|guidance)\b", re.I)),
    ("rating", re.compile(r"\b(upgrade|downgrade|target price|rating|brokerage|overweight|underweight|outperform)\b", re.I)),
    ("deal", re.compile(r"\b(order|contract|acquisition|acquire|merger|stake|deal|partnership|bags|wins)\b", re.I)),
    ("regulatory", re.compile(r"\b(sebi|rbi|government|ministry|regulator|policy|ban|probe|investigation|sec)\b", re.I)),
    ("management", re.compile(r"\b(ceo|cfo|md|chairman|resign|appoint|steps down|board)\b", re.I)),
    ("corporate action", re.compile(r"\b(dividend|split|bonus|buyback|rights issue|record date|ex-date)\b", re.I)),
    ("legal", re.compile(r"\b(court|lawsuit|penalty|fine|tribunal|nclt|fraud|raid)\b", re.I)),
    ("security", re.compile(r"\b(hack|exploit|breach|stolen)\b", re.I)),
]
SEVERE = re.compile(r"\b(fraud|raid|default|insolven\w*|bankrupt\w*|halt(ed)?|suspend\w*|delist\w*|ban(ned)?|resign\w*|hack(ed)?|exploit\w*|nclt|sebi order|probe)\b", re.I)
TIER1 = re.compile(r"reuters|bloomberg|economic times|livemint|mint|business standard|moneycontrol|cnbc|ndtv profit|hindu businessline|financial express|bse|nse|coindesk|the block", re.I)


def sentiment(title):
    p, n = len(POS.findall(title)), len(NEG.findall(title))
    return 1 if p > n else -1 if n > p else 0


def classify(title):
    for name, rx in EVENTS:
        if rx.search(title):
            return name
    return "other"


def norm_title(t):
    return re.sub(r"[^a-z0-9 ]", "", (t or "").lower())[:90]


def hours_ago(iso, now_utc):
    try:
        t = dt.datetime.fromisoformat((iso or "").replace("Z", "+00:00"))
        if t.tzinfo is None:
            t = t.replace(tzinfo=UTC)
        return (now_utc - t).total_seconds() / 3600
    except Exception:
        return None


# ----------------------------------------------------------------- state
def load_state(name, default):
    try:
        with open(os.path.join(STATE, name)) as fh:
            return json.load(fh)
    except Exception:
        return default


def save_state(name, obj):
    with open(os.path.join(STATE, name), "w") as fh:
        json.dump(obj, fh, separators=(",", ":"))


# ----------------------------------------------------------------- paper broker
# The 2.0 charge schedule with its (crypto, side, qty, price) signature, kept for positions opened
# under 2.0: they close under the rules they were opened with. New positions use quant.py.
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


def exit_from_bars(p, bars, flat, gap_target=False):
    """Where a position's bracket closed, from the 5-minute bars of its own day.

    Only bars that start after the bar the entry was made in count, so nothing that happened before
    the entry can stop it out or reach the target. The stop is checked first on every bar. A bar
    that opens below the stop gives that open (a gap), not the stop. The target gives the target,
    or with gap_target the open when the bar opened above it. Returns (price, why) or (None, None).
    The price is the trigger reference: the 3.0 broker then applies the market sell's spread."""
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
            return (max(p["target"], bar[0]) if gap_target else p["target"]), "Target hit at %s" % hm(t + 5)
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


def curve_drawdown(book):
    """Largest fall of equity from an earlier peak, in money."""
    peak = book.get("start", 0)
    dd = 0.0
    for _, eq in book.get("curve", []):
        peak = max(peak, eq)
        dd = max(dd, peak - eq)
    return dd


def book_peak(book):
    return max([book.get("start", 0)] + [x[1] for x in book.get("curve", [])])


def risk_engine(book, cand, rules, market, now_local, ctx):
    """The independent risk veto for one candidate against the book. Every check must pass; a score
    or a forecast cannot override it. Returns [{"code", "ok", "text"}]."""
    cur = "$" if market == "crypto" else "₹"
    pl = cand["plan"]
    max_loss = float(rules["max_loss_per_trade_usd"])
    loss_at_stop = pl["loss_net"]
    day = book["days"].get(now_local.strftime("%Y-%m-%d"), {"trades": 0, "pnl": 0.0})
    monday = (now_local - dt.timedelta(days=now_local.weekday())).strftime("%Y-%m-%d")
    week_pnl = sum(v["pnl"] for k, v in book["days"].items() if k >= monday)
    eq = book.get("equity", book["cash"])
    peak = book_peak(book)
    dd_pct = (peak - eq) / book["start"] * 100 if book.get("start") else 0
    held = [p for p in book["open"]]
    cost_total = pl["entry_fill"] * pl["qty"] + pl["entry_costs"]
    shock = RISK["shock_pct"][market] / 100
    shock_loss = sum(p["qty"] * p.get("last", p["entry"]) * shock for p in held) + pl["qty"] * pl["ref"] * shock
    sector = cand.get("sector")
    same_sector = [p for p in held if p.get("sector") and p.get("sector") == sector and market == "india"]
    corr = [(p["sym"], ctx["corr"](cand["sym"], p["sym"])) for p in held]
    corr_hi = [(s, c) for s, c in corr if c is not None and c > RISK["max_corr"]]
    adv = ctx.get("adv")
    paused = ctx.get("pause") or {}
    checks = [
        ("pause", not paused.get("paused"), "Emergency pause off" if not paused.get("paused") else "Emergency pause on: %s" % paused.get("reason", "set by the owner")),
        ("stop", pl["stop"] < pl["ref"], "Stop below the entry"),
        ("loss", loss_at_stop <= max_loss + 1e-9, "Loss at the stop with costs %s%.2f within %s%.2f" % (cur, loss_at_stop, cur, max_loss)),
        ("rr", pl["tR"] >= float(rules.get("min_reward_risk", 1)) - 1e-9, "Reward to risk %.1f (%.2f after costs), minimum %.1f" % (pl["tR"], pl["rr_net"], float(rules.get("min_reward_risk", 1)))),
        ("trades", day["trades"] < int(rules["max_trades_per_day"]), "%d of %d trades today" % (day["trades"], int(rules["max_trades_per_day"]))),
        ("daily", -day["pnl"] + loss_at_stop <= float(rules["max_daily_loss_usd"]) + 1e-9,
         "Today's loss %s%.2f plus this stop stays within %s%.2f" % (cur, max(0, -day["pnl"]), cur, float(rules["max_daily_loss_usd"]))),
        ("weekly", -week_pnl + loss_at_stop <= RISK["weekly_loss_mult"] * float(rules["max_daily_loss_usd"]) + 1e-9,
         "This week's loss %s%.2f plus this stop within %s%.2f" % (cur, max(0, -week_pnl), cur, RISK["weekly_loss_mult"] * float(rules["max_daily_loss_usd"]))),
        ("drawdown", dd_pct < RISK["max_dd_pct"], "Drawdown from the peak %.2f%% below %.1f%%" % (dd_pct, RISK["max_dd_pct"])),
        ("open", len(held) < RISK["max_open"], "%d of %d positions open" % (len(held), RISK["max_open"])),
        ("cash", cost_total <= book["cash"] * (1 - float(rules.get("cash_buffer_pct", 0)) / 100) + 1e-9,
         "Cost %s%.2f within the cash after the buffer" % (cur, cost_total)),
        ("sector", len(same_sector) < RISK["sector_max"], "No other open position in %s" % sector if not same_sector else "Already holding %s in %s" % (same_sector[0]["sym"], sector)),
        ("correlation", not corr_hi, "Not closely correlated with an open position" if not corr_hi else "Moves with %s (correlation %.2f)" % corr_hi[0]),
        ("liquidity", adv is None or cost_total <= adv * RISK["max_adv_pct"] / 100,
         "Order is %.2f%% of the average daily traded value" % (cost_total / adv * 100) if adv else "Average daily traded value unknown"),
        ("shock", shock_loss <= book["start"] * RISK["shock_max_pct"] / 100,
         "A sudden %.0f%% drop in everything held would cost %s%.2f, within %.0f%% of capital" % (shock * 100, cur, shock_loss, RISK["shock_max_pct"])),
        ("adding", cand["sym"] not in {p["sym"] for p in held}, "Not adding to an open position"),
        ("paper", rules.get("paper", True), "Paper trading only"),
    ]
    return [{"code": c, "ok": bool(ok), "text": tx} for c, ok, tx in checks]


def broker(book, picks, prices, bars_by_day, rules, now_local, today_key, crypto, in_session, events, ctx=None):
    """Paper only. Manages open positions from 5-minute bars (stop first, gaps, flat-by) and opens
    the candidates that passed every gate and the risk engine. Positions opened by 3.0 carry
    "exec": they fill with spread and slippage and pay charges at each fill (quant.py). Positions
    opened by 2.0 close as 2.0 did, at the exact level, with charges at the close."""
    market = "crypto" if crypto else "india"
    cur = "$" if crypto else "₹"
    ctx = ctx or {}
    book.setdefault("cash", float(rules["budget"]))
    book.setdefault("start", float(rules["budget"]))
    for k, v in (("open", []), ("closed", []), ("curve", []), ("days", {})):
        book.setdefault(k, v)
    now_min = now_local.hour * 60 + now_local.minute
    flat = tmin(rules["flat_by"])
    still = []
    for p in book["open"]:
        sym = p["sym"]
        bars = (bars_by_day.get(sym) or {}).get(p["day"])
        v3 = bool(p.get("exec"))
        ref_px, why = exit_from_bars(p, bars, flat, gap_target=v3)
        kind = "stop" if why and why.startswith("Stop") else "target" if why else None
        if ref_px is None and (p["day"] != today_key or now_min >= flat):
            fp = flat_price(p, bars, flat)
            if fp is not None:
                ref_px, why, kind = fp, "Closed at the flat-by time %s" % hm(flat), "time"
            else:
                ref_px, why, kind = prices.get(sym, p["entry"]), "Closed after the flat-by time %s at the last price" % hm(flat), "time"
        if ref_px is None:
            p["last"] = prices.get(sym, p["entry"])
            p["upnl"] = round((p["last"] - p["entry"]) * p["qty"], 2)
            still.append(p)
            continue
        if v3:
            liq, tick = p.get("liq"), p.get("tick")
            x = ref_px if kind == "target" else quant.market_fill(market, "sell", p["qty"], ref_px, liq, tick)
            x_costs = quant.fill_costs(market, "sell", p["qty"], x)
            pnl = round((x - p["entry"]) * p["qty"], 4)
            costs = round(p.get("entry_costs", 0) + x_costs, 4)
            book["cash"] += x * p["qty"] - x_costs
            exit_px = x
        else:
            exit_px = ref_px
            pnl = round((exit_px - p["entry"]) * p["qty"], 2)
            costs = round_trip_costs(crypto, p["qty"], p["entry"], exit_px)
            book["cash"] += exit_px * p["qty"] - costs
        net = round(pnl - costs, 2)
        risk = (p.get("ref", p["entry"]) - p["stop"]) * p["qty"]
        rr = (exit_px - p.get("ref", p["entry"])) / (p.get("ref", p["entry"]) - p["stop"])
        c = dict(p, exit=r(exit_px, 8), exit_kind=kind, pnl=round(pnl, 2), costs=round(costs, 4), net=net, R=round(rr, 2),
                 R_net=round(net / risk, 2) if risk > 0 else None, why_exit=why, closed_at=now_local.isoformat(timespec="minutes"))
        c.pop("last", None)
        c.pop("upnl", None)
        book["closed"].append(c)
        day = book["days"].setdefault(p["day"], {"trades": 0, "pnl": 0.0})
        day["pnl"] = round(day["pnl"] + net, 2)
        events.append({"kind": "exit", "sym": sym, "text": "%s %s: %s, %s%s after estimated costs (%+.2fR before costs)" % (
            "Sold", sym, why, "+" if net >= 0 else "−", cur + format(abs(net), ",.2f"), rr)})
    book["open"] = still
    day = book["days"].setdefault(today_key, {"trades": 0, "pnl": 0.0})
    win_a, win_b = tmin(rules["no_entries_before"]), tmin(rules["no_entries_after"])
    held_today = {p["sym"] for p in book["open"]} | {c["sym"] for c in book["closed"] if c["day"] == today_key}
    for pk in picks:
        if pk.get("decision", {}).get("stage") != "risk":
            continue                                  # rejected earlier, or not a fresh trigger
        if not (in_session and win_a <= now_min <= win_b):
            pk["decision"] = {"taken": False, "stage": "window", "reasons": ["Outside the entry window"]}
            continue
        if pk["sym"] in held_today:
            pk["decision"] = {"taken": False, "stage": "risk", "reasons": ["Already traded %s today" % pk["sym"]]}
            continue
        book["equity"] = book["cash"] + sum(prices.get(p["sym"], p["entry"]) * p["qty"] for p in book["open"])
        checks = risk_engine(book, pk, rules, market, now_local, dict(ctx, adv=pk.get("adv")))
        pk["risk"] = {"verdict": "PASS" if all(c["ok"] for c in checks) else "BLOCK", "checks": checks}
        if pk["risk"]["verdict"] != "PASS":
            pk["decision"] = {"taken": False, "stage": "risk", "reasons": [c["text"] for c in checks if not c["ok"]]}
            continue
        pl = pk["plan"]
        book["cash"] -= pl["entry_fill"] * pl["qty"] + pl["entry_costs"]
        day["trades"] += 1
        held_today.add(pk["sym"])
        nd = nd_for(pl["ref"])
        book["open"].append({"sym": pk["sym"], "name": pk["name"], "sector": pk.get("sector"), "day": today_key,
                             "opened_min": pl["entry_min"] - 5, "opened_at": now_local.isoformat(timespec="minutes"),
                             "ref": pl["ref"], "entry": pl["entry_fill"], "stop": pl["stop"], "target": pl["target"],
                             "qty": pl["qty"], "entry_costs": round(pl["entry_costs"], 4), "exec": quant.VERSION,
                             "strategy": ST.ORB_VERSION, "variant": pl["variant"], "liq": pl.get("liq"), "tick": pl.get("tick"),
                             "forecast": pk.get("forecast_id"), "why": pk["why"][:4],
                             "odds": {"tf": r(pk["tm"]["tf"], 4), "sf": r(pk["tm"]["sf"], 4), "ev": r(pk["tm"]["ev_net"], 4)}})
        pk["decision"] = {"taken": True, "stage": "broker", "reasons": []}
        events.append({"kind": "entry", "sym": pk["sym"], "text": "Paper buy %s %s at %s%s (fill with spread and slippage), stop %s, target %s" % (
            pl["qty"], pk["sym"], cur, format(pl["entry_fill"], ",.%df" % max(nd, 2)), format(pl["stop"], ","), format(pl["target"], ","))})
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
                     "avgR_net": r(sum(c["R_net"] for c in cl if c.get("R_net") is not None) / max(1, len([c for c in cl if c.get("R_net") is not None])), 2) if cl else None,
                     "return_pct": r((equity / book["start"] - 1) * 100),
                     "max_dd_pct": r(curve_drawdown(book) / book["start"] * 100)}
    return book


# ----------------------------------------------------------------- per-symbol research and decision
def live_state(market, today, rules, now_min):
    start = ST.SESSION[market]["start"]
    win_a, win_b = tmin(rules["no_entries_before"]), tmin(rules["no_entries_after"])
    if not today or not today["b"]:
        return {"state": "no_bars"}
    if now_min < start + ST.OR_MIN:
        return {"state": "range_forming"}
    OR = ST.opening_range(today, market)
    if not OR:
        return {"state": "no_range"}
    i = ST.orb_trigger(today, market, win_a, win_b, OR[0])
    last = today["b"][-1][3]
    if i < 0:
        if now_min > win_b:
            return {"state": "window_closed", "or": OR}
        return {"state": "waiting", "or": OR, "dist_pct": (OR[0] / last - 1) * 100}
    trig_end = today["t"][i] + 5
    age = now_min - trig_end
    st = "fresh" if age <= FRESH_MIN and now_min <= win_b else "triggered_earlier"
    return {"state": st, "or": OR, "trig_t": trig_end, "trig_close": today["b"][i][3], "age": age}


def decide(sym, s, market, rules, past, live_choice, live, now_min, ref, market_ev, vmap, step, news_veto):
    """Gates 1 to 6 and 8 for a fresh trigger; gate 7 (risk) runs in the broker against the book.
    Returns the candidate dict, with a plan and a Time Machine run when the plan exists."""
    gates = []
    add = lambda code, ok, text: gates.append({"code": code, "ok": bool(ok), "text": text})
    tick = s["tick_fn"](ref)
    until = tmin(rules["flat_by"])
    key, tmean, tn = live_choice
    cand = {"state": live["state"], "trig_t": live.get("trig_t"), "age": live.get("age"), "gates": gates, "variant": key,
            "decision": {"taken": False, "stage": "gates", "reasons": []}}
    add("data", s["qc"]["status"] != "quarantine", "Data checks: %s" % s["qc"]["status"])
    add("trigger", live["state"] == "fresh", "Breakout bar closed at %s, seen %d min later" % (hm(live["trig_t"]), live["age"]))
    if key is None:
        add("variant", False, "No stop and target variant has %d trades in its training sessions yet" % ST.MIN_TRAIN)
        return finish(cand)
    v = vmap[key]
    plan = ST.plan_for(v, ref, live["or"], tick)
    if not plan:
        add("plan", False, "Stop or target closer than %d ticks, or the price is below the stop" % quant.GATES["min_ticks"])
        return finish(cand)
    stop, target = plan
    add("chase", ref - live["trig_close"] <= CHASE * (ref - stop), "Price %s vs breakout close %s" % (ref, live["trig_close"]))
    qty = ST.qty_for(market, rules, ref, stop, step)
    if not qty > 0:
        add("size", False, "Size rounds to zero")
        return finish(cand)
    liq = {"avg5m_value": ST.liquidity(past, len(past))}
    econ = quant.plan_economics(market, qty, ref, stop, target, liq, tick)
    e_fill = quant.market_fill(market, "buy", qty, ref, liq, tick)
    entry_min = (now_min // 5) * 5 + 5
    add("friction", econ["cost_r"] <= quant.GATES["max_cost_r"], "Costs, spread and slippage %.2fR (limit %.2fR)" % (econ["cost_r"], quant.GATES["max_cost_r"]))
    tm = ST.time_machine(past, market, entry_min, until, ref, stop, target, qty, liq, tick, n=REPLAYS, n_max=DEEP_REPLAYS,
                         seed=SEED, method="block", fan=True)
    so = s["oos_sum"]
    add("sim", tm is not None and tm["ev_net"] > 0, "Time Machine net expected value %s" % ("%+.3fR" % tm["ev_net"] if tm else "not available"))
    add("symbol", so.get("n", 0) >= quant.GATES["min_oos_trades"] and (so.get("mean") or 0) > 0,
        "%s's walk-forward record: %d trades, %+.3fR on average after costs" % (sym, so.get("n", 0), so.get("mean") or 0))
    add("market", market_ev["status"] == "active", "Breakout rule in this market: %s" % market_ev["why"])
    add("news", not news_veto, "No severe headline in the last 24 hours" if not news_veto else "Severe headline: %s" % news_veto)
    nd = nd_for(ref)
    cand["plan"] = {"ref": ref, "stop": stop, "target": target, "qty": qty, "variant": key, "variant_label": ST.vlabel(v),
                    "entry_fill": e_fill, "entry_costs": quant.fill_costs(market, "buy", qty, e_fill), "entry_min": entry_min,
                    "loss_net": econ["loss_net"], "win_net": econ["win_net"], "rr_net": econ["rr_net"], "breakeven": econ["breakeven"],
                    "cost_r": econ["cost_r"], "capital": econ["capital"], "liq": liq, "tick": tick, "tR": v[2],
                    "train_mean": tmean, "train_n": tn, "nd": nd}
    cand["tm"] = tm
    return finish(cand)


def finish(cand):
    ok = all(g["ok"] for g in cand["gates"])
    cand["decision"] = {"taken": False, "stage": "risk" if ok and cand.get("plan") else "gates",
                        "reasons": [g["text"] for g in cand["gates"] if not g["ok"]]}
    return cand


# ----------------------------------------------------------------- main
def main():
    uni = json.load(open(os.path.join(ROOT, "scripts", "universe.json")))
    rules = {m: json.load(open(os.path.join(ROOT, "trader-budget", "config.%s.example.json" % m))) for m in ("india", "crypto")}
    os.makedirs(os.path.join(OUT, "bars"), exist_ok=True)
    os.makedirs(STATE, exist_ok=True)
    now_ist = dt.datetime.now(IST)
    now_utc = dt.datetime.now(UTC)
    nse_min = now_ist.hour * 60 + now_ist.minute
    stats = {"symbols": 0, "bars": 0, "daily_bars": 0, "replays": 0, "sessions_backtested": 0, "oos_trades": 0,
             "headlines": 0, "checks": 0, "scanned": 0, "quarantined": 0, "forecasts_new": 0, "outcomes_new": 0}
    desks = {}
    health = load_state("health.json", {"runs": []})

    # ---- 1 data, 2 data checks
    log("Data", "Fetching 5-minute and daily bars for %d symbols (NSE from Yahoo, crypto from Binance)" % sum(len(v) for v in uni.values()))
    t = time.time()
    crules = binance_rules([c["sym"] for c in uni["crypto"]])
    rows = {"indices": [], "stocks": [], "crypto": []}
    S, IDX = {}, {}
    providers = {"yahoo_fail": 0, "binance_fail": 0, "fallback": []}
    jobs = [(k, it) for k in ("indices", "stocks", "crypto") for it in uni[k]]
    with cf.ThreadPoolExecutor(10) as ex:
        for kind, item, res, daily, tz, second in ex.map(lambda j: fetch(*j), jobs):
            if not res:
                providers["yahoo_fail" if kind != "crypto" else "binance_fail"] += 1
                continue
            market = "crypto" if kind == "crypto" else "india"
            meta = res.get("meta") or {}
            if kind == "indices":
                days, qc = dataqc.parse_intraday(res, tz, "india", now_utc)
                drows = daily_rows(daily, tz)
                IDX[item["sym"]] = {"days": days, "daily": drows, "qc": qc}
                if drows:
                    save_daily(item["sym"], drows)
            elif kind == "stocks":
                days, qc = dataqc.parse_intraday(res, tz, market, now_utc, want_symbol=item["sym"] + ".NS", want_currency="INR")
                drows = daily_rows(daily, tz)
                dataqc.check_daily([(x[0], x[4]) for x in drows], days, qc)
            else:
                binance_src = meta.get("provider") == "Binance spot"
                if not binance_src:
                    providers["fallback"].append(item["sym"])
                days, qc = dataqc.parse_intraday(res, tz, market, now_utc, want_symbol=item["sym"] + ("USDT" if binance_src else "-USD"),
                                                 want_currency="USDT" if binance_src else "USD")
                drows = daily_rows(daily, tz)
                if second and qc.get("partial") or (second and days):
                    ours = (qc.get("partial") or {}).get("b", [None] * 4)[3] or (days[-1]["b"][-1][3] if days and days[-1]["b"] else None)
                    theirs = ((second or {}).get("meta") or {}).get("regularMarketPrice")
                    dataqc.cross_check(qc, ours, theirs, "Yahoo %s-USD" % item["sym"])
                if not binance_src:
                    dataqc._issue(qc, "fallback_provider", 1, "Binance unreachable; Yahoo USD prices")
                    qc["status"] = dataqc.status_of(qc)
            if market == "crypto":
                dataqc.stale(qc, market, True)
            q = quote(res, days, qc.get("partial"))
            stats["bars"] += sum(len(d["b"]) for d in days)
            today = days[-1] if days else None
            nd = nd_for(q["price"])
            closes = [b[3] for b in today["b"]] if today else []
            step_ = max(1, len(closes) // 40)
            row = dict(item, price=r(q["price"], nd), prev=r(q["prev"], nd), chg=r(q["chg"], 3), high=r(q["high"], nd),
                       low=r(q["low"], nd), vol=q["vol"], time=q["time"], day=today["d"] if today else None,
                       spark=[r(c, nd) for c in closes[::step_]], qc=qc["status"], cur="INR" if market == "india" else meta.get("currency", "USD"))
            rows[kind].append(row)
            if kind == "indices":
                continue
            stats["daily_bars"] += len(drows)
            if qc["status"] == "quarantine":
                stats["quarantined"] += 1
            cr = crules.get(item["sym"], {}) if market == "crypto" else {}
            tick_fn = (lambda p, t_=cr.get("tick"): quant.tick_for("crypto", p, t_)) if market == "crypto" else (lambda p: quant.nse_tick(p))
            S[item["sym"]] = {"kind": "crypto" if kind == "crypto" else "stock", "market": market, "item": item, "row": row, "days": days,
                              "D": daily_arrays(drows), "daily": drows, "qc": qc, "tick_fn": tick_fn, "step": cr.get("step"),
                              "src": meta.get("provider") or "Yahoo Finance", "price": q["price"]}
            save_daily(item["sym"], drows)
            with open(os.path.join(OUT, "bars", item["sym"].replace("&", "_") + ".json"), "w") as fh:
                slim = [{"d": d["d"], "t": d["t"], "b": [[r(x, nd + 2) for x in b] for b in d["b"]], "v": d["v"]} for d in days]
                json.dump({"sym": item["sym"], "tz": "UTC" if market == "crypto" else "IST", "cur": row["cur"],
                           "src": S[item["sym"]]["src"], "qc": {"status": qc["status"], "issues": qc["issues"]},
                           "partial": qc.get("partial"), "days": slim}, fh, separators=(",", ":"))
    nse_today = any(s["days"] and s["days"][-1]["d"] == now_ist.strftime("%Y-%m-%d") for s in S.values() if s["kind"] == "stock")
    nse_hours = now_ist.weekday() < 5 and 555 <= nse_min < 930
    for sym, s in S.items():
        if s["kind"] == "stock" and nse_hours and nse_today:
            dataqc.stale(s["qc"], "india", True)
            s["row"]["qc"] = s["qc"]["status"]
    if nse_hours and not nse_today:
        providers["nse_no_bars_today"] = True          # a holiday, or Yahoo has no NSE bars yet
    for k in rows:
        order = [i["sym"] for i in uni[k]]
        rows[k].sort(key=lambda x: order.index(x["sym"]))
    stats["symbols"] = sum(len(v) for v in rows.values())
    qc_summary = {"ok": sum(1 for s in S.values() if s["qc"]["status"] == "ok"), "warn": sum(1 for s in S.values() if s["qc"]["status"] == "warn"),
                  "quarantine": sorted(sym for sym, s in S.items() if s["qc"]["status"] == "quarantine"), "providers": providers,
                  "issues": {}}
    for sym, s in S.items():
        for it in s["qc"]["issues"]:
            qc_summary["issues"][it["code"]] = qc_summary["issues"].get(it["code"], 0) + it["n"]
    prevq = load_state("quarantine.json", {})
    curq, incidents = dataqc.quarantine_ledger(prevq, {sym: s["qc"] for sym, s in S.items()}, now_utc.isoformat(timespec="minutes"))
    save_state("quarantine.json", curq)
    desks["data"] = {"seconds": r(time.time() - t, 1), "qc": qc_summary, "incidents": incidents}
    log("Data", "%d symbols, %s completed 5-minute bars, %s daily bars in %.1fs" % (stats["symbols"], format(stats["bars"], ","), format(stats["daily_bars"], ","), time.time() - t))
    log("Data checks", "%d clean, %d with warnings, %d quarantined%s" % (qc_summary["ok"], qc_summary["warn"], len(qc_summary["quarantine"]),
        (": " + ", ".join(qc_summary["quarantine"])) if qc_summary["quarantine"] else ""))

    def session(kind):
        if kind == "crypto":
            return True, now_utc.hour * 60 + now_utc.minute, now_utc
        last_day = max((s["days"][-1]["d"] for s in S.values() if s["kind"] == "stock" and s["days"]), default=None)
        open_ = now_ist.weekday() < 5 and 555 <= nse_min < 930 and last_day == now_ist.strftime("%Y-%m-%d")
        return open_, nse_min, now_ist

    # ---- 3 regimes (point in time: daily bars before today)
    t = time.time()
    today_key = {"stock": now_ist.strftime("%Y-%m-%d"), "crypto": now_utc.strftime("%Y-%m-%d")}
    nifty = (IDX.get("^NSEI") or {}).get("daily") or []
    vix = (IDX.get("^INDIAVIX") or {}).get("daily") or []
    btc = (S.get("BTC") or {}).get("daily") or []
    mkt_regime = {"india": regime_at(nifty, today_key["stock"]), "crypto": regime_at(btc, today_key["crypto"])}
    if vix and mkt_regime["india"]:
        vx = [x[4] for x in vix if x[0] < today_key["stock"]][-250:]
        if vx:
            mkt_regime["india"]["vix"] = r(vx[-1])
            mkt_regime["india"]["vix_rank"] = r(sum(1 for x in vx if x <= vx[-1]) / len(vx), 3)
    for sym, s in S.items():
        s["regime"] = regime_at(s["daily"], today_key[s["kind"]])
    desks["regimes"] = {"market": mkt_regime, "seconds": r(time.time() - t, 2)}
    log("Regimes", "India: %s; crypto: %s" % (
        ("trend %s, volatility %s" % (mkt_regime["india"]["trend"], mkt_regime["india"]["vol"])) if mkt_regime["india"] else "not enough history",
        ("trend %s, volatility %s" % (mkt_regime["crypto"]["trend"], mkt_regime["crypto"]["vol"])) if mkt_regime["crypto"] else "not enough history"))

    # ---- 4 scanner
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

    # ---- analyst, big money
    t = time.time()
    for sym, s in S.items():
        s["an"] = analyst(s["D"])
        s["bm"] = big_money(s["days"], 0 if s["kind"] == "crypto" else 555)
    desks["analyst"] = {"seconds": r(time.time() - t, 2), "count": sum(1 for s in S.values() if s["an"])}
    spikes = sorted([(s["bm"]["ratio"], sym) for sym, s in S.items() if s["bm"] and s["bm"]["ratio"]], reverse=True)
    desks["bigmoney"] = {"top": [{"sym": sym, "ratio": rt, "name": S[sym]["item"]["name"], "chg": S[sym]["row"]["chg"]} for rt, sym in spikes[:12]],
                         "seconds": r(time.time() - t, 2)}

    # ---- 5 rule evidence: every past session, walk-forward, pooled per market
    t = time.time()
    vmap = {ST.vkey(v): v for v in ST.VARIANTS}
    pooled = {"india": [], "crypto": []}
    dates = {"india": set(), "crypto": set()}
    for sym, s in S.items():
        ins, _, _ = session(s["kind"])
        days = s["days"]
        s["today"] = days[-1] if days and days[-1]["d"] == today_key[s["kind"]] and ins else None
        s["past"] = days[:-1] if s["today"] is not None else days
        bad = set(s["qc"].get("spike_days", []))
        if bad:
            s["past"] = [d for d in s["past"] if d["d"] not in bad]      # a reverted one-bar spike: a likely bad tick
        s["sess"], s["oos"], s["oos_sum"] = [], [], {"n": 0}
        if s["qc"]["status"] == "quarantine":
            continue
        s["sess"] = ST.orb_sessions(s["past"], s["market"], rules[s["market"]], s["tick_fn"], s["step"])
        stats["sessions_backtested"] += sum(1 for x in s["sess"] if x["fired"]) * len(ST.VARIANTS)
        dates[s["market"]] |= {x["d"] for x in s["sess"]}
    choice = {}
    for m in ("india", "crypto"):
        sb = {sym: s["sess"] for sym, s in S.items() if s["market"] == m and s.get("sess")}
        wfp, choice[m] = ST.walk_forward_pooled(sb)
        for sym, trades in wfp.items():
            oos = []
            for tr in trades:
                kind, rn, rg = tr["res"]
                reg = regime_at(S[sym]["daily"], tr["d"])
                oos.append({"d": tr["d"], "sym": sym, "key": tr["key"], "kind": kind, "r_net": rn, "r_gross": rg,
                            "train_mean": tr["train_mean"], "trend": reg["trend"] if reg else None, "vol": reg["vol"] if reg else None})
            S[sym]["oos"] = oos
            S[sym]["oos_sum"] = ST.summarize(oos)
            stats["oos_trades"] += len(oos)
            pooled[m] += oos
    market_ev = {}
    for m in ("india", "crypto"):
        tr = pooled[m]
        sm = ST.summarize(tr)
        smg = ST.summarize(tr, "r_gross")
        bs = quant.stationary_bootstrap_mean(ST.by_session(tr, sorted(dates[m])), alpha=quant.GATES["pooled_alpha"]) if tr else {"n": 0}
        enough = sm.get("n", 0) >= quant.GATES["min_pooled_trades"]
        active = enough and (bs.get("lower_one_sided") or -1) > 0
        why = ("active: %d out-of-sample trades, %+.3fR after costs, 90%% lower bound %+.3fR" % (sm["n"], sm["mean"], bs["lower_one_sided"]) if active else
               "suspended: only %d out-of-sample trades (needs %d)" % (sm.get("n", 0), quant.GATES["min_pooled_trades"]) if not enough else
               "suspended: %d out-of-sample trades average %+.3fR after costs; 90%% lower bound %+.3fR is not above zero" % (sm["n"], sm["mean"], bs["lower_one_sided"]))
        by_reg = {}
        for o in tr:
            for dim in ("trend", "vol"):
                k = "%s:%s" % (dim, o.get(dim))
                by_reg.setdefault(k, []).append(o["r_net"])
        market_ev[m] = {"status": "active" if active else "suspended", "why": why, "strategy": ST.ORB_VERSION,
                        "net": {k: r(v, 4) for k, v in sm.items()} if sm.get("n") else {"n": 0},
                        "gross_mean": r(smg.get("mean"), 4), "ci90": [r(bs.get("lo"), 4), r(bs.get("hi"), 4)],
                        "lower90": r(bs.get("lower_one_sided"), 4), "sessions": len(dates[m]),
                        "by_regime": {k: {"n": len(v), "mean": r(sum(v) / len(v), 4)} for k, v in sorted(by_reg.items())},
                        "chosen": [{"key": k, "label": ST.vlabel(vmap[k]), "n": n} for k, n in Counter(o["key"] for o in tr).most_common(6)]}
    live_choice = {}
    for m in ("india", "crypto"):
        sb = {sym: s["sess"] for sym, s in S.items() if s["market"] == m and s.get("sess")}
        ds = sorted(dates[m])
        cut = ds[-ST.EMBARGO] if len(ds) >= ST.EMBARGO else None   # leave out the last session(s): the embargo
        past = [r_ for rows_ in sb.values() for r_ in rows_ if cut is None or r_["d"] < cut]   # not "rows": that name holds the page's rows
        live_choice[m] = ST.choose([{"res": r_["res"]} for r_ in past], len(past))
        market_ev[m]["next_variant"] = live_choice[m][0]
        market_ev[m]["next_variant_label"] = ST.vlabel(vmap[live_choice[m][0]]) if live_choice[m][0] else None
    desks["evidence"] = {"seconds": r(time.time() - t, 1), "market": market_ev}
    for m in ("india", "crypto"):
        log("Rule evidence", "%s breakout rule %s" % ("NSE" if m == "india" else "Crypto", market_ev[m]["why"]))

    # ---- headlines for the symbols the page shows first (context and a veto, never a score)
    t = time.time()
    def rank_key(sym):
        s = S[sym]
        return (s["oos_sum"].get("mean") or -9) if s["oos_sum"].get("n", 0) >= 5 else -9
    live = {}
    for sym, s in S.items():
        ins, mn, _ = session(s["kind"])
        live[sym] = live_state(s["market"], s["today"], rules[s["market"]], mn) if ins and s["today"] else {"state": "closed"}
    fresh = [sym for sym in S if live[sym]["state"] == "fresh"]
    by_rank = sorted(S, key=lambda x: -rank_key(x))
    news_syms = list(dict.fromkeys(fresh + [x for x in by_rank if S[x]["kind"] == "stock"][:12] + [x for x in by_rank if S[x]["kind"] == "crypto"][:5]))
    news_items, seen_titles = [], set()
    for market, syms in (("india", [x for x in news_syms if S[x]["kind"] == "stock"]), ("crypto", [x for x in news_syms if S[x]["kind"] == "crypto"])):
        if not syms:
            continue
        doc = run_skill([os.path.join(ROOT, "trader-news", "news.py"), "--tickers"] + syms + ["--no-sec", "--no-moves", "--hours", "48",
                        "--json", "--dry-run", "--state", os.path.join(STATE, "news-seen.json")], market)
        for it in (doc or {}).get("items") or []:
            tk, title = it.get("ticker"), (it.get("title") or "")[:220]
            nt = norm_title(title)
            if tk not in S or JUNK.search(title) or nt in seen_titles:
                continue
            seen_titles.add(nt)
            ha = hours_ago(it.get("time"), now_utc)
            if ha is not None and ha < -0.25:
                continue                                    # a timestamp in the future is not trusted
            n = {"title": title, "time": it.get("time"), "source": it.get("source"), "link": it.get("link"),
                 "sent": sentiment(title), "event": classify(title), "tier": 1 if TIER1.search(it.get("source") or "") else 2,
                 "severe": bool(SEVERE.search(title)), "hours": r(ha, 1)}
            S[tk].setdefault("news", []).append(n)
            news_items.append(dict(n, sym=tk))
    stats["headlines"] = len(news_items)
    for sym in news_syms:
        S[sym]["news"] = sorted(S[sym].get("news", []), key=lambda x: x["time"] or "", reverse=True)[:6]
    news_items.sort(key=lambda x: x["time"] or "", reverse=True)
    desks["news"] = {"items": news_items[:40], "seconds": r(time.time() - t, 1), "symbols": len(news_syms),
                     "note": "Headlines are shown as context. They never change a score; a severe one (fraud, raid, default, halt, ban, resignation, hack) blocks a new automated entry for 24 hours."}
    log("News", "%d headlines for %d symbols (context only)" % (len(news_items), len(news_syms)))

    # ---- 6 triggers, 7 Time Machine, 8 gates
    t = time.time()
    cands = {"stock": [], "crypto": []}
    for sym in fresh:
        s = S[sym]
        ins, mn, _ = session(s["kind"])
        ref = (s["qc"].get("partial") or {}).get("b", [None] * 4)[3] or s["today"]["b"][-1][3]
        veto = next((n["title"] for n in s.get("news", []) if n["severe"] and (n["hours"] is None or n["hours"] <= 24)), None)
        c = decide(sym, s, s["market"], rules[s["market"]], s["past"], live_choice[s["market"]], live[sym], mn, ref, market_ev[s["market"]], vmap, s["step"], veto)
        if c.get("tm"):
            stats["replays"] += c["tm"]["n"]
        c.update(sym=sym, name=s["item"]["name"], sector=s["item"].get("sector", "Crypto"), kind=s["kind"], market=s["market"])
        adv = (s["an"] or {}).get("avg_vol20")
        c["adv"] = adv * s["price"] if adv and s["kind"] == "stock" and s["price"] else None
        cands[s["kind"]].append(c)
    desks["triggers"] = {"seconds": r(time.time() - t, 1), "fresh": len(fresh),
                         "states": {k: sum(1 for v in live.values() if v["state"] == k) for k in sorted({v["state"] for v in live.values()})}}
    log("Triggers", "%d fresh breakouts; %s" % (len(fresh), ", ".join("%s %d" % kv for kv in desks["triggers"]["states"].items())))

    # ---- 9 broker
    events = []
    for inc in incidents:
        events.append({"kind": "data", "sym": inc["sym"], "text": inc["text"]})
    prices = {sym: s["price"] for sym, s in S.items()}
    bars_by_day = {sym: {d["d"]: {"t": d["t"], "b": d["b"]} for d in s["days"][-3:]} for sym, s in S.items() if s["days"]}
    corr_cache = {}

    def corr(a, b):
        k = tuple(sorted((a, b)))
        if k not in corr_cache:
            corr_cache[k] = corr_daily(S[a]["daily"], S[b]["daily"]) if a in S and b in S else None
        return corr_cache[k]
    pause = load_state("pause.json", {})
    if os.environ.get("TM_PAUSE") == "1":
        pause = {"paused": True, "reason": "TM_PAUSE is set"}
    books = {}
    for kind, key in (("stock", "india"), ("crypto", "crypto")):
        ins, mn, now_local = session(kind)
        book = load_state("book-%s.json" % key, {})
        books[key] = broker(book, cands[kind], prices, bars_by_day, rules[key], now_local, now_local.strftime("%Y-%m-%d"),
                            kind == "crypto", ins, events, ctx={"corr": corr, "pause": pause})
        save_state("book-%s.json" % key, books[key])
        stats["checks"] += sum(len(c.get("gates", [])) + len((c.get("risk") or {}).get("checks", [])) for c in cands[kind])
    log("Broker", "Paper only. India: %d open, %d closed. Crypto: %d open, %d closed" % (
        len(books["india"]["open"]), len(books["india"]["closed"]), len(books["crypto"]["open"]), len(books["crypto"]["closed"])))

    # ---- 10 ledger: forecasts for every fresh trigger with a plan, outcomes for forecasts whose day is over
    t = time.time()
    lpath = os.path.join(STATE, "ledger.jsonl")
    lines = ledger.load(lpath)
    ok_chain, bad_at = ledger.verify(lines)
    fc, oc = ledger.index(lines)
    for kind in ("stock", "crypto"):
        for c in cands[kind]:
            if not c.get("tm") or not c.get("plan"):
                continue
            s = S[c["sym"]]
            fid = "%s:%s:%s:%s" % (c["market"], c["sym"], today_key[kind], ST.ORB_VERSION)
            c["forecast_id"] = fid
            if fid in fc:
                continue
            pl, tm = c["plan"], c["tm"]
            ins, mn, now_local = session(kind)
            rec = {"type": "forecast", "id": fid, "at": now_local.isoformat(timespec="seconds"), "market": c["market"], "sym": c["sym"],
                   "day": today_key[kind], "cutoff_min": (mn // 5) * 5, "entry_min": pl["entry_min"], "until_min": tmin(rules[c["market"]]["flat_by"]),
                   "strategy": ST.ORB_VERSION, "calc": quant.VERSION, "engine": VERSION, "variant": pl["variant"],
                   "plan": {"ref": pl["ref"], "stop": pl["stop"], "target": pl["target"], "qty": pl["qty"], "tick": pl["tick"], "liq": pl["liq"]},
                   "features": {"or": [live[c["sym"]]["or"][0], live[c["sym"]]["or"][1]], "trig_min": c["trig_t"], "age_min": c["age"],
                                "regime": s.get("regime"), "market_regime": mkt_regime.get(c["market"]), "oos_n": s["oos_sum"].get("n", 0),
                                "oos_mean": r(s["oos_sum"].get("mean"), 4), "pooled_lower90": market_ev[c["market"]]["lower90"],
                                "data_qc": s["qc"]["status"]},
                   "probs": {"p_target_first": r(tm["tf"], 4), "p_stop_first": r(tm["sf"], 4), "p_time": r(tm["nei"], 4), "p_net_pos": r(tm["p_net_pos"], 4)},
                   "expected": {"ev_net": r(tm["ev_net"], 4), "ev_gross": r(tm["ev_gross"], 4), "cost_r": r(pl["cost_r"], 4), "es5": r(tm["es"], 4),
                                "sim_n": tm["n"], "sim_method": tm["method"], "mc_se": r(tm["mc_se"], 5)},
                   "decision": {"taken": bool(c["decision"].get("taken")), "reasons": c["decision"].get("reasons", [])}}
            ledger.append(lpath, lines, rec)
            fc[fid] = rec
            stats["forecasts_new"] += 1
    for fid, f in list(fc.items()):
        if fid in oc:
            continue
        kind = "crypto" if f["market"] == "crypto" else "stock"
        _, mn, _ = session(kind)
        day_over = f["day"] < today_key[kind] or mn >= f["until_min"] + 10
        s = S.get(f["sym"])
        if not day_over or not s:
            continue
        day = next((d for d in s["days"] if d["d"] == f["day"]), None)
        if not day:
            if f["day"] < (dt.datetime.now(UTC) - dt.timedelta(days=5)).strftime("%Y-%m-%d"):
                ledger.append(lpath, lines, {"type": "outcome", "id": fid, "at": now_utc.isoformat(timespec="seconds"), "kind": "no_data"})
                oc[fid] = True
            continue
        j0 = next((j for j, m in enumerate(day["t"]) if m >= f["entry_min"]), None)
        pl = f["plan"]
        if j0 is None:
            kind_, jb, bar_open, close = "time", None, None, pl["ref"]
        else:
            kind_, jb, bar_open, close = ST.walk_exit(day, j0, f["until_min"], pl["stop"], pl["target"])
            if jb == j0:
                bar_open = day["b"][j0][0]
        level = pl["stop"] if kind_ == "stop" else pl["target"] if kind_ == "target" else None
        tn = quant.trade_net(f["market"], pl["qty"], pl["ref"], pl["stop"], kind_, level, bar_open, close, pl.get("liq"), pl.get("tick"))
        taken = next((c for b in books.values() for c in b["closed"] if c.get("forecast") == fid), None)
        ledger.append(lpath, lines, {"type": "outcome", "id": fid, "at": now_utc.isoformat(timespec="seconds"), "kind": kind_,
                                     "r_net": r(tn["r_net"], 4), "r_gross": r(tn["r_gross"], 4), "gapped": tn["gapped"],
                                     "paper": {"net": taken["net"], "R_net": taken.get("R_net")} if taken else None})
        oc[fid] = True
        stats["outcomes_new"] += 1
    lm = ledger.metrics(lines)
    recent = [ln["rec"] for ln in lines[-60:]][::-1]
    ledger_doc = {"head": ledger.head(lines), "lines": len(lines), "chain_ok": ok_chain, "chain_bad_at": bad_at, "metrics": lm, "recent": recent,
                  "note": "Forecasts are written before their outcome and never edited. Each line carries the hash of the one before it."}
    with open(os.path.join(OUT, "ledger.json"), "w") as fh:
        json.dump(ledger_doc, fh, separators=(",", ":"))
    desks["ledger"] = {"seconds": r(time.time() - t, 2), "lines": len(lines), "chain_ok": ok_chain, "new_forecasts": stats["forecasts_new"],
                       "new_outcomes": stats["outcomes_new"], "resolved": lm["all"]["resolved"]}
    log("Ledger", "%d new forecasts, %d new outcomes, %d lines, hash chain %s" % (stats["forecasts_new"], stats["outcomes_new"], len(lines), "intact" if ok_chain else "BROKEN at line %s" % bad_at))

    # ---- picks and leaderboard for the pages
    def score_of(sym):
        s = S[sym]
        so, an, bm = s["oos_sum"], s["an"] or {}, s["bm"] or {}
        parts = []
        if so.get("n"):
            parts.append(("Walk-forward record", max(-25, min(25, (so["mean"] or 0) * 60)), "Breakout rule out of sample: %d trades, %+.2fR on average after costs" % (so["n"], so["mean"] or 0)))
        tr = an.get("trend", 0)
        parts.append(("Trend", (tr - 1.5) * 3, "%d of 3 trend checks up (price > 20-day > 50-day > 200-day average)" % tr))
        rsi = an.get("rsi")
        if rsi is not None:
            parts.append(("Momentum", -8 if rsi > 78 else 4 if 50 <= rsi <= 70 else -3 if rsi < 35 else 0,
                          "RSI %.0f%s" % (rsi, " (overbought)" if rsi > 78 else " (healthy)" if 50 <= rsi <= 70 else "")))
        if bm.get("ratio"):
            parts.append(("Volume", max(-2, min(6, (bm["ratio"] - 1) * 4)), "Volume %.1fx the usual for this time of day" % bm["ratio"]))
        if hits.get(sym):
            names = sorted(set(hits[sym]))
            parts.append(("Scanner setup", 4 + 1.5 * len(names), "trader-scanner found: " + ", ".join(names)))
        return max(0, min(100, 45 + sum(p[1] for p in parts))), parts

    STATE_TEXT = {"fresh": "Broke out just now", "triggered_earlier": "Broke out earlier today", "waiting": "Waiting for a breakout",
                  "range_forming": "Opening range forming", "window_closed": "Entry window over", "no_range": "Opening range incomplete",
                  "no_bars": "No bars yet today", "closed": "Market closed"}
    picks = {"stock": [], "crypto": []}
    for kind in ("stock", "crypto"):
        for c in cands[kind]:
            s = S[c["sym"]]
            sc, parts = score_of(c["sym"])
            tm, pl = c.get("tm"), c.get("plan")
            best = None
            if tm and pl:
                nd = pl["nd"]
                best = {"entry": r(pl["ref"], nd), "stop": r(pl["stop"], nd + 2), "target": r(pl["target"], nd + 2), "tR": pl["tR"], "tf": r(tm["tf"], 4),
                        "sf": r(tm["sf"], 4), "nei": r(tm["nei"], 4), "ev": r(tm["ev_net"], 4), "ev_gross": r(tm["ev_gross"], 4),
                        "stop_kind": pl["variant"].split(":")[0], "verdict": "Net expected value %+.2fR after costs" % tm["ev_net"]}
            tmd = None
            if tm:
                tmd = {k: (r(v, 5) if isinstance(v, float) else v) for k, v in tm.items() if not k.startswith("_") and k != "fan"}
                tmd.update(best=best, replays=tm["n"], entry_min=pl["entry_min"] if pl else None, fan=tm.get("fan"))
                hb = np.histogram(np.clip(tm["_r"], -2.0, (pl["tR"] if pl else 2) + 0.5), bins=24)
                tmd["hist_R"] = {"counts": [int(x) for x in hb[0]], "edges": [r(x, 3) for x in hb[1]]}
            picks[kind].append({
                "sym": c["sym"], "name": c["name"], "sector": c["sector"], "kind": kind, "price": s["row"]["price"], "chg": s["row"]["chg"],
                "score": r(sc, 1), "parts": [{"name": p[0], "pts": r(p[1], 1), "text": p[2]} for p in parts],
                "why": [p[2] for p in sorted(parts, key=lambda p: -abs(p[1]))], "state": c["state"], "state_text": STATE_TEXT.get(c["state"]),
                "gates": c["gates"], "decision": c.get("decision"), "risk": c.get("risk") or {"verdict": "BLOCK", "checks": []},
                "tm": tmd, "an": s["an"], "bm": s["bm"], "news": s.get("news", [])[:4], "regime": s.get("regime"), "qc": s["qc"]["status"],
                "oos": {k: r(v, 4) if isinstance(v, float) else v for k, v in s["oos_sum"].items()},
                "plan": {"entry": best["entry"], "stop": best["stop"], "target": best["target"], "tR": best["tR"], "qty": pl["qty"],
                         "cost": r(pl["capital"]), "loss": r(pl["loss_net"]), "gain": r(pl["win_net"]), "stop_rule": pl["variant_label"],
                         "entry_time": hm(pl["entry_min"]), "flat_by": rules[c["market"]]["flat_by"], "mode": "now",
                         "rr_net": r(pl["rr_net"], 3), "breakeven": r(pl["breakeven"], 4), "cost_r": r(pl["cost_r"], 4)} if best else None,
                "forecast_id": c.get("forecast_id")})
        picks[kind].sort(key=lambda p: (not (p["decision"] or {}).get("taken"), -(p["tm"] or {}).get("ev_net", -9)))
    leader = []
    for sym, s in S.items():
        sc, parts = score_of(sym)
        so = s["oos_sum"]
        lv = live.get(sym, {})
        key = live_choice[s["market"]][0]
        leader.append({"sym": sym, "name": s["item"]["name"], "kind": s["kind"], "score": r(sc, 1), "state": lv.get("state"),
                       "state_text": STATE_TEXT.get(lv.get("state")), "dist_pct": r(lv.get("dist_pct"), 3),
                       "or": [r(x, nd_for(x) + 2) for x in lv["or"]] if lv.get("or") else None, "qc": s["qc"]["status"],
                       "ev": r(so.get("mean"), 4), "tf": r(so.get("tf"), 3), "sf": r(so.get("sf"), 3), "verdict": "Walk-forward, after costs",
                       "oos": {k: r(v, 4) if isinstance(v, float) else v for k, v in so.items()}, "regime": s.get("regime"),
                       "next_variant": key, "next_variant_label": ST.vlabel(vmap[key]) if key else None,
                       "hist": {"fired": so.get("n", 0), "t": round((so.get("tf") or 0) * so.get("n", 0)), "s": round((so.get("sf") or 0) * so.get("n", 0)),
                                "n": round((so.get("nei") or 0) * so.get("n", 0)), "avgR": r(so.get("mean"), 3)}})
    leader.sort(key=lambda x: -x["score"])

    # ---- alerts
    old_alerts = load_state("alerts.json", [])
    stamp = now_ist.isoformat(timespec="minutes")
    for kind in ("stock", "crypto"):
        for c in cands[kind]:
            d = c.get("decision") or {}
            if d.get("taken"):
                continue
            events.append({"kind": "reject", "sym": c["sym"], "text": "%s broke out; no paper trade: %s" % (c["sym"], "; ".join(d.get("reasons", [])[:2]) or "rejected")})
    for sym, rt in [(x[1], x[0]) for x in spikes[:5] if x[0] >= 2]:
        events.append({"kind": "volume", "sym": sym, "text": "%s volume %.1fx the usual for this time of day" % (sym, rt)})
    if 555 <= nse_min < 560 and now_ist.weekday() < 5:
        events.append({"kind": "bell", "sym": "", "text": "NSE opening bell"})
    seen = {(a["sym"], a["text"]) for a in old_alerts[-300:]}
    fresh_alerts = [dict(e, at=stamp) for e in events if (e["sym"], e["text"]) not in seen]
    alerts = (old_alerts + fresh_alerts)[-300:]
    save_state("alerts.json", alerts)
    log("Alerts", "%d new alerts" % len(fresh_alerts))

    # ---- system health
    runs = health.get("runs", [])
    prev_at = runs[-1]["at"] if runs else None
    run = {"at": int(time.time()), "seconds": r(time.time() - T0, 1), "symbols": stats["symbols"], "quarantined": stats["quarantined"],
           "yahoo_fail": providers["yahoo_fail"], "binance_fail": providers["binance_fail"], "fallback": len(providers["fallback"]),
           "gap_min": r((time.time() - prev_at) / 60, 1) if prev_at else None, "chain_ok": ok_chain}
    runs = (runs + [run])[-600:]
    save_state("health.json", {"runs": runs})
    gaps = [x["gap_min"] for x in runs if x.get("gap_min") is not None]
    health_doc = {"runs": runs[-200:], "last": run, "median_gap_min": r(float(np.median(gaps)), 1) if gaps else None,
                  "max_gap_min": r(max(gaps), 1) if gaps else None, "scheduler": "GitHub Actions cron (every 5 minutes in NSE hours, hourly otherwise; runs can start late or be skipped)",
                  "backend": "Supabase not configured: personal accounts and AutoPilot run in your browser only",
                  "versions": {"engine": VERSION, "calc": quant.VERSION, "strategy": ST.ORB_VERSION}}
    with open(os.path.join(OUT, "health.json"), "w") as fh:
        json.dump(health_doc, fh, separators=(",", ":"))

    # ---- write
    analyst_table = [dict({"sym": sym, "name": s["item"]["name"], "kind": s["kind"], "price": s["row"]["price"], "chg": s["row"]["chg"]}, **(s["an"] or {}))
                     for sym, s in S.items() if s["an"]]
    for a in analyst_table:
        a.pop("avg_vol20", None)
    market = dict(rows, scanner={k: scan[k] for k in ("india_orb", "india_daily", "crypto_orb")}, rules=rules,
                  built_at=int(time.time()), built_ist=now_ist.strftime("%-d %b %Y, %-I:%M %p IST"))
    with open(os.path.join(OUT, "market.json"), "w") as fh:
        json.dump(market, fh, separators=(",", ":"))
    engine = {"built_at": market["built_at"], "built_ist": market["built_ist"], "seconds": r(time.time() - T0, 1),
              "version": {"engine": VERSION, "calc": quant.VERSION, "strategy": ST.ORB_VERSION}, "stats": stats, "log": LOG,
              "strategy": market_ev, "picks": picks, "leader": leader, "analyst": analyst_table, "desks": desks,
              "alerts": alerts[-80:][::-1], "risk_limits": RISK, "gates": quant.GATES,
              "books": {k: {kk: vv for kk, vv in b.items() if kk != "curve"} | {"curve": b["curve"][-600:], "closed": b["closed"][-100:]}
                        for k, b in books.items()},
              "ledger": {"head": ledger_doc["head"], "lines": len(lines), "chain_ok": ok_chain, "resolved": lm["all"]["resolved"]},
              "session": {"nse_open": session("stock")[0]}, "paused": bool(pause.get("paused"))}
    with open(os.path.join(OUT, "engine.json"), "w") as fh:
        json.dump(engine, fh, separators=(",", ":"))
    log("Done", "Engine finished in %.1fs" % (time.time() - T0))
    return 0 if rows["stocks"] else 1


if __name__ == "__main__":
    sys.exit(main())
