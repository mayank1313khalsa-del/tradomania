"""The forecast ledger: every forecast the engine makes, before its outcome, and the outcome after.

An append-only JSON Lines file (state/ledger.jsonl). Each line holds a record and two hashes:
"prev", the hash of the line before, and "hash", SHA-256 of prev + the record's canonical JSON.
Editing or deleting any line breaks every hash after it, which `verify` reports, and the newest hash
is published in site/data/ledger.json and kept on the archive branch, so a rewrite would show.

Two kinds of record:
  forecast  made when a rule triggers: what was known (data cutoff, features, the plan), the
            probabilities and expected values the Time Machine gave, and the decision (taken, or
            rejected with every reason). Rejected forecasts are kept like taken ones.
  outcome   added once the forecast's horizon has passed: how the plan would have ended on the real
            bars after the forecast (stop, target or time), after every cost, and the paper result
            when the trade was taken.

`metrics` scores the probabilities against the outcomes: Brier score, log loss, expected calibration
error, reliability bins, and the Brier score of always predicting the base rate for comparison.
A ranking score is never scored as a probability; only the simulated chances are.
"""
import hashlib
import json
import math
import os

GENESIS = "0" * 64


def canon(rec):
    return json.dumps(rec, sort_keys=True, separators=(",", ":"), ensure_ascii=True)


def digest(prev, rec):
    return hashlib.sha256((prev + canon(rec)).encode("utf-8")).hexdigest()


def load(path):
    out = []
    if not os.path.exists(path):
        return out
    with open(path) as fh:
        for line in fh:
            line = line.strip()
            if line:
                out.append(json.loads(line))
    return out


def verify(lines):
    """(True, None) when every hash matches, else (False, index of the first bad line)."""
    prev = GENESIS
    for i, ln in enumerate(lines):
        rec = ln.get("rec")
        if ln.get("prev") != prev or digest(prev, rec) != ln.get("hash"):
            return False, i
        prev = ln["hash"]
    return True, None


def head(lines):
    return lines[-1]["hash"] if lines else GENESIS


def append(path, lines, rec):
    """Append one record (a dict) to the file and to `lines`. Returns the new line."""
    prev = head(lines)
    ln = {"prev": prev, "rec": rec, "hash": digest(prev, rec)}
    with open(path, "a") as fh:
        fh.write(json.dumps(ln, separators=(",", ":"), ensure_ascii=True) + "\n")
    lines.append(ln)
    return ln


def index(lines):
    """{forecast id: forecast rec}, {forecast id: outcome rec}"""
    fc, oc = {}, {}
    for ln in lines:
        r = ln["rec"]
        if r.get("type") == "forecast":
            fc[r["id"]] = r
        elif r.get("type") == "outcome":
            oc[r["id"]] = r
    return fc, oc


# ---------------------------------------------------------------- scoring
def _clip(p):
    return min(1 - 1e-4, max(1e-4, p))


def score(pairs, bins=10):
    """pairs: [(predicted probability, outcome 0 or 1)]. Brier, log loss, calibration error,
    reliability bins and the base-rate Brier score."""
    pairs = [(float(p), int(y)) for p, y in pairs if p is not None]
    n = len(pairs)
    if not n:
        return {"n": 0}
    brier = sum((p - y) ** 2 for p, y in pairs) / n
    logloss = -sum(y * math.log(_clip(p)) + (1 - y) * math.log(1 - _clip(p)) for p, y in pairs) / n
    base = sum(y for _, y in pairs) / n
    brier_base = sum((base - y) ** 2 for _, y in pairs) / n
    rel = []
    ece = 0.0
    for b in range(bins):
        lo, hi = b / bins, (b + 1) / bins
        sel = [(p, y) for p, y in pairs if (lo <= p < hi) or (b == bins - 1 and p == 1.0)]
        if not sel:
            continue
        mp = sum(p for p, _ in sel) / len(sel)
        fy = sum(y for _, y in sel) / len(sel)
        rel.append({"lo": lo, "hi": hi, "n": len(sel), "predicted": round(mp, 4), "observed": round(fy, 4)})
        ece += len(sel) / n * abs(mp - fy)
    return {"n": n, "brier": round(brier, 5), "log_loss": round(logloss, 5), "ece": round(ece, 5),
            "base_rate": round(base, 4), "brier_base": round(brier_base, 5),
            "skill": round(1 - brier / brier_base, 4) if brier_base > 0 else None, "bins": rel}


def metrics(lines):
    """Scores of every resolved forecast, overall and by market and decision."""
    fc, oc = index(lines)
    rows = []
    for fid, f in fc.items():
        o = oc.get(fid)
        if not o or o.get("kind") not in ("stop", "target", "time"):
            continue
        rows.append((f, o))

    def block(sel):
        tgt = [(f["probs"].get("p_target_first"), 1 if o["kind"] == "target" else 0) for f, o in sel]
        pos = [(f["probs"].get("p_net_pos"), 1 if (o.get("r_net") or 0) > 0 else 0) for f, o in sel]
        ev = [(f["expected"].get("ev_net"), o.get("r_net")) for f, o in sel if f["expected"].get("ev_net") is not None and o.get("r_net") is not None]
        out = {"resolved": len(sel), "target_first": score(tgt), "net_positive": score(pos)}
        if ev:
            out["mean_expected_r"] = round(sum(a for a, _ in ev) / len(ev), 4)
            out["mean_realized_r"] = round(sum(b for _, b in ev) / len(ev), 4)
        taken = [o for f, o in sel if f["decision"].get("taken")]
        out["taken"] = len(taken)
        out["false_positive_rate"] = round(sum(1 for o in taken if (o.get("r_net") or 0) <= 0) / len(taken), 4) if taken else None
        return out

    res = {"forecasts": len(fc), "outcomes": len(oc), "pending": len([1 for k in fc if k not in oc]), "all": block(rows)}
    for m in ("india", "crypto"):
        res[m] = block([(f, o) for f, o in rows if f.get("market") == m])
    res["rejected"] = block([(f, o) for f, o in rows if not f["decision"].get("taken")])
    return res
