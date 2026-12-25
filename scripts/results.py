#!/usr/bin/env python3
"""Company results for the help bot: yearly and quarterly profit and loss, as the companies reported them.

  python3 scripts/results.py --if-older 72000

Writes site/data/results.json. Amounts are in crore rupees, consolidated where the company reports it that way
(a company that reports in US dollars is marked "cur": "USD" and its amounts are in million dollars).
The free source (Yahoo Finance) serves the last four full years. Years seen in an earlier run are kept, so the record
grows by one each year, and scripts/results_checked.json adds older figures read by hand from a named document.
A figure nobody reported stays empty: nothing here is estimated.
"""
import argparse
import concurrent.futures as cf
import datetime as dt
import json
import os
import sys
import time
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "site", "data")
OUT = os.path.join(DATA, "results.json")
CHECKED = os.path.join(ROOT, "scripts", "results_checked.json")
KEEP = os.environ.get("TM_RESULTS_KEEP", os.path.join(ROOT, "state", "results.json"))
VERSION = "results-1.0.0"
# our name: Yahoo's names, first one found wins
FIELDS = {"rev": ["OperatingRevenue", "TotalRevenue"], "exp": ["TotalExpenses"], "pbt": ["PretaxIncome"], "tax": ["TaxProvision"],
          "np": ["NetIncome"], "nii": ["NetInterestIncome"], "int": ["InterestExpense"], "eq": ["StockholdersEquity"],
          "debt": ["TotalDebt"], "cash": ["OperatingCashFlow"]}
QUARTER = ("rev", "pbt", "np")
UNIT = {"INR": 1e7, "USD": 1e6}
PERIOD = {"annual": "12M", "quarterly": "3M"}


def url(sym):
    types = ["annual" + y for ys in FIELDS.values() for y in ys] + ["quarterly" + y for f in QUARTER for y in FIELDS[f]]
    s = urllib.parse.quote(sym + ".NS")
    return ("https://query2.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/%s?symbol=%s&type=%s&period1=1262304000&period2=%d"
            % (s, s, ",".join(types), time.time()))


def fetch(sym):
    err = None
    for k in range(3):
        try:
            req = urllib.request.Request(url(sym), headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)["timeseries"]["result"]
        except Exception as e:  # a slow or refused request is tried again, then reported
            err = e
            time.sleep(1 + 2 * k)
    raise RuntimeError("%s: %s" % (sym, err))


def shape(result):
    """Yahoo's series as {"y": {period end: {field: amount}}, "q": {...}}, in one currency: rupees, else US dollars."""
    got = {}
    for r in result:
        k = r["meta"]["type"][0]
        got[k] = [x for x in (r.get(k) or []) if x]
    seen = {x.get("currencyCode") for v in got.values() for x in v}
    cur = "INR" if "INR" in seen else "USD" if "USD" in seen else None
    out = {"cur": cur}
    for key, pre in (("y", "annual"), ("q", "quarterly")):
        rows = {}
        for f in (FIELDS if key == "y" else QUARTER):
            for name in reversed(FIELDS[f]):
                for x in got.get(pre + name, []):
                    v = (x.get("reportedValue") or {}).get("raw")
                    if v is None or x.get("currencyCode") != cur or x.get("periodType") != PERIOD[pre]:
                        continue
                    rows.setdefault(x["asOfDate"], {})[f] = round(v / UNIT[cur], 2)
        out[key] = {d: v for d, v in rows.items() if "np" in v}
    return out


def merge(new, old, checked):
    """Newest figures win; years only an earlier run saw are kept; hand-checked years fill what is still missing."""
    out = {}
    if (new.get("cur") or (old or {}).get("cur")) == "USD":
        out["cur"] = "USD"
    if old and new.get("cur") and (old.get("cur") or "INR") != new["cur"]:
        old = None   # the company changed its reporting currency: old rows would not compare
    for key in ("y", "q"):
        rows = {d: dict(v) for d, v in (old or {}).get(key, {}).items()}
        rows.update({d: dict(v) for d, v in new.get(key, {}).items()})
        if key == "y":
            for d, v in (checked or {}).items():
                rows.setdefault(d, dict(v))
        keep = sorted(rows)[-(12 if key == "y" else 8):]
        out[key] = {d: rows[d] for d in keep}
    return out


def read(path, default):
    try:
        with open(path) as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return default


def build(syms, get=fetch, old=None, checked=None, workers=6):
    old, checked, out, failed = old or {}, checked or {}, {}, []

    def one(s):
        try:
            return s, shape(get(s))
        except Exception as e:
            print("results:", e, file=sys.stderr)
            return s, None
    with cf.ThreadPoolExecutor(workers) as ex:
        for s, new in ex.map(one, syms):
            if new is None or not new["y"]:
                failed.append(s)
            row = merge(new or {}, old.get(s), checked.get(s))
            if row["y"]:
                out[s] = row
    return out, failed


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--if-older", type=int, default=0)
    a = ap.parse_args()
    kept = read(KEEP, None) or read(OUT, None) or {}
    if a.if_older and kept.get("version") == VERSION and time.time() - kept.get("built_at", 0) < a.if_older:
        doc = kept
        print("results: kept, %d companies" % len(doc["syms"]))
    else:
        syms = [x["sym"] for x in read(os.path.join(DATA, "market.json"), {"stocks": []})["stocks"]]
        rows, failed = build(syms, old=kept.get("syms"), checked=read(CHECKED, {}))
        if len(rows) < len(syms) * 0.6:
            sys.exit("results: only %d of %d companies came back; keeping the last good file" % (len(rows), len(syms)))
        doc = {"version": VERSION, "built_at": int(time.time()), "day": dt.date.today().isoformat(), "unit": "crore INR", "source": "Yahoo Finance",
               "syms": dict(sorted(rows.items())), "failed": failed}
        print("results: %d companies, %d not refreshed" % (len(rows), len(failed)))
    for p in (OUT, KEEP):
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w") as fh:
            json.dump(doc, fh, separators=(",", ":"))


if __name__ == "__main__":
    main()
