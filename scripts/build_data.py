#!/usr/bin/env python3
"""Build the data files for the live market page (site/data/).

Run by the GitHub Action every few minutes. Plain Python 3.8+, no pip install.

  python3 scripts/build_data.py            # writes site/data/market.json and site/data/bars/*.json

It reads free, unofficial Yahoo Finance charts (delayed, can lag), and runs the
repo's own trader-scanner (orb and daily) on the same list, so the page shows
exactly what /trader-scanner would hand back.
"""
import concurrent.futures as cf
import datetime as dt
import json
import os
import subprocess
import sys
import time
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "site", "data")
UA = {"User-Agent": "Mozilla/5.0 (tradomania market page)"}
IST = dt.timezone(dt.timedelta(hours=5, minutes=30))
HOSTS = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"]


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
            except Exception as e:  # try the other host, then give up on this symbol
                last = e
                time.sleep(0.5 + attempt)
    print("skip %s: %s" % (sym, last), file=sys.stderr)
    return None


def r2(x, nd):
    return None if x is None else round(x, nd)


def bars_by_day(res, tz, nd):
    """Group 5-minute bars into days: [{d, m (minute of day of first bar), b: [[o,h,l,c,v]...]}]."""
    ts = res.get("timestamp") or []
    q = res["indicators"]["quote"][0]
    days = {}
    for i, t in enumerate(ts):
        o, h, l, c = q["open"][i], q["high"][i], q["low"][i], q["close"][i]
        if None in (o, h, l, c):
            continue
        when = dt.datetime.fromtimestamp(t, tz)
        key = when.strftime("%Y-%m-%d")
        mod = when.hour * 60 + when.minute
        d = days.setdefault(key, {"d": key, "t": [], "b": []})
        d["t"].append(mod)
        d["b"].append([r2(o, nd), r2(h, nd), r2(l, nd), r2(c, nd), int(q["volume"][i] or 0)])
    return [days[k] for k in sorted(days)]


def quote(res, nd):
    m = res["meta"]
    price = m.get("regularMarketPrice")
    pct = m.get("regularMarketChangePercent")
    prev = m.get("chartPreviousClose") or m.get("previousClose")
    if pct is not None and price:
        prev = price / (1 + pct / 100.0)
    chg = (price - prev) / prev * 100 if (price and prev) else None
    return {
        "price": r2(price, nd), "prev": r2(prev, nd), "chg": r2(chg, 3),
        "high": r2(m.get("regularMarketDayHigh"), nd), "low": r2(m.get("regularMarketDayLow"), nd),
        "vol": m.get("regularMarketVolume") or 0, "time": m.get("regularMarketTime"),
    }


def decimals(p):
    if not p:
        return 2
    return 2 if p >= 1 else 4 if p >= 0.01 else 8


def spark(day, n=40):
    closes = [b[3] for b in day["b"]] if day else []
    step = max(1, len(closes) // n)
    return closes[::step] + ([closes[-1]] if closes and (len(closes) - 1) % step else [])


def one(kind, item):
    if kind == "indices":
        sym, tz, rng = item["sym"], IST, "1d"
    elif kind == "stocks":
        sym, tz, rng = item["sym"] + ".NS", IST, "60d"
    else:
        sym, tz, rng = item["sym"] + "-USD", dt.timezone.utc, "30d"
    res = chart(sym, rng, "5m")
    if not res:
        return kind, item, None, None
    q = quote(res, 8)
    nd = decimals(q["price"])
    for k in ("price", "prev", "high", "low"):
        q[k] = r2(q[k], nd)
    days = bars_by_day(res, tz, nd)
    today = days[-1] if days else None
    for d in days[:-1]:  # volume only matters for today; keeps the files small
        d["b"] = [b[:4] for b in d["b"]]
    row = dict(item, **q, spark=spark(today), day=today["d"] if today else None)
    return kind, item, row, (days if kind != "indices" else None)


def run_skill(market, mode, symbols):
    """Run the repo's own trader-scanner and return its JSON (or None)."""
    env = dict(os.environ, TRADER_MARKET=market)
    cmd = [sys.executable, os.path.join(ROOT, "trader-scanner", "scan.py"), mode,
           "--symbols", ",".join(symbols), "--json", "--no-write", "--quiet"]
    try:
        p = subprocess.run(cmd, env=env, cwd=ROOT, capture_output=True, text=True, timeout=600)
        doc = json.loads(p.stdout) if p.stdout.strip().startswith("{") else None
        if doc is None:
            print("scanner %s %s: %s" % (market, mode, (p.stdout + p.stderr).strip()[-300:]), file=sys.stderr)
        return doc
    except Exception as e:
        print("scanner %s %s failed: %s" % (market, mode, e), file=sys.stderr)
        return None


def slim(doc):
    if not doc:
        return None
    return {k: doc.get(k) for k in ("mode", "as_of", "scanned", "hits", "note", "or_minutes")}


def main():
    uni = json.load(open(os.path.join(ROOT, "scripts", "universe.json")))
    cfg = {m: json.load(open(os.path.join(ROOT, "trader-budget", "config.%s.example.json" % m)))
           for m in ("india", "crypto")}
    os.makedirs(os.path.join(OUT, "bars"), exist_ok=True)
    out = {"indices": [], "stocks": [], "crypto": []}
    jobs = [(k, it) for k in ("indices", "stocks", "crypto") for it in uni[k]]
    with cf.ThreadPoolExecutor(8) as ex:
        for kind, item, row, days in ex.map(lambda j: one(*j), jobs):
            if not row:
                continue
            out[kind].append(row)
            if days:
                fn = item["sym"].replace("&", "_") + ".json"
                with open(os.path.join(OUT, "bars", fn), "w") as fh:
                    json.dump({"sym": item["sym"], "tz": "IST" if kind == "stocks" else "UTC", "days": days},
                              fh, separators=(",", ":"))
    for k in out:  # keep the universe order
        order = [i["sym"] for i in uni[k]]
        out[k].sort(key=lambda r: order.index(r["sym"]))

    stocks = [s["sym"] for s in uni["stocks"]]
    coins = [c["sym"] for c in uni["crypto"]]
    out["scanner"] = {
        "india_orb": slim(run_skill("india", "orb", stocks)),
        "india_daily": slim(run_skill("india", "daily", stocks)),
        "crypto_orb": slim(run_skill("crypto", "orb", coins)),
    }
    out["rules"] = cfg
    now = dt.datetime.now(IST)
    out["built_at"] = int(time.time())
    out["built_ist"] = now.strftime("%-d %b %Y, %-I:%M %p IST")
    with open(os.path.join(OUT, "market.json"), "w") as fh:
        json.dump(out, fh, separators=(",", ":"))
    print("indices %d, stocks %d, crypto %d, orb hits %s" % (
        len(out["indices"]), len(out["stocks"]), len(out["crypto"]),
        len((out["scanner"]["india_orb"] or {}).get("hits") or [])))
    return 0 if out["stocks"] else 1


if __name__ == "__main__":
    sys.exit(main())
