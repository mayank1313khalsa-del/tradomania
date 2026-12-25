#!/usr/bin/env python3
"""Tradomania Five: a slow, rules-only committee bot, and its honest test.

  python3 scripts/five.py              # fetch long daily history, test, write site/data/five.json
  python3 scripts/five.py --if-older 72000

What it does: once a month it ranks the universe with a small committee of published ideas, lets a
market-regime check and a trend check veto, and holds at most five names until the next month.
Nothing is copied from another project's code. The ideas and where they come from are in
docs/4.0/BOTS.md.

How it is tested (all fixed before the test period was looked at):
  - decisions use closes up to the last session of the month; fills are at the next session's open;
  - every fill pays NSE delivery charges (or the crypto fee) plus spread and slippage;
  - the variants compete on the DESIGN period only; the winner is then run once on the later TEST
    period, and that is the number the site shows;
  - it is compared with buy-and-hold of the index, with an equal-weight basket of the same universe,
    and with random five-name portfolios under the same rules. The last two share this universe's
    survivorship bias (today's large names, looked at backwards), so beating the index alone proves
    nothing: the bot has to beat them;
  - a stationary bootstrap of the monthly difference against the equal-weight basket gives an
    interval. "edge" is only true when that interval is above zero.
"""
import argparse
import concurrent.futures
import datetime as dt
import json
import math
import os
import random
import sys
import time
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "site", "data", "five.json")
KEPT = os.path.join(ROOT, "state", "five.json")       # kept between scheduled runs on the state branch
CACHE = os.environ.get("TM_FIVE_CACHE")
VERSION = "five-4.0.0"
CAPITAL = {"india": 100000.0, "crypto": 1000.0}
TOP = 5
# Names of listed shares are published only as they stood at least this many days ago (SEBI circular of
# 8 May 2026, "Norms for sharing and usage of price data for educational purposes"; docs/4.0/SEBI.md).
# The current list is never written to the public file.
LAG_DAYS = {"india": int(os.environ.get("TM_FIVE_LAG_DAYS", "31")), "crypto": 0}
SEED = 19
RANDOM_RUNS = 500
BOOT = 4000
# first month of the TEST period; everything before it is the design period
SPLIT = {"india": "2020-01", "crypto": "2023-01"}
INDEX = {"india": "^NSEI", "crypto": "BTC-USD"}
# one-way cost as a fraction of the traded value (scripts/quant.py: delivery charges, 10 bps spread+slippage)
BUY = {"india": 0.001 + 0.00015 + (0.0000297 + 0.000001) * 1.18 + 0.0010, "crypto": 0.001 + 0.0010}
SELL = {"india": 0.001 + (0.0000297 + 0.000001) * 1.18 + 0.0010, "crypto": 0.001 + 0.0010}
SELL_FLAT = {"india": 13.0 * 1.18, "crypto": 0.0}      # depository charge per name sold
# the variants that compete on the design period: (momentum weights, trend veto, regime veto, sizing)
VARIANTS = {
    "momentum": {"votes": ("mom12", "mom6"), "trend": False, "regime": False, "size": "equal"},
    "momentum_trend": {"votes": ("mom12", "mom6"), "trend": True, "regime": False, "size": "equal"},
    "committee": {"votes": ("mom12", "mom6", "calm", "near_high"), "trend": True, "regime": False, "size": "equal"},
    "committee_regime": {"votes": ("mom12", "mom6", "calm", "near_high"), "trend": True, "regime": True, "size": "equal"},
    "committee_regime_risk": {"votes": ("mom12", "mom6", "calm", "near_high"), "trend": True, "regime": True, "size": "invvol"},
}


def yahoo(sym):
    if CACHE:
        fn = os.path.join(CACHE, sym.replace("^", "_").replace("&", "_") + ".json")
        if os.path.exists(fn):
            return json.load(open(fn))
    err = None
    for attempt in range(4):
        host = ("query1", "query2")[attempt % 2]
        url = "https://%s.finance.yahoo.com/v8/finance/chart/%s?range=15y&interval=1d" % (host, urllib.parse.quote(sym))
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            res = json.load(urllib.request.urlopen(req, timeout=40))["chart"]["result"][0]
            break
        except Exception as e:                       # noqa: BLE001 - retried, then reported
            err = e
            time.sleep(1.5 * (attempt + 1))
    else:
        raise RuntimeError("%s: %s" % (sym, err))
    off = res["meta"].get("gmtoffset", 0)
    q, adj = res["indicators"]["quote"][0], res["indicators"]["adjclose"][0]["adjclose"]
    rows = {}
    for i, ts in enumerate(res["timestamp"]):
        o, c, a = q["open"][i], q["close"][i], adj[i]
        if not o or not c or not a or min(o, c, a) <= 0:
            continue
        f = a / c
        rows[(dt.datetime(1970, 1, 1) + dt.timedelta(seconds=ts + off)).strftime("%Y-%m-%d")] = [o * f, a, c * (q["volume"][i] or 0)]
    out = [[d] + rows[d] for d in sorted(rows)]
    if CACHE:
        os.makedirs(CACHE, exist_ok=True)
        json.dump(out, open(fn, "w"))
    return out


def clean(rows, limit=0.6):
    """Cut history before any one-day move larger than `limit`, which is a bad print or an
    unadjusted corporate action more often than a real move."""
    start = 0
    for i in range(1, len(rows)):
        r = rows[i][2] / rows[i - 1][2] - 1
        if abs(r) > limit:
            start = i
    return rows[start:]


def features(rows, i):
    """Point-in-time features at the close of row i, or None with under a year of history."""
    if i < 252:
        return None
    c = [r[2] for r in rows[i - 252:i + 1]]
    rets = [math.log(b / a) for a, b in zip(c[-127:-1], c[-126:])]
    m = sum(rets) / len(rets)
    vol = math.sqrt(sum((x - m) ** 2 for x in rets) / (len(rets) - 1)) * math.sqrt(252)
    return {"mom12": c[-22] / c[0] - 1, "mom6": c[-22] / c[-127] - 1, "vol": vol, "calm": -vol,
            "near_high": c[-1] / max(c), "above200": c[-1] > sum(c[-200:]) / 200, "ret1m": c[-1] / c[-22] - 1}


def ranks(vals):
    """Average percentile rank (0..1) of each key's value."""
    ks = sorted(vals, key=lambda k: (vals[k], k))
    n = max(1, len(ks) - 1)
    return {k: i / n for i, k in enumerate(ks)}


def committee(feats, votes):
    rk = {v: ranks({s: f[v] for s, f in feats.items()}) for v in votes}
    return {s: {"score": sum(rk[v][s] for v in votes) / len(votes), "votes": {v: rk[v][s] for v in votes}} for s in feats}


def regime_ok(index_rows, pos, d):
    i = pos.get(d)
    if i is None or i < 200:
        return True
    c = [r[2] for r in index_rows[i - 199:i + 1]]
    return c[-1] > sum(c) / 200


def choose(feats, var, reg, rng=None):
    """{sym: weight}; weights sum to at most 1, the rest is cash."""
    if var["regime"] and not reg:
        return {}
    if rng is not None:
        pool = [s for s in sorted(feats) if not var["trend"] or feats[s]["above200"]]
        pick = rng.sample(pool, min(TOP, len(pool)))
    else:
        sc = committee(feats, var["votes"])
        order = sorted(sc, key=lambda s: (-sc[s]["score"], s))
        pick = [s for s in order if (not var["trend"] or feats[s]["above200"]) and feats[s]["mom12"] > 0][:TOP]
    if not pick:
        return {}
    if var["size"] == "invvol":
        inv = {s: 1 / max(0.05, feats[s]["vol"]) for s in pick}
        t = sum(inv.values())
        w = {s: min(0.35, inv[s] / t) for s in pick}
    else:
        w = {s: 1.0 / TOP for s in pick}
    return {s: w[s] * min(1.0, len(pick) / TOP) if var["size"] == "invvol" else w[s] for s in w}


class Market:
    def __init__(self, market, data, index):
        self.market, self.data, self.index = market, data, index
        self.pos = {s: {r[0]: i for i, r in enumerate(rows)} for s, rows in data.items()}
        self.ipos = {r[0]: i for i, r in enumerate(index)}
        dates = [r[0] for r in index]
        self.dates = dates
        self.decide = [dates[i] for i in range(len(dates) - 1) if dates[i][:7] != dates[i + 1][:7]]
        self.fcache = {}

    def feats(self, d):
        if d not in self.fcache:
            out = {}
            for s, rows in self.data.items():
                i = self.pos[s].get(d)
                f = features(rows, i) if i is not None else None
                if f:
                    out[s] = f
            self.fcache[d] = out
        return self.fcache[d]

    def next_open(self, s, d):
        i = self.pos[s].get(d)
        if i is None or i + 1 >= len(self.data[s]):
            return None
        return self.data[s][i + 1][1]

    def run(self, weights_fn, first, last=None, cost=True):
        """Monthly returns {month: r}: weights decided on the last close of a month, traded at the
        next open, held to the next decision's next open. Weights drift between rebalances."""
        eq, hold, months, curve, turnover = CAPITAL[self.market], {}, [], [], 0.0
        ds = [d for d in self.decide if d[:7] >= first and (last is None or d[:7] <= last)]
        prev_px, eq0, cash = {}, eq, 0.0
        for n, d in enumerate(ds):
            if n:                                                   # value the holdings at today's trade price
                val = 0.0
                for s, v in hold.items():
                    p = self.next_open(s, d) or prev_px[s]          # a missing bar: held at its last price
                    val += v * p / prev_px[s]
                    hold[s] = v * p / prev_px[s]
                new_eq = val + cash
                months.append((d[:7], new_eq / eq0 - 1))
                eq = new_eq
            curve.append((d, eq))
            if n == len(ds) - 1:
                break
            f = self.feats(d)
            f = {s: x for s, x in f.items() if self.next_open(s, d)}
            w = weights_fn(d, f)
            eq0 = eq
            c = 0.0
            for s in set(hold) | set(w):
                delta = w.get(s, 0) * eq - hold.get(s, 0)
                if delta > 0:
                    c += delta * BUY[self.market]
                elif delta < 0:
                    c += -delta * SELL[self.market] + SELL_FLAT[self.market]
                turnover += abs(delta) / eq
            if not cost:
                c = 0.0
            hold = {s: w[s] * (eq - c) for s in w}
            cash = eq - c - sum(hold.values())
            prev_px = {s: self.next_open(s, d) for s in w}
        return {"months": months, "curve": curve, "turnover": turnover / max(1, len(months)) * 12}

    def variant(self, name, first, last=None, cost=True):
        var = VARIANTS[name]
        return self.run(lambda d, f: choose(f, var, regime_ok(self.index, self.ipos, d)), first, last, cost)

    def equal_weight(self, first, last=None):
        return self.run(lambda d, f: {s: 1 / len(f) for s in f} if f else {}, first, last)

    def rand(self, name, first, seed, last=None):
        rng, var = random.Random(seed), VARIANTS[name]
        return self.run(lambda d, f: choose(f, var, regime_ok(self.index, self.ipos, d), rng), first, last)

    def index_hold(self, first, last=None):
        ds = [d for d in self.decide if d[:7] >= first and (last is None or d[:7] <= last)]
        px = [self.index[self.ipos[d] + 1][1] for d in ds]
        cap = CAPITAL[self.market]
        return {"months": [(ds[i][:7], px[i] / px[i - 1] - 1) for i in range(1, len(ds))],
                "curve": [(d, cap * p / px[0]) for d, p in zip(ds, px)], "turnover": 0.0}


def stats(run):
    r = [x for _, x in run["months"]]
    if len(r) < 6:
        return {"n": len(r)}
    eq = peak = 1.0
    dd = 0.0
    for x in r:
        eq *= 1 + x
        peak = max(peak, eq)
        dd = max(dd, 1 - eq / peak)
    m = sum(r) / len(r)
    sd = math.sqrt(sum((x - m) ** 2 for x in r) / (len(r) - 1))
    return {"n": len(r), "total": eq - 1, "cagr": eq ** (12 / len(r)) - 1, "vol": sd * math.sqrt(12),
            "sharpe0": m / sd * math.sqrt(12) if sd else 0.0, "max_dd": dd, "worst": min(r), "best": max(r),
            "win_months": sum(1 for x in r if x > 0) / len(r), "turnover": run["turnover"]}


def boot_diff(a, b, seed=SEED, n=BOOT, block=4.0):
    """Stationary bootstrap of the mean monthly difference a - b; (mean, lo5, hi95, p one-sided)."""
    bm = dict(b)
    x = [r - bm[m] for m, r in a if m in bm]
    rng, N = random.Random(seed), len(x)
    means = []
    for _ in range(n):
        i, tot = rng.randrange(N), 0.0
        for _ in range(N):
            tot += x[i]
            i = rng.randrange(N) if rng.random() < 1 / block else (i + 1) % N
        means.append(tot / N)
    means.sort()
    return {"mean": sum(x) / N, "lo": means[int(0.05 * n)], "hi": means[int(0.95 * n) - 1],
            "p": (1 + sum(1 for m in means if m <= 0)) / (n + 1), "n": N}


def research(market, M, names, sectors):
    split = SPLIT[market]
    first = next(d[:7] for d in M.decide if len(M.feats(d)) >= 8 and M.ipos[d] >= 200)
    before = max(d[:7] for d in M.decide if d[:7] < split)
    design = {}
    for v in VARIANTS:
        design[v] = stats(M.variant(v, first, before))
    best = max(design, key=lambda v: (design[v]["sharpe0"], v))
    runs = {"bot": M.variant(best, before), "equal": M.equal_weight(before), "index": M.index_hold(before)}
    test = {k: stats(r) for k, r in runs.items()}
    rnd = sorted(stats(M.rand(best, before, SEED + i))["cagr"] for i in range(RANDOM_RUNS))
    beat = sum(1 for x in rnd if x < test["bot"]["cagr"]) / len(rnd)
    d_eq = boot_diff(runs["bot"]["months"], runs["equal"]["months"])
    d_ix = boot_diff(runs["bot"]["months"], runs["index"]["months"])
    edge = d_eq["lo"] > 0 and beat >= 0.95
    asof, picks, reg, rows = today(M, best, names, sectors)
    return {"market": market, "variant": best, "rules": VARIANTS[best], "design": {"from": first, "to": before, "stats": design},
            "test": {"from": split, "to": runs["bot"]["months"][-1][0], "stats": test, "vs_equal": d_eq, "vs_index": d_ix,
                     "random": {"runs": len(rnd), "median": rnd[len(rnd) // 2], "p95": rnd[int(0.95 * len(rnd)) - 1], "beats": beat}},
            "curves": {k: [[d, round(v, 2)] for d, v in r["curve"]] for k, r in runs.items()},
            "edge": edge, "universe": len(M.data), "asof": asof, "lag_days": LAG_DAYS[market], "map": rows, "regime_up": reg, "five": picks}


def lagged(dates, market, now=None):
    """The newest of `dates` that is at least LAG_DAYS old."""
    lim = ((now or dt.datetime.now(dt.timezone.utc)) - dt.timedelta(days=LAG_DAYS[market])).strftime("%Y-%m-%d")
    old = [d for d in dates if d <= lim]
    return old[-1]


def today(M, name, names, sectors):
    """The committee's list at the newest month-end decision that may be published, each member's
    vote, and the whole universe on the same day for the stock map."""
    var, d = VARIANTS[name], lagged(M.decide, M.market)
    f = M.feats(d)
    sc = committee(f, var["votes"])
    reg = regime_ok(M.index, M.ipos, d)
    w = choose(f, var, reg)
    order = sorted((s for s in sc if (not var["trend"] or f[s]["above200"]) and f[s]["mom12"] > 0), key=lambda s: (-sc[s]["score"], s))[:TOP]
    five = [{"sym": s, "name": names[s], "sector": sectors[s], "score": round(sc[s]["score"], 3), "votes": {k: round(v, 3) for k, v in sc[s]["votes"].items()},
             "mom12": round(f[s]["mom12"], 4), "mom6": round(f[s]["mom6"], 4), "vol": round(f[s]["vol"], 4),
             "near_high": round(f[s]["near_high"], 4), "above200": f[s]["above200"], "weight": round(w.get(s, 0), 4)} for s in order]
    rows = []
    for s, data in M.data.items():
        i = M.pos[s].get(d)
        if i is None or i < 126:
            continue
        c = lambda k: data[i][2] / data[i - k][2] - 1
        tv = sorted(r[3] for r in data[i - 59:i + 1])[30]
        rows.append({"sym": s, "name": names[s], "sector": sectors[s], "r1": round(c(21), 4), "r6": round(c(126), 4),
                     "r12": round(c(252), 4) if i >= 252 else None, "tv": round(tv), "score": round(sc[s]["score"], 3) if s in sc else None})
    rows.sort(key=lambda r: (-(r["score"] if r["score"] is not None else -1), r["sym"]))
    return d, five, reg, rows


def write(doc):
    for fn in (OUT, KEPT):
        if fn == KEPT and not os.path.isdir(os.path.dirname(KEPT)):
            continue
        os.makedirs(os.path.dirname(fn), exist_ok=True)
        with open(fn + ".tmp", "w") as fh:
            json.dump(doc, fh, separators=(",", ":"))
        os.replace(fn + ".tmp", fn)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--if-older", type=int, default=0)
    a = ap.parse_args()
    if a.if_older:
        for fn in (OUT, KEPT):
            try:
                doc = json.load(open(fn))
                fresh = doc["version"] == VERSION and time.time() - doc["built_at"] < a.if_older
            except (OSError, ValueError, KeyError):
                continue
            if fresh:
                write(doc)
                print("five.json is %.1f hours old: kept" % ((time.time() - doc["built_at"]) / 3600))
                return
    uni = json.load(open(os.path.join(ROOT, "scripts", "universe.json")))
    doc = {"version": VERSION, "built_at": int(time.time()), "markets": {}}
    for market in ("india", "crypto"):
        items = uni["stocks"] if market == "india" else uni["crypto"]
        data, names, sectors, failed = {}, {}, {}, []
        ysym = lambda it: it.get("yahoo") or (it["sym"] + (".NS" if market == "india" else "-USD"))
        with concurrent.futures.ThreadPoolExecutor(8) as ex:
            jobs = [(it, ex.submit(yahoo, ysym(it))) for it in items]
        for it, job in jobs:
            try:
                data[it["sym"]] = clean(job.result(), 0.6 if market == "india" else 3.0)
            except Exception as e:                   # noqa: BLE001 - counted below
                failed.append(it["sym"])
                print("skip", it["sym"], e, file=sys.stderr)
                continue
            names[it["sym"]], sectors[it["sym"]] = it["name"], it.get("sector", "Crypto")
        if len(data) < 0.8 * len(items):
            raise SystemExit("too many symbols failed: %s" % failed)
        res = research(market, Market(market, data, yahoo(INDEX[market])), names, sectors)
        res["failed"] = failed
        doc["markets"][market] = res
    write(doc)
    for m, r in doc["markets"].items():
        t = r["test"]
        print(m, r["variant"], "edge" if r["edge"] else "no proven edge")
        for v, s in r["design"]["stats"].items():
            print("  design %-22s cagr %6.1f%% sharpe %.2f dd %.0f%%" % (v, 100 * s["cagr"], s["sharpe0"], 100 * s["max_dd"]))
        for k, s in t["stats"].items():
            print("  test   %-22s cagr %6.1f%% sharpe %.2f dd %.0f%% n %d" % (k, 100 * s["cagr"], s["sharpe0"], 100 * s["max_dd"], s["n"]))
        print("  vs equal", t["vs_equal"], "\n  vs index", t["vs_index"], "\n  random", t["random"])
        print("  five", r["asof"], r["regime_up"], [p["sym"] for p in r["five"]])


if __name__ == "__main__":
    main()
