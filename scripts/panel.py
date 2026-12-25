"""The monthly panel, and the one rule simulator that the house bot and the Bot Studio share.

The panel holds, for every month-end decision day, what was known at that close and the next session's
open, which is where a decision trades. site/js/core/studio.js is the same simulator in the browser;
webtests/suites/studio.js checks that the two agree to the last digit that matters.

A rule is a small dict:
  votes   list of "m12", "m6", "m3" (price change, skipping the latest month), "dip" (fell most last month),
          "calm" (low volatility), "high" (close to its one-year high)
  n       names held, 1 to 20
  trend   only names above their 200-day average
  up      only names whose first momentum vote (or 12-month change) is positive
  regime  hold cash while the index is under its 200-day average
  size    "equal" or "calm" (calmer names get more, at most 2.5 times an equal share)
  keep    a name already held stays while it is within the best 2 x n
  cap     most names from one sector, 0 for no limit
  every   months between decisions: 1, 3, 6 or 12
"""
import math

LOOK = {"m12": (12, 1), "m6": (6, 1), "m3": (3, 1), "m1": (1, 0)}
VOTES = ("m12", "m6", "m3", "dip", "calm", "high")


def sig(x, n=6):
    return None if x is None else float("%.*g" % (n, x))


def build(data, index, decide, meta, features):
    """data: {sym: [[date, open, close, traded value], ...]}, all adjusted. Returns the panel dict."""
    ipos = {r[0]: i for i, r in enumerate(index)}
    pos = {s: {r[0]: i for i, r in enumerate(rows)} for s, rows in data.items()}
    reg = []
    for d in decide:
        i = ipos[d]
        c = [r[2] for r in index[max(0, i - 199):i + 1]]
        reg.append(1 if len(c) < 200 or c[-1] > sum(c) / 200 else 0)
    out = {"dates": list(decide), "index": {"c": [sig(index[ipos[d]][2]) for d in decide], "o": [sig(index[ipos[d] + 1][1]) for d in decide], "up": reg}, "syms": []}
    for s in sorted(data):
        rows, row = data[s], {"sym": s, "name": meta[s][0], "sector": meta[s][1], "c": [], "o": [], "vol": [], "ab": [], "hi": [], "tv": []}
        for d in decide:
            i = pos[s].get(d)
            f = features(rows, i) if i is not None else None
            row["c"].append(sig(rows[i][2]) if i is not None else None)
            row["o"].append(sig(rows[i + 1][1]) if i is not None and i + 1 < len(rows) else None)
            row["vol"].append(round(f["vol"], 4) if f else None)
            row["ab"].append((1 if f["above200"] else 0) if f else None)
            row["hi"].append(round(f["near_high"], 4) if f else None)
            tv = sorted(r[3] for r in rows[max(0, i - 59):i + 1]) if i is not None else None
            row["tv"].append(sig(tv[len(tv) // 2], 3) if tv else None)
        out["syms"].append(row)
    return out


def change(row, t, look):
    a, b = LOOK[look]
    if t - a < 0:
        return None
    x, y = row["c"][t - a], row["c"][t - b]
    return y / x - 1 if x and y else None


def eligible(P, t):
    """Indexes of names with a year of history, a price at every look-back and a price to trade at."""
    return [i for i, r in enumerate(P["syms"]) if r["vol"][t] is not None and r["o"][t] and all(change(r, t, k) is not None for k in LOOK)]


def value(row, t, vote):
    if vote == "dip":
        return -change(row, t, "m1")
    if vote == "calm":
        return -row["vol"][t]
    if vote == "high":
        return row["hi"][t]
    return change(row, t, vote)


def scores(P, t, ids, votes):
    """Average percentile rank over the votes: {i: 0..1}. Ties go by name order."""
    tot = {i: 0.0 for i in ids}
    n = max(1, len(ids) - 1)
    for v in votes:
        vals = {i: value(P["syms"][i], t, v) for i in ids}
        for k, i in enumerate(sorted(ids, key=lambda i: (vals[i], i))):
            tot[i] += k / n
    return {i: tot[i] / len(votes) for i in ids}


def pick(P, t, rule, held=(), order=None):
    """{i: weight} at decision t. `order` replaces the ranking (random portfolios in the luck check)."""
    if rule.get("regime") and not P["index"]["up"][t]:
        return {}
    ids = eligible(P, t)
    if not ids:
        return {}
    if order is None:
        sc = scores(P, t, ids, rule["votes"])
        order = sorted(ids, key=lambda i: (-sc[i], i))
    else:
        order = [i for i in order if i in set(ids)]
    up = next((v for v in rule["votes"] if v in LOOK), "m12")
    ok = [i for i in order if (not rule.get("trend") or P["syms"][i]["ab"][t]) and (not rule.get("up") or change(P["syms"][i], t, up) > 0)]
    n, cap, out, sec = rule["n"], rule.get("cap", 0), [], {}
    first = [i for i in ok[:2 * n] if i in held] if rule.get("keep") else []
    for i in first + [i for i in ok if i not in first]:
        s = P["syms"][i]["sector"]
        if len(out) >= n:
            break
        if cap and sec.get(s, 0) >= cap:
            continue
        sec[s] = sec.get(s, 0) + 1
        out.append(i)
    if not out:
        return {}
    if rule.get("size") == "calm":
        inv = {i: 1 / max(0.05, P["syms"][i]["vol"][t]) for i in out}
        tot = sum(inv.values())
        return {i: min(2.5 / n, inv[i] / tot * len(out) / n) for i in out}
    return {i: 1.0 / n for i in out}


def simulate(P, fee, weights, first, last, capital):
    """Runs `weights(t, held)` from decision `first` to `last` (indexes). A None answer keeps the holdings
    as they are. fee = {buy, sell, flat}. Returns months, curve, turnover, costs and holdings."""
    hold, cash, eq, months, curve, held, turn, paid = {}, capital, capital, [], [(P["dates"][first], capital)], [], 0.0, 0.0
    px = {}
    for t in range(first, last):
        w = weights(t, tuple(hold))
        if w is not None:
            c = 0.0
            for i in sorted(set(hold) | set(w)):
                d = w.get(i, 0.0) * eq - hold.get(i, 0.0)
                if d > 0:
                    c += d * fee["buy"]
                elif d < 0:
                    c += -d * fee["sell"] + fee["flat"]
                turn += abs(d) / eq
            hold = {i: w[i] * (eq - c) for i in sorted(w)}
            cash = eq - c - sum(hold.values())
            paid += c
            px = {i: P["syms"][i]["o"][t] for i in hold}
        held.append(sorted(hold, key=lambda i: (-hold[i], i)))
        for i in list(hold):
            p = P["syms"][i]["o"][t + 1] or px[i]           # a missing bar: held at its last price
            hold[i] *= p / px[i]
            px[i] = p
        new = cash + sum(hold.values())
        months.append((P["dates"][t + 1][:7], new / eq - 1))
        eq = new
        curve.append((P["dates"][t + 1], eq))
    return {"months": months, "curve": curve, "turnover": turn / max(1, len(months)) * 12, "paid": paid, "held": held}


def run_rule(P, fee, rule, first, last, capital=1.0):
    return simulate(P, fee, lambda t, held: pick(P, t, rule, held) if (t - first) % rule.get("every", 1) == 0 else None, first, last, capital)


def equal_weight(P, fee, first, last, capital=1.0):
    def w(t, held):
        ids = eligible(P, t)
        return {i: 1.0 / len(ids) for i in ids}
    return simulate(P, fee, w, first, last, capital)


def index_hold(P, first, last, capital=1.0):
    o = P["index"]["o"]
    return {"months": [(P["dates"][t][:7], o[t] / o[t - 1] - 1) for t in range(first + 1, last + 1)],
            "curve": [(P["dates"][t], capital * o[t] / o[first]) for t in range(first, last + 1)], "turnover": 0.0, "paid": 0.0}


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
