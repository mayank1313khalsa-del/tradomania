"""Strategy rules, their results on past sessions after every cost, walk-forward selection and the
block-bootstrap Time Machine (docs/engine/CALC_SPEC.md sections 2 to 9).

A day is {"d": "YYYY-MM-DD", "t": [bar start, minutes after midnight], "b": [[o, h, l, c]], "v": [volume]},
completed 5-minute bars only, as scripts/dataqc.py returns them. Long side only, intraday only:
every trade is closed by the flat-by time of its own session.

numpy is imported inside the functions that need it, so the plain-Python parts (rules, history,
walk-forward) load anywhere, including the tests' numpy stub.
"""
import math

import quant

SESSION = {"india": {"start": 555, "end": 930, "full": 75}, "crypto": {"start": 0, "end": 1440, "full": 288}}
ORB_VERSION = "orb-3.0.0"
OR_MIN = 15
STOPS = [("or_mid", None), ("or_low", None), ("pct", 0.5), ("pct", 1.0), ("pct", 1.5)]
TARGETS = (1.0, 1.5, 2.0)
VARIANTS = [(sk, sv, tr) for sk, sv in STOPS for tr in TARGETS]
EMBARGO = 1          # sessions left out between the training window and the day traded
MIN_TRAIN = 5        # trades a variant needs in the training window to be chosen
LIQ_LOOKBACK = 20    # sessions for the average 5-minute traded value


def vkey(v):
    sk, sv, tr = v
    return "%s%s:%gR" % (sk, "" if sv is None else "%g" % sv, tr)


def vlabel(v):
    sk, sv, tr = v
    stop = "OR mid" if sk == "or_mid" else "OR low" if sk == "or_low" else "%.1f%%" % sv
    return "%s stop, %gR target" % (stop, tr)


def tmin(s):
    h, m = (s or "0:0").split(":")
    return int(h) * 60 + int(m)


def complete(day, market):
    return len(day["b"]) >= SESSION[market]["full"] - 1


# ---------------------------------------------------------------- the opening-range breakout rule
def opening_range(day, market, or_min=OR_MIN):
    """(high, low) of the first `or_min` minutes, or None when any of those bars is missing."""
    start = SESSION[market]["start"]
    bars = [b for b, m in zip(day["b"], day["t"]) if start <= m < start + or_min]
    if len(bars) < or_min // 5:
        return None
    return max(b[1] for b in bars), min(b[2] for b in bars)


def orb_trigger(day, market, win_a, win_b, or_hi, or_min=OR_MIN):
    """Index of the first completed bar after the range whose close is above the range high and that
    ends inside the entry window, or -1."""
    start = SESSION[market]["start"]
    for i, (m, b) in enumerate(zip(day["t"], day["b"])):
        end = m + 5
        if m < start + or_min or end < win_a:
            continue
        if end > win_b:
            break
        if b[3] > or_hi:
            return i
    return -1


def stop_for(v, ref, OR, tick):
    sk, sv, _ = v
    if sk == "or_mid":
        s = (OR[0] + OR[1]) / 2
    elif sk == "or_low":
        s = OR[1]
    else:
        s = ref * (1 - sv / 100.0)
    return quant.to_tick(s, tick, "down")


def plan_for(v, ref, OR, tick):
    """(stop, target) for a variant at an entry reference price, on the tick grid, or None when the
    stop is not below the entry or either side is closer than GATES["min_ticks"] ticks."""
    stop = stop_for(v, ref, OR, tick)
    if not (stop < ref):
        return None
    target = quant.to_tick(ref + v[2] * (ref - stop), tick, "near")
    mt = quant.GATES["min_ticks"] * tick
    if ref - stop < mt - 1e-12 or target - ref < mt - 1e-12:
        return None
    return stop, target


def walk_exit(day, j0, until, stop, target):
    """Walk bars from index j0 (the bar the entry was made at the open of). Returns
    (kind, j, bar_open, close): 'stop' or 'target' with the bar it happened on, or 'time' with the
    close of the last bar that ended by `until`. A bar touching both counts as the stop."""
    last = None
    for j in range(j0, len(day["b"])):
        m = day["t"][j]
        if m + 5 > until:
            break
        o, h, l, c = day["b"][j]
        if l <= stop:
            return "stop", j, (o if j > j0 else None), c
        if h >= target:
            return "target", j, (o if j > j0 else None), c
        last = c
    return "time", None, None, last


def liquidity(days, k, lookback=LIQ_LOOKBACK):
    """Average traded value of a 5-minute bar over the sessions before day k (point in time)."""
    tot = n = 0
    for d in days[max(0, k - lookback):k]:
        for b, v in zip(d["b"], d.get("v") or []):
            if v:
                tot += v * b[3]
                n += 1
    return tot / n if n else 0.0


def qty_for(market, rules, ref, stop, step=None):
    q = quant.size_position(ref, stop, rules, fractional=(market == "crypto"))["qty"]
    if market == "crypto" and step:
        q = math.floor(q / step + 1e-9) * step
        q = round(q, 8)
    return q


def orb_sessions(days, market, rules, tick_fn, step=None, or_min=OR_MIN, variants=VARIANTS):
    """The breakout rule on every complete past session, for every variant, after every cost.

    Entry: at the open of the bar after the trigger bar (the first price a decision made when the
    trigger bar closed can get), plus spread and slippage. Exits by CALC_SPEC section 2.
    Returns one row per session: {"d", "fired", "trig_t", "ref", "res": {vkey: (kind, r_net, r_gross)}}."""
    win_a, win_b, until = tmin(rules["no_entries_before"]), tmin(rules["no_entries_after"]), tmin(rules["flat_by"])
    out = []
    for k, day in enumerate(days):
        row = {"d": day["d"], "fired": False, "res": {}}
        out.append(row)
        if not complete(day, market):
            row["skip"] = "incomplete"
            continue
        OR = opening_range(day, market, or_min)
        if not OR:
            row["skip"] = "no_range"
            continue
        i = orb_trigger(day, market, win_a, win_b, OR[0], or_min)
        if i < 0 or i + 1 >= len(day["b"]) or day["t"][i + 1] != day["t"][i] + 5 or day["t"][i + 1] + 5 > until:
            continue
        ref = day["b"][i + 1][0]
        row.update(fired=True, trig_t=day["t"][i] + 5, ref=ref)
        tick = tick_fn(ref)
        liq = {"avg5m_value": liquidity(days, k)}
        for v in variants:
            p = plan_for(v, ref, OR, tick)
            if not p:
                continue
            stop, target = p
            qty = qty_for(market, rules, ref, stop, step)
            if not qty > 0:
                continue
            kind, j, bar_open, close = walk_exit(day, i + 1, until, stop, target)
            level = stop if kind == "stop" else target if kind == "target" else None
            tn = quant.trade_net(market, qty, ref, stop, kind, level, bar_open, close, liq, tick)
            row["res"][vkey(v)] = (kind, tn["r_net"], tn["r_gross"])
    return out


def _train_means(sessions, upto, keys):
    agg = {k: [0.0, 0] for k in keys}
    for row in sessions[:upto]:
        for k, (kind, rn, rg) in row["res"].items():
            if k in agg:
                agg[k][0] += rn
                agg[k][1] += 1
    return agg


def choose(sessions, upto, keys=None, min_train=MIN_TRAIN):
    """The variant with the best mean net R over sessions[:upto], among those with at least
    `min_train` trades there; (key, mean, n) or (None, None, 0)."""
    keys = keys or [vkey(v) for v in VARIANTS]
    agg = _train_means(sessions, upto, keys)
    best = (None, None, 0)
    for k in keys:
        s, n = agg[k]
        if n >= min_train and (best[0] is None or s / n > best[1]):
            best = (k, s / n, n)
    return best


def walk_forward(sessions, keys=None, embargo=EMBARGO, min_train=MIN_TRAIN, first=10):
    """Out-of-sample record of 'pick the best variant so far': for each session k from `first` on,
    choose with sessions[:k - embargo] and record the chosen variant's result on session k.
    Returns [{"d", "key", "kind", "r_net", "r_gross", "train_mean", "train_n"}] for sessions where the
    rule fired and a variant could be chosen."""
    keys = keys or [vkey(v) for v in VARIANTS]
    oos = []
    for k in range(first, len(sessions)):
        row = sessions[k]
        if not row["fired"]:
            continue
        key, mean, n = choose(sessions, max(0, k - embargo), keys, min_train)
        if key is None or key not in row["res"]:
            continue
        kind, rn, rg = row["res"][key]
        oos.append({"d": row["d"], "key": key, "kind": kind, "r_net": rn, "r_gross": rg, "train_mean": mean, "train_n": n})
    return oos


def walk_forward_pooled(sess_by_sym, keys=None, embargo=EMBARGO, min_train=MIN_TRAIN, first=10, val=lambda v: v[1],
                        net_positive_only=False):
    """Walk-forward with the variant chosen on every symbol of the market together: on each session
    date, the variant with the best mean result over all symbols' sessions dated before the
    embargo; every symbol that fired that day trades it. Pooling gives the choice hundreds of past
    trades instead of a dozen, which makes it far less likely to pick a variant by luck.
    sess_by_sym: {sym: rows with "d", "fired", "res": {key: value}}; val(value) is the number to rank on.
    Returns ({sym: [trade]}, {date: (key, mean, n)})."""
    keys = keys or sorted({k for rows in sess_by_sym.values() for r in rows for k in r["res"]})
    dates = sorted({r["d"] for rows in sess_by_sym.values() for r in rows})
    by_date = {}
    for sym, rows in sess_by_sym.items():
        for k, r in enumerate(rows):
            by_date.setdefault(r["d"], []).append((sym, k, r))
    agg = {k: [0.0, 0] for k in keys}
    chosen, out = {}, {sym: [] for sym in sess_by_sym}
    for di, d in enumerate(dates):
        if di - embargo - 1 >= 0:                       # add the session that leaves the embargo
            for sym, k, r in by_date.get(dates[di - embargo - 1], []):
                for key, v in r["res"].items():
                    if key in agg:
                        agg[key][0] += val(v)
                        agg[key][1] += 1
        best = (None, None, 0)
        for key in keys:
            s_, n_ = agg[key]
            if n_ >= min_train and (best[0] is None or s_ / n_ > best[1]):
                best = (key, s_ / n_, n_)
        chosen[d] = best
        if di < first or best[0] is None or (net_positive_only and not best[1] > 0):
            continue
        for sym, k, r in by_date.get(d, []):
            if r["fired"] and best[0] in r["res"]:
                out[sym].append({"d": d, "k": k, "key": best[0], "res": r["res"][best[0]], "train_mean": best[1], "train_n": best[2]})
    return out, chosen


def summarize(trades, field="r_net"):
    xs = [t[field] for t in trades]
    if not xs:
        return {"n": 0}
    st = quant.dist_stats(xs)
    kinds = [t["kind"] for t in trades]
    wins = [x for x in xs if x > 0]
    losses = [-x for x in xs if x < 0]
    return {"n": len(xs), "mean": st["mean"], "median": st["median"], "sd": st["sd"], "es": st["es"],
            "win_rate": len(wins) / len(xs), "pf": (sum(wins) / sum(losses)) if losses else None,
            "tf": kinds.count("target") / len(xs), "sf": kinds.count("stop") / len(xs), "nei": kinds.count("time") / len(xs),
            "total": sum(xs), "max_dd": max_drawdown_r(xs)}


def max_drawdown_r(xs):
    peak = cur = dd = 0.0
    for x in xs:
        cur += x
        peak = max(peak, cur)
        dd = max(dd, peak - cur)
    return dd


def by_session(trades, dates):
    """Trade results grouped by session date, in the order of `dates`, for the stationary bootstrap."""
    g = {d: [] for d in dates}
    for t in trades:
        g.setdefault(t["d"], []).append(t["r_net"])
    return [g[d] for d in sorted(g)]


# ---------------------------------------------------------------- the Time Machine
def ratio_table(days, market, minutes):
    """For each complete past session, bar ratios [o, h, l, c] / previous close at each minute in
    `minutes` (NaN where the session has no bar there), and a pool by minute for the fallback."""
    import numpy as np
    full = [d for d in days if complete(d, market)]
    A = np.full((len(full), len(minutes), 4), np.nan)
    col = {m: j for j, m in enumerate(minutes)}
    pool = {}
    for s, d in enumerate(full):
        b, t = d["b"], d["t"]
        for i in range(1, len(b)):
            pc = b[i - 1][3]
            if not pc or t[i] - t[i - 1] != 5:
                continue
            rr = [b[i][0] / pc, b[i][1] / pc, b[i][2] / pc, b[i][3] / pc]
            pool.setdefault(t[i], []).append(rr)
            if t[i] in col:
                A[s, col[t[i]]] = rr
    pool = {k: np.array(v) for k, v in pool.items()}
    return A, pool


def simulate_paths(days, market, entry_min, until, ref, n, seed, method="block", mean_block=6.0):
    """n paths of [o, h, l, c] for the bars from entry_min to the last bar ending by `until`.
    method 'block': runs copied from one past session at the same minutes, jumping to another
    session with probability 1/mean_block per bar (stationary bootstrap). method 'iid': every bar
    drawn independently from past bars within 10 minutes of its time of day (the 2.0 Time Machine).
    Returns (O, H, L, C, minutes) or None."""
    import numpy as np
    minutes = list(range(entry_min, until - 4, 5))
    if len(minutes) < 2:
        return None
    A, pool = ratio_table(days, market, minutes)
    S = A.shape[0]
    if S < 5:
        return None
    rng = np.random.default_rng(seed)
    K = len(minutes)
    near = []
    for m in minutes:
        c = [pool[k] for k in range(m - 10, m + 11, 5) if k in pool]
        near.append(np.concatenate(c) if c else None)
    if any(x is None for x in near):
        return None
    R = np.empty((n, K, 4))
    if method == "iid":
        for j in range(K):
            R[:, j] = near[j][rng.integers(0, len(near[j]), n)]
    else:
        s = rng.integers(0, S, n)
        for j in range(K):
            if j:
                jump = rng.random(n) < 1.0 / mean_block
                s = np.where(jump, rng.integers(0, S, n), s)
            R[:, j] = A[s, j]
            bad = np.isnan(R[:, j, 0])
            if bad.any():
                R[bad, j] = near[j][rng.integers(0, len(near[j]), int(bad.sum()))]
    p = np.full(n, float(ref))
    O = np.empty((n, K))
    H = np.empty((n, K))
    L = np.empty((n, K))
    C = np.empty((n, K))
    for j in range(K):
        O[:, j] = p * R[:, j, 0]
        H[:, j] = p * R[:, j, 1]
        L[:, j] = p * R[:, j, 2]
        C[:, j] = p * R[:, j, 3]
        p = C[:, j]
    # keep each bar consistent: the high is at least the open and the close, the low at most
    H = np.maximum(H, np.maximum(O, C))
    L = np.minimum(L, np.minimum(O, C))
    return O, H, L, C, minutes


def costs_vec(market, side, qty, prices):
    """quant.fill_costs for an array of prices (same qty), without the 4-decimal rounding."""
    import numpy as np
    value = np.abs(qty * prices)
    if market == "india":
        c = quant.INDIA_COSTS
        p = c["intraday"]
        brokerage = np.minimum(p["brokerage_cap"], value * p["brokerage_pct"])
        stt = value * (p["stt_sell_pct"] if side == "sell" else p["stt_buy_pct"])
        stamp = value * p["stamp_buy_pct"] if side == "buy" else 0.0
        exchange, sebi = value * c["exchange_pct"], value * c["sebi_pct"]
        gst = (brokerage + exchange + sebi) * c["gst_pct"]
        return brokerage + stt + stamp + exchange + sebi + gst
    if market == "crypto":
        return value * quant.CRYPTO_FEE_PCT
    return value * 0.0


def exec_bps_vec(market, qty, px, liq=None, tick=None):
    """quant.exec_bps for an array of reference prices (same qty)."""
    import numpy as np
    px = np.asarray(px, dtype=float)
    if market == "india":
        e = quant.EXEC["india"]
        five = (liq or {}).get("avg5m_value") or 0
        impact = np.minimum(e["max_impact_bps"], e["impact_per_turnover_bps"] * qty * px / five) if five > 0 else e["default_impact_bps"]
        return e["half_spread_bps"] + e["base_slip_bps"] + impact
    if market == "crypto":
        e = quant.EXEC["crypto"]
        t = np.array([quant.tick_for("crypto", x, tick) for x in px]) if not (tick and tick > 0) else tick
        return np.maximum(e["min_half_spread_bps"], 0.5 * t / px * 1e4) + e["base_slip_bps"]
    return quant.EXEC["demo"]["half_spread_bps"] + quant.EXEC["demo"]["base_slip_bps"] + px * 0.0


def evaluate_paths(market, paths, ref, stop, target, qty, liq=None, tick=None):
    """Outcome of a long plan on every simulated path, after every cost (CALC_SPEC sections 2 and 3).
    Returns numpy arrays: kind (0 stop, 1 target, 2 time), r_net, r_gross, gapped."""
    import numpy as np
    O, H, L, C = paths[:4]
    n, K = C.shape
    hs = L <= stop
    ht = H >= target
    fs = np.where(hs.any(1), hs.argmax(1), K)
    ft = np.where(ht.any(1), ht.argmax(1), K)
    stop_first = (fs <= ft) & (fs < K)
    tgt_first = (ft < fs)
    rows = np.arange(n)
    o_s = O[rows, np.minimum(fs, K - 1)]
    o_t = O[rows, np.minimum(ft, K - 1)]
    stop_ref = np.minimum(stop, o_s)
    e_fill = quant.market_fill(market, "buy", qty, ref, liq, tick)
    x_stop = stop_ref * (1 - exec_bps_vec(market, qty, stop_ref, liq, tick) / 1e4)
    x_tgt = np.maximum(target, o_t)
    x_time = C[:, -1] * (1 - exec_bps_vec(market, qty, C[:, -1], liq, tick) / 1e4)
    x = np.where(stop_first, x_stop, np.where(tgt_first, x_tgt, x_time))
    risk = qty * (ref - stop)
    gross = (x - e_fill) * qty
    costs = costs_vec(market, "buy", qty, np.array([e_fill]))[0] + costs_vec(market, "sell", qty, x)
    net = gross - costs
    kind = np.where(stop_first, 0, np.where(tgt_first, 1, 2))
    return kind, net / risk, gross / risk, stop_first & (o_s < stop)


def time_machine(days, market, entry_min, until, ref, stop, target, qty, liq=None, tick=None, n=20000, n_max=100000,
                 se_target=0.01, seed=19, method="block", fan=False):
    """Simulate, evaluate, and add paths while the standard error of the net mean is above se_target
    (up to n_max). Returns the summary the engine and the page show, or None."""
    import numpy as np
    sims = []
    total = 0
    batch = n
    while total < n_max:
        paths = simulate_paths(days, market, entry_min, until, ref, batch, seed + total, method)
        if not paths:
            return None
        k, rn, rg, gp = evaluate_paths(market, paths, ref, stop, target, qty, liq, tick)
        sims.append((k, rn, rg, gp, paths if fan and not sims else None))
        total += batch
        allr = np.concatenate([s[1] for s in sims])
        se = float(allr.std(ddof=1) / math.sqrt(len(allr)))
        if se <= se_target:
            break
        need = int(math.ceil((se / se_target) ** 2 * total)) - total
        batch = max(5000, min(n_max - total, need))
    kind = np.concatenate([s[0] for s in sims])
    rn = np.concatenate([s[1] for s in sims])
    rg = np.concatenate([s[2] for s in sims])
    gp = np.concatenate([s[3] for s in sims])
    st = quant.dist_stats(rn.tolist())
    tenth = np.array_split(rn, 10)
    out = {"method": method, "n": int(len(rn)), "seed": seed, "tf": float((kind == 1).mean()), "sf": float((kind == 0).mean()),
           "nei": float((kind == 2).mean()), "ev_net": st["mean"], "ev_gross": float(rg.mean()), "median": st["median"],
           "p_loss": st["p_loss"], "p_net_pos": float((rn > 0).mean()), "es": st["es"], "q05": st["q05"], "q25": st["q25"],
           "q75": st["q75"], "q95": st["q95"], "mc_se": st["mc_se"], "gap_share": float(gp.mean()),
           "batch_spread": float(np.std([x.mean() for x in tenth], ddof=1)) if len(rn) >= 20 else None,
           "converged": st["mc_se"] <= se_target, "_r": rn}
    if fan and sims[0][4] is not None:
        C = sims[0][4][3]
        mins = sims[0][4][4]
        idx = np.linspace(0, C.shape[1] - 1, min(C.shape[1], 40)).astype(int)
        Cs = C[:, idx]
        nd = 2 if ref >= 1 else 4 if ref >= 0.01 else 8
        rr = lambda a: [round(float(x), nd) for x in a]
        out["fan"] = {"minutes": [mins[i] + 5 for i in idx], "p5": rr(np.percentile(Cs, 5, 0)), "p25": rr(np.percentile(Cs, 25, 0)),
                      "p50": rr(np.percentile(Cs, 50, 0)), "p75": rr(np.percentile(Cs, 75, 0)), "p95": rr(np.percentile(Cs, 95, 0)),
                      "paths": [rr(Cs[i]) for i in range(min(len(Cs), 40))]}
    return out
