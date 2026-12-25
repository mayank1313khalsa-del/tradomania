#!/usr/bin/env python3
"""Progressive archive: keeps every completed session the engine has seen, beyond the 60 days of
5-minute bars Yahoo serves, and a daily copy of the forecast ledger's head hash.

  python3 scripts/archive.py ARCHIVE_DIR

ARCHIVE_DIR is a checkout of the "archive" branch, which is never force-pushed, so its history is
the record. Layout:
  india/SYM/YYYY-MM.json, crypto/SYM/YYYY-MM.json   completed sessions, one list per month
  ledger/ledger.jsonl                               a daily copy of state/ledger.jsonl
  ledger/heads.txt                                  one line a day: date, lines, head hash
Indian sessions are stored once they are LAG_DAYS old, because this branch can be read by anyone and SEBI
asks for a 30-day delay (docs/product/SEBI.md); the bars reach back about 84 days, so none is missed.
A session already archived is never replaced by a shorter one. The ledger copy must extend the
previous copy line for line; if it does not, the new file is kept beside it and flagged, never
written over it. scripts/research.py reads the archive when TM_ARCHIVE points to it.
"""
import datetime as dt
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BARS = os.path.join(ROOT, "site", "data", "bars")
STATE = os.environ.get("TM_STATE") or os.path.join(ROOT, "state")
FULL = {"india": 75, "crypto": 288}
LAG_DAYS = 31


def merge_sessions(adir, now=None):
    now = now or dt.datetime.now(dt.timezone.utc)
    ist = now.astimezone(dt.timezone(dt.timedelta(hours=5, minutes=30)))
    added = 0
    for fn in sorted(os.listdir(BARS)) if os.path.isdir(BARS) else []:
        with open(os.path.join(BARS, fn)) as fh:
            doc = json.load(fh)
        market = "crypto" if doc.get("tz") == "UTC" else "india"
        today = now.strftime("%Y-%m-%d")
        limit = "9999" if market == "crypto" else (ist.date() - dt.timedelta(days=LAG_DAYS)).isoformat()
        for d in doc.get("days", []):
            if len(d["b"]) < FULL[market] - 1 or d["d"] > limit or (market == "crypto" and d["d"] >= today):
                continue
            path = os.path.join(adir, market, doc["sym"].replace("&", "_"), d["d"][:7] + ".json")
            os.makedirs(os.path.dirname(path), exist_ok=True)
            cur = []
            if os.path.exists(path):
                with open(path) as fh:
                    cur = json.load(fh)
            have = {x["d"]: i for i, x in enumerate(cur)}
            if d["d"] in have:
                if len(cur[have[d["d"]]]["b"]) >= len(d["b"]):
                    continue
                cur[have[d["d"]]] = d
            else:
                cur.append(d)
                added += 1
            cur.sort(key=lambda x: x["d"])
            with open(path, "w") as fh:
                json.dump(cur, fh, separators=(",", ":"))
    return added


def copy_ledger(adir, now=None):
    now = now or dt.datetime.now(dt.timezone.utc)
    src = os.path.join(STATE, "ledger.jsonl")
    if not os.path.exists(src):
        return "no ledger"
    ldir = os.path.join(adir, "ledger")
    os.makedirs(ldir, exist_ok=True)
    heads = os.path.join(ldir, "heads.txt")
    day = now.strftime("%Y-%m-%d")
    if os.path.exists(heads) and open(heads).read().strip().split("\n")[-1].startswith(day):
        return "already copied today"
    new = open(src).read()
    dst = os.path.join(ldir, "ledger.jsonl")
    old = open(dst).read() if os.path.exists(dst) else ""
    lines = [x for x in new.split("\n") if x.strip()]
    head = json.loads(lines[-1])["hash"] if lines else "0" * 64
    if old and not new.startswith(old):
        with open(os.path.join(ldir, "ledger-conflict-%s.jsonl" % now.strftime("%Y%m%dT%H%M%S")), "w") as fh:
            fh.write(new)
        status = "CONFLICT: the new ledger does not extend the archived copy; kept beside it"
    else:
        with open(dst, "w") as fh:
            fh.write(new)
        status = "ok"
    with open(heads, "a") as fh:
        fh.write("%s %d %s %s\n" % (day, len(lines), head, status))
    return status


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    adir = sys.argv[1]
    os.makedirs(adir, exist_ok=True)
    n = merge_sessions(adir)
    st = copy_ledger(adir)
    print("archive: %d new sessions; ledger %s" % (n, st))
    return 0


if __name__ == "__main__":
    sys.exit(main())
