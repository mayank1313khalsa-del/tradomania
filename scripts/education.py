#!/usr/bin/env python3
"""The education cut: takes everything recent about Indian shares out of the files the site publishes.

SEBI's circular of 8 May 2026 asks people who only educate to use price data at least 30 days old, and
paper trading on listed shares is not something an unregistered site may offer (docs/product/SEBI.md). So after
the engine and before the Strategy Lab, which then sees only the older prices too, this step

  bars/, daily/     drops every NSE session newer than the cut-off
  market.json       rebuilds each NSE row, and its trend card, from its last allowed session, and drops the NSE scans
  ledger.json       leaves NSE forecasts out of the recent list; the counts and the hash chain stay
  engine.json       removes NSE candidates, leaders, scorecards, alerts, news tags, volume spikes, the NSE regime
                    and the NSE paper book, and records {"education": {"lag_days", "cutoff"}}, which is what
                    the pages read to switch NSE practice trading off
Crypto is untouched. Running it twice changes nothing more. The engine's own state/ folder is not changed.

  python3 scripts/education.py [DATA_DIR] [--days 31]
"""
import datetime as dt
import json
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LAG_DAYS = 31      # "at least 30 days", counted so that the thirtieth day has fully passed
IST = dt.timezone(dt.timedelta(hours=5, minutes=30))


def cutoff(now=None, days=LAG_DAYS):
    now = now or dt.datetime.now(IST)
    return (now.astimezone(IST).date() - dt.timedelta(days=max(LAG_DAYS, days))).isoformat()


def load(path):
    with open(path) as fh:
        return json.load(fh)


def save(path, doc):
    tmp = path + ".tmp"
    with open(tmp, "w") as fh:
        json.dump(doc, fh, separators=(",", ":"))
    os.replace(tmp, path)


def at(day, minute):
    y, m, d = map(int, day.split("-"))
    return int(dt.datetime(y, m, d, minute // 60, minute % 60, tzinfo=IST).timestamp())


def cut_bars(doc, cut):
    doc["days"] = [d for d in doc.get("days", []) if d["d"] <= cut]
    doc["partial"] = None
    return doc


def row_from_bars(row, doc):
    """A market.json row as it stood at the end of the last allowed session."""
    days = [d for d in doc["days"] if d["b"]]
    if len(days) < 2:
        return None
    d, prev = days[-1], days[-2]["b"][-1][3]
    closes = [b[3] for b in d["b"]]
    out = {k: row[k] for k in ("sym", "name", "sector", "qc", "cur") if k in row}
    out.update(price=closes[-1], prev=prev, chg=round((closes[-1] / prev - 1) * 100, 3), high=max(b[1] for b in d["b"]), low=min(b[2] for b in d["b"]),
               vol=sum(d.get("v") or [0]), time=at(d["d"], d["t"][-1] + 5), day=d["d"], spark=closes)
    return out


def row_from_daily(row, rows):
    if len(rows) < 2:
        return None
    d, prev = rows[-1], rows[-2][4]
    out = {k: row[k] for k in ("sym", "name", "sector", "qc", "cur") if k in row}
    out.update(price=d[4], prev=prev, chg=round((d[4] / prev - 1) * 100, 3), high=d[2], low=d[3], vol=d[5] or 0, time=at(d[0], 930), day=d[0], spark=[r[4] for r in rows[-60:]])
    return out


def card(rows):
    """The engine's trend scorecard (engine.analyst) on the days that are left, without needing numpy."""
    if len(rows) < 30:
        return None
    h, lo, c = ([x[k] for x in rows] for k in (2, 3, 4))
    price, n = c[-1], len(c)

    def rnd(x, d=2):
        return None if x is None else round(x, d)

    def sma(k):
        return sum(c[-k:]) / k if n >= k else None

    def ret(k):
        return (price / c[-k - 1] - 1) * 100 if n > k else None
    s20, s50, s200 = sma(20), sma(50), sma(200)
    d = [b - a for a, b in zip(c[-15:-1], c[-14:])]
    up, dn = sum(x for x in d if x > 0), -sum(x for x in d if x < 0)
    tr = [max(h[i] - lo[i], abs(h[i] - c[i - 1]), abs(lo[i] - c[i - 1])) for i in range(1, n)][-14:]
    logs = [math.log(b / a) for a, b in zip(c[-21:-1], c[-20:])]
    m = sum(logs) / len(logs)
    hi52, lo52 = max(h[-250:]), min(lo[-250:])
    return {"sma20": rnd(s20), "sma50": rnd(s50), "sma200": rnd(s200), "rsi": rnd(100.0 if dn == 0 else 100 - 100 / (1 + up / dn), 1),
            "atr_pct": rnd(sum(tr) / len(tr) / price * 100), "ret_1w": rnd(ret(5)), "ret_1m": rnd(ret(21)), "ret_3m": rnd(ret(63)), "ret_1y": rnd(ret(n - 2)),
            "hi52": rnd(hi52), "lo52": rnd(lo52), "from_hi52": rnd((price / hi52 - 1) * 100),
            "trend": int(price > (s20 or 0)) + int((s20 or 0) > (s50 or 0)) + int(bool(s200) and (s50 or 0) > s200),
            "vol_annual": rnd(math.sqrt(sum((x - m) ** 2 for x in logs) / len(logs)) * math.sqrt(252) * 100, 1)}


def run(data, now=None, days=LAG_DAYS):
    cut = cutoff(now, days)
    market, engine = load(os.path.join(data, "market.json")), load(os.path.join(data, "engine.json"))
    nse = {r["sym"] for r in (market.get("stocks") or []) + (market.get("indices") or [])}
    nse |= {r["sym"] for r in (engine.get("leader") or []) + (engine.get("analyst") or []) if r.get("kind") == "stock"}
    bars, daily = {}, {}
    folder = os.path.join(data, "bars")
    for fn in sorted(os.listdir(folder)) if os.path.isdir(folder) else []:
        if not fn.endswith(".json"):
            continue
        doc = load(os.path.join(folder, fn))
        if doc.get("tz") == "UTC":
            continue
        nse.add(doc["sym"])
        bars[doc["sym"]] = cut_bars(doc, cut)
        save(os.path.join(folder, fn), doc)
    crypto = {r["sym"] for r in market.get("crypto") or []}
    folder = os.path.join(data, "daily")
    for fn in sorted(os.listdir(folder)) if os.path.isdir(folder) else []:
        if not fn.endswith(".json"):
            continue
        doc = load(os.path.join(folder, fn))
        if doc["sym"] in crypto:
            continue
        doc["rows"] = [r for r in doc["rows"] if r[0] <= cut]
        daily[doc["sym"]] = doc["rows"]
        save(os.path.join(folder, fn), doc)

    market["stocks"] = [x for x in (row_from_bars(r, bars[r["sym"]]) for r in market.get("stocks") or [] if r["sym"] in bars) if x]
    for x in market["stocks"]:
        x["card"] = card(daily.get(x["sym"]) or [])
    market["indices"] = [x for x in (row_from_daily(r, daily[r["sym"]]) for r in market.get("indices") or [] if r["sym"] in daily) if x]
    for k in ("india_orb", "india_daily"):
        (market.get("scanner") or {})[k] = None

    def ours(x):
        return x.get("kind") != "stock" and x.get("sym") not in nse
    engine.setdefault("picks", {})["stock"] = []
    for k in ("leader", "analyst", "alerts"):
        engine[k] = [x for x in engine.get(k) or [] if ours(x)]
    books = engine.get("books") or {}
    if "india" in books:
        books["india"] = None
    desks = engine.get("desks") or {}
    for k, part in (("news", "items"), ("bigmoney", "top")):
        if desks.get(k):
            desks[k][part] = [x for x in desks[k].get(part) or [] if ours(x)]
    if desks.get("regimes"):
        (desks["regimes"].get("market") or {}).pop("india", None)
    ran = (desks.get("scanner") or {}).get("ran") or {}
    for k in ("india_orb", "india_daily"):
        if k in ran:
            ran[k] = None
    engine["log"] = [x for x in engine.get("log") or [] if x.get("desk") != "Regimes" and not (x.get("desk") == "Alerts" and any(s in x.get("msg", "") for s in nse))]
    engine["education"] = market["education"] = {"lag_days": max(LAG_DAYS, days), "cutoff": cut}
    save(os.path.join(data, "market.json"), market)
    save(os.path.join(data, "engine.json"), engine)
    path = os.path.join(data, "ledger.json")
    if os.path.exists(path):
        led = load(path)
        led["recent"] = [x for x in led.get("recent") or [] if x.get("market") != "india" and ours(x)]
        save(path, led)
    left = check(data, cut, nse)
    if left:
        raise SystemExit("education cut failed, newer Indian data is still in: " + ", ".join(left))
    return {"cutoff": cut, "stocks": len(market["stocks"]), "indices": len(market["indices"]), "bars": len(bars)}


def check(data, cut, nse):
    """Reads the finished files back and names any that still hold a newer NSE price."""
    bad = []
    for sub, days in (("bars", lambda d: [x["d"] for x in d["days"]]), ("daily", lambda d: [x[0] for x in d["rows"]])):
        folder = os.path.join(data, sub)
        for fn in sorted(os.listdir(folder)) if os.path.isdir(folder) else []:
            if fn.endswith(".json"):
                d = load(os.path.join(folder, fn))
                if d["sym"] in nse and any(x > cut for x in days(d)):
                    bad.append(sub + "/" + fn)
    m, e = load(os.path.join(data, "market.json")), load(os.path.join(data, "engine.json"))
    if any(r["day"] > cut for r in m["stocks"] + m["indices"]):
        bad.append("market.json")
    if e["picks"]["stock"] or any(x.get("kind") == "stock" or x.get("sym") in nse for k in ("leader", "analyst", "alerts") for x in e[k]):
        bad.append("engine.json")
    return bad


def main(argv):
    days = int(argv[argv.index("--days") + 1]) if "--days" in argv else LAG_DAYS
    pos = [a for i, a in enumerate(argv) if not a.startswith("--") and (i == 0 or argv[i - 1] != "--days")]
    out = run(pos[0] if pos else os.path.join(ROOT, "site", "data"), days=days)
    print("education cut: Indian prices end on %(cutoff)s; %(stocks)d shares, %(indices)d indices, %(bars)d bar files" % out)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
