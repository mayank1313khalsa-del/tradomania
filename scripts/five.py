#!/usr/bin/env python3
"""Tradomania Five: a slow, rules-only bot that re-picks its own rules every year, and its honest test.

  python3 scripts/five.py              # fetch long daily history, test, write site/data/five.json
  python3 scripts/five.py --if-older 72000

What it does. FAMILY is a fixed list of 192 simple monthly rules (scripts/panel.py explains one). Every
December the bot scores each rule on all the history up to that day, after charges, keeps the best tenth,
and for the next year holds the average of what those rules would hold. The five names with the largest
share are the "top five". Nothing is copied from another project; docs/product/BOTS.md says where ideas came from.

How it is tested:
  - walk-forward: each year is traded only with rules chosen on the years before it;
  - decisions use closes up to the last session of the month; fills are at the next session's open;
  - every fill pays NSE delivery charges (or the crypto fee) plus spread and slippage;
  - it is compared with buy-and-hold of the index, with an equal-weight basket of the same universe,
    and with random portfolios under the same rules. The last two share this universe's survivorship
    bias (today's large names, looked at backwards), so beating the index alone proves nothing;
  - a stationary bootstrap of the monthly difference against the equal-weight basket gives an interval.
    "edge" is only true when that interval is above zero and 95% of random portfolios are beaten.

Indian prices from the last LAG_DAYS days are dropped before anything is computed, so no published
file can hold them (docs/product/SEBI.md).
"""
import argparse
import concurrent.futures
import datetime as dt
import itertools
import json
import math
import os
import random
import sys
import time
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import panel as P  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "site", "data")
HIST = "history-%s.json"                                # the monthly panel, for the 3D market and the Bot Studio
STATE = os.path.join(ROOT, "state")                     # kept between scheduled runs on the state branch
CACHE = os.environ.get("TM_FIVE_CACHE")
VERSION = "five-5.0.0"
CAPITAL = {"india": 100000.0, "crypto": 1000.0}
TOP = 5
# Prices of listed shares are used only when at least this many days old (SEBI circular of 8 May 2026,
# "Norms for sharing and usage of price data for educational purposes"; docs/product/SEBI.md).
LAG_DAYS = {"india": int(os.environ.get("TM_FIVE_LAG_DAYS", "31")), "crypto": 0}
SEED = 19
RANDOM_RUNS = 300
BOOT = 4000
MIN_MONTHS = 36                                         # history a rule needs before it can be chosen
INDEX = {"india": "^NSEI", "crypto": "BTC-USD"}
# one-way cost as a fraction of the traded value (scripts/quant.py: delivery charges, 10 bps spread+slippage)
BUY = {"india": 0.001 + 0.00015 + (0.0000297 + 0.000001) * 1.18 + 0.0010, "crypto": 0.001 + 0.0010}
SELL = {"india": 0.001 + (0.0000297 + 0.000001) * 1.18 + 0.0010, "crypto": 0.001 + 0.0010}
SELL_FLAT = {"india": 13.0 * 1.18, "crypto": 0.0}      # depository charge per name sold
_VOTES = (["m12"], ["m6"], ["m12", "m6"], ["m12", "m6", "m3"], ["m12", "m6", "calm"], ["m12", "m6", "high"])
FAMILY = [{"votes": v, "n": n, "trend": t, "up": 1, "regime": g, "size": z, "keep": k, "cap": 0, "every": 1}
          for v, n, t, g, z, k in itertools.product(_VOTES, (5, 10), (0, 1), (0, 1), ("equal", "calm"), (0, 1))]
KEEP_RULES = len(FAMILY) // 10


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
        v = q["volume"][i] or 0            # shares for a stock, but already US dollars for a coin
        rows[(dt.datetime(1970, 1, 1) + dt.timedelta(seconds=ts + off)).strftime("%Y-%m-%d")] = [o * f, a, v if sym.endswith("-USD") else c * v]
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


def month_ends(dates):
    """The last session of every month that is followed by another session."""
    return [dates[i] for i in range(len(dates) - 1) if dates[i][:7] != dates[i + 1][:7]]


def lag_limit(market, now=None):
    return ((now or dt.datetime.now(dt.timezone.utc)) - dt.timedelta(days=LAG_DAYS[market])).strftime("%Y-%m-%d")


def cut(rows, limit):
    return [r for r in rows if r[0] <= limit]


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


def sharpe(x):
    m = sum(x) / len(x)
    sd = math.sqrt(sum((a - m) ** 2 for a in x) / (len(x) - 1))
    return m / sd if sd else -9.0


def choose_rules(returns, k):
    """Indexes of the best tenth of FAMILY on each rule's first k months."""
    return sorted(range(len(returns)), key=lambda i: (-sharpe(returns[i][:k]), i))[:KEEP_RULES]


def blend(pn, t, rules, held=(), order=None):
    w = {}
    for r in rules:
        for i, x in P.pick(pn, t, r, held, order).items():
            w[i] = w.get(i, 0.0) + x / len(rules)
    return w


def walk_forward(pn, fee, cap):
    """The adaptive bot. Returns (start, {t: rules}, run). The rules in force at t were chosen on
    monthly returns that had ended before the December decision they date from."""
    T = len(pn["dates"]) - 1
    first = next(t for t in range(T) if len(P.eligible(pn, t)) >= 8)
    returns = [[x for _, x in P.run_rule(pn, fee, r, first, T, cap)["months"]] for r in FAMILY]
    start = next(t for t in range(first + MIN_MONTHS, T) if pn["dates"][t][5:7] == "12")
    rules, cur = {}, None
    for t in range(start, T + 1):
        if t == start or pn["dates"][t][5:7] == "12":
            cur = [FAMILY[i] for i in choose_rules(returns, t - first - 1)]
        rules[t] = cur
    return start, rules, P.simulate(pn, fee, lambda t, held: blend(pn, t, rules[t], held), start, T, cap)


def share(rules, f):
    return round(sum(1 for r in rules if f(r)) / len(rules), 3)


def research(market, pn):
    fee = {"buy": BUY[market], "sell": SELL[market], "flat": SELL_FLAT[market]}
    cap, T = CAPITAL[market], len(pn["dates"]) - 1
    start, rules, bot = walk_forward(pn, fee, cap)
    runs = {"bot": bot, "equal": P.equal_weight(pn, fee, start, T, cap), "index": P.index_hold(pn, start, T, cap)}
    test = {k: P.stats(r) for k, r in runs.items()}
    rnd = []
    for n in range(RANDOM_RUNS):                         # same filters and sizes, names in random order
        rng, ids = random.Random(SEED + n), list(range(len(pn["syms"])))
        one = {}

        def w(t, held, rng=rng, ids=ids, one=one):
            y = id(rules[t])
            one.setdefault(y, rng.choice(rules[t]))
            rng.shuffle(ids)
            return P.pick(pn, t, one[y], held, list(ids))
        rnd.append(P.stats(P.simulate(pn, fee, w, start, T, cap))["cagr"])
    rnd.sort()
    beat = sum(1 for x in rnd if x < test["bot"]["cagr"]) / len(rnd)
    d_eq, d_ix = boot_diff(bot["months"], runs["equal"]["months"]), boot_diff(bot["months"], runs["index"]["months"])
    now, held = rules[T], tuple(i for i in blend(pn, T - 1, rules[T - 1]))
    w = blend(pn, T, now, held)
    sc = {}
    ids = P.eligible(pn, T)
    for r in now:
        for i, x in P.scores(pn, T, ids, r["votes"]).items():
            sc[i] = sc.get(i, 0.0) + x / len(now)
    top = sorted(w, key=lambda i: (-w[i], -sc[i], i))[:TOP]
    rk = {v: P.scores(pn, T, ids, [v]) for v in ("m12", "m6", "calm")}
    five = [{"sym": pn["syms"][i]["sym"], "name": pn["syms"][i]["name"], "sector": pn["syms"][i]["sector"], "score": round(sc[i], 3), "weight": round(w[i], 4),
             "votes": {v: round(rk[v][i], 3) for v in rk}, "m12": round(P.change(pn["syms"][i], T, "m12"), 4), "m6": round(P.change(pn["syms"][i], T, "m6"), 4),
             "vol": pn["syms"][i]["vol"][T]} for i in top]
    rows = []
    for i, r in enumerate(pn["syms"]):
        c = r["c"]
        if not c[T] or not c[T - 6]:
            continue
        rows.append({"sym": r["sym"], "name": r["name"], "sector": r["sector"], "r1": round(c[T] / c[T - 1] - 1, 4) if c[T - 1] else None, "r6": round(c[T] / c[T - 6] - 1, 4),
                     "r12": round(c[T] / c[T - 12] - 1, 4) if c[T - 12] else None, "tv": r["tv"][T], "score": round(sc[i], 3) if i in sc else None})
    rows.sort(key=lambda r: (-(r["score"] if r["score"] is not None else -1), r["sym"]))
    doc = {"market": market, "bot": "adaptive", "family": len(FAMILY), "kept": KEEP_RULES,
           "rules_now": {"six": share(now, lambda r: "m6" in r["votes"]), "twelve": share(now, lambda r: "m12" in r["votes"]), "calm_vote": share(now, lambda r: "calm" in r["votes"]),
                         "ten": share(now, lambda r: r["n"] == 10), "trend": share(now, lambda r: r["trend"]), "regime": share(now, lambda r: r["regime"]),
                         "calm_size": share(now, lambda r: r["size"] == "calm"), "keep": share(now, lambda r: r["keep"])},
           "test": {"from": pn["dates"][start], "to": pn["dates"][T], "stats": test, "vs_equal": d_eq, "vs_index": d_ix,
                    "random": {"runs": len(rnd), "median": rnd[len(rnd) // 2], "p95": rnd[int(0.95 * len(rnd)) - 1], "beats": beat}},
           "curves": {k: [[d, round(v, 2)] for d, v in r["curve"]] for k, r in runs.items()},
           "edge": d_eq["lo"] > 0 and beat >= 0.95, "universe": len(pn["syms"]), "asof": pn["dates"][T], "lag_days": LAG_DAYS[market],
           "invested": round(sum(w.values()), 3), "regime_up": bool(pn["index"]["up"][T]), "map": rows, "five": five}
    # what the 3D market lights up: the largest holdings after each decision of the test, then today's five
    hist = {"version": VERSION, "market": market, "lag_days": LAG_DAYS[market], "capital": cap, "fee": fee, "bot": {"start": start, "top": [h[:TOP] for h in bot["held"]] + [top]}}
    hist.update(pn)
    return doc, hist


def load(name):
    for d in (OUT, STATE):
        try:
            yield json.load(open(os.path.join(d, name)))
        except (OSError, ValueError):
            continue


def write(name, doc):
    for d in (OUT, STATE):
        if d == STATE and not os.path.isdir(d):
            continue
        os.makedirs(d, exist_ok=True)
        fn = os.path.join(d, name)
        with open(fn + ".tmp", "w") as fh:
            json.dump(doc, fh, separators=(",", ":"))
        os.replace(fn + ".tmp", fn)


def fresh(age):
    """Copies the kept files into place and says True when all of them are this version and young enough."""
    names = ["five.json"] + [HIST % m for m in CAPITAL]
    docs = {n: next((x for x in load(n) if x.get("version") == VERSION and time.time() - x.get("built_at", 0) < age), None) for n in names}
    if not all(docs.values()):
        return False
    for n, x in docs.items():
        write(n, x)
    print("five.json is %.1f hours old: kept" % ((time.time() - docs["five.json"]["built_at"]) / 3600))
    return True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--if-older", type=int, default=0)
    a = ap.parse_args()
    if a.if_older and fresh(a.if_older):
        return
    uni = json.load(open(os.path.join(ROOT, "scripts", "universe.json")))
    built = int(time.time())
    doc, hists = {"version": VERSION, "built_at": built, "markets": {}}, {}
    for market in CAPITAL:
        items = uni["stocks"] if market == "india" else uni["crypto"]
        data, meta, failed, limit = {}, {}, [], lag_limit(market)

        def ysym(it):
            return it.get("yahoo") or (it["sym"] + (".NS" if market == "india" else "-USD"))
        with concurrent.futures.ThreadPoolExecutor(8) as ex:
            jobs = [(it, ex.submit(yahoo, ysym(it))) for it in items]
        for it, job in jobs:
            try:
                data[it["sym"]] = cut(clean(job.result(), 0.6 if market == "india" else 3.0), limit)
            except Exception as e:                   # noqa: BLE001 - counted below
                failed.append(it["sym"])
                print("skip", it["sym"], e, file=sys.stderr)
                continue
            meta[it["sym"]] = (it["name"], it.get("sector", "Crypto"))
        if len(data) < 0.8 * len(items):
            raise SystemExit("too many symbols failed: %s" % failed)
        index = cut(yahoo(INDEX[market]), limit)
        decide = [d for d in month_ends([r[0] for r in index]) if d >= index[200][0]]
        res, hist = research(market, P.build(data, index, decide, meta, features))
        res["failed"], hist["built_at"] = failed, built
        doc["markets"][market], hists[market] = res, hist
    for m, h in hists.items():
        write(HIST % m, h)
    write("five.json", doc)
    for m, r in doc["markets"].items():
        t = r["test"]
        print(m, "edge" if r["edge"] else "no proven edge", t["from"], t["to"], r["rules_now"])
        for k, x in t["stats"].items():
            print("  %-6s cagr %6.1f%% sharpe %.2f dd %.0f%% n %d turnover %.1f" % (k, 100 * x["cagr"], x["sharpe0"], 100 * x["max_dd"], x["n"], x["turnover"]))
        print("  vs equal", t["vs_equal"], "\n  vs index", t["vs_index"], "\n  random", t["random"])
        print("  five", r["asof"], r["invested"], [p["sym"] for p in r["five"]])


if __name__ == "__main__":
    main()
