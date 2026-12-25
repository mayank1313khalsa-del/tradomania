#!/usr/bin/env python3
"""Strategy Lab: every strategy in the library tested the same way, after every cost.

  python3 scripts/research.py            # reads site/data/bars and site/data/daily, writes site/data/lab.json

For each strategy and market:
  - explicit rules, a version, the cost model of docs/3.0/CALC_SPEC.md, the same sizing rules;
  - intraday rules with variants choose the variant walk-forward (best net mean over earlier
    sessions, one session of embargo), so every reported trade is out of sample;
  - daily rules have one fixed, textbook parameter set chosen before seeing the data;
  - a session bootstrap interval and a one-sided p-value for the mean net R, adjusted with Holm's
    method for the number of strategies and markets tested together;
  - the two halves of the period separately, the market regimes, and random entries with the
    same exits (does the signal beat random timing?);
  - a portfolio run with the paper rules (one position at a time, 3 trades a day, the daily loss
    limit) against cash and buy-and-hold over the same days.
It also runs the comparison of docs/3.0 phase I: the 2.0 engine's rule (A) and each 3.0 module
added in turn (B to G), on the same sessions, capital, costs and limits.

Nothing here can promote a strategy to trade by itself: engine.py trades only the breakout rule,
and only when its own gates pass. A strategy is never promoted on recent profits alone.
"""
import json
import math
import os
import random
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dataqc  # noqa: E402
import quant  # noqa: E402
import strategies as ST  # noqa: E402

LAB_VERSION = "lab-3.0.0"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "site", "data")
ARCHIVE = os.environ.get("TM_ARCHIVE")
WARMUP = 10            # sessions before the first out-of-sample trade of an intraday rule
RANDOM_RUNS = int(os.environ.get("TM_RANDOM_RUNS", "100"))
SEED = 19


# ---------------------------------------------------------------- data
def load_market(market, uni):
    """{sym: {"days": [...], "daily": [(d, o, h, l, c, v)], "sector": ...}} from the engine's files,
    merged with the archive when there is one (older sessions first, newest copy of a day wins)."""
    out = {}
    items = uni["stocks"] if market == "india" else uni["crypto"]
    for it in items:
        fn = os.path.join(DATA, "bars", it["sym"].replace("&", "_") + ".json")
        if not os.path.exists(fn):
            continue
        doc = json.load(open(fn))
        days = {d["d"]: dict(d, v=d.get("v") or [0] * len(d["b"])) for d in doc["days"]}
        adir = os.path.join(ARCHIVE, market, it["sym"].replace("&", "_")) if ARCHIVE else None
        if adir and os.path.isdir(adir):
            for f in sorted(os.listdir(adir)):
                for d in json.load(open(os.path.join(adir, f))):
                    days.setdefault(d["d"], dict(d, v=d.get("v") or [0] * len(d["b"])))
        dfn = os.path.join(DATA, "daily", it["sym"].replace("&", "_") + ".json")
        daily = [tuple(x) for x in json.load(open(dfn))["rows"]] if os.path.exists(dfn) else []
        out[it["sym"]] = {"days": [days[k] for k in sorted(days)], "daily": daily, "sector": it.get("sector", "Crypto")}
    return out


def load_index(sym):
    fn = os.path.join(DATA, "daily", sym.replace("^", "_") + ".json")
    return [tuple(x) for x in json.load(open(fn))["rows"]] if os.path.exists(fn) else []


def regime(rows, before):
    rows = [x for x in rows if x[0] < before]
    if len(rows) < 60:
        return None
    c = [x[4] for x in rows]
    h = [x[2] for x in rows]
    lo = [x[3] for x in rows]
    s20, s50, s20p = sum(c[-20:]) / 20, sum(c[-50:]) / 50, sum(c[-25:-5]) / 20
    slope = s20 / s20p - 1
    trend = "up" if c[-1] > s20 > s50 and slope > 0 else "down" if c[-1] < s20 < s50 and slope < 0 else "range"
    trs = [max(h[i] - lo[i], abs(h[i] - c[i - 1]), abs(lo[i] - c[i - 1])) / c[i - 1] for i in range(1, len(c))]
    atr = [sum(trs[i - 13:i + 1]) / 14 for i in range(13, len(trs))]
    hist = atr[-250:]
    rank = sum(1 for x in hist if x <= atr[-1]) / len(hist)
    return {"trend": trend, "vol": "low" if rank < 0.3 else "high" if rank > 0.7 else "normal", "atr": atr[-1]}


# ---------------------------------------------------------------- intraday helpers (point in time within the session)
def vwap(day, i):
    num = den = 0.0
    for b, v in zip(day["b"][:i + 1], day["v"][:i + 1]):
        tp = (b[1] + b[2] + b[3]) / 3
        w = v or 1.0
        num += tp * w
        den += w
    return num / den if den else None


def rsi(closes, n=14):
    if len(closes) <= n:
        return None
    up = dn = 0.0
    for a, b in zip(closes[-n - 1:-1], closes[-n:]):
        d = b - a
        up += max(d, 0)
        dn += max(-d, 0)
    return 100.0 if dn == 0 else 100 - 100 / (1 + up / dn)


def slot_volume_median(days, k, m, lookback=20):
    vs = []
    for d in days[max(0, k - lookback):k]:
        for t, v in zip(d["t"], d["v"]):
            if t == m:
                vs.append(v)
                break
    vs.sort()
    return vs[len(vs) // 2] if vs else 0


# ---------------------------------------------------------------- the intraday library
def sig_orb(day, k, days, ctx):
    OR = ST.opening_range(day, ctx["market"])
    if not OR:
        return None
    i = ST.orb_trigger(day, ctx["market"], ctx["win_a"], ctx["win_b"], OR[0])
    return (i, {"or": OR}) if i >= 0 else None


def sig_orb_regime(day, k, days, ctx):
    mr, sr = ctx["mkt_regime"](day["d"]), ctx["sym_regime"](day["d"])
    if not mr or not sr or mr["trend"] != "up" or sr["trend"] != "up":
        return None
    return sig_orb(day, k, days, ctx)


def sig_vwap(day, k, days, ctx):
    start = ST.SESSION[ctx["market"]]["start"]
    below = 0
    for i, (m, b) in enumerate(zip(day["t"], day["b"])):
        vw = vwap(day, i)
        if m + 5 > ctx["win_b"]:
            break
        if m >= start + 45 and m + 5 >= ctx["win_a"] and below >= 6 and b[3] > vw:
            return i, {"vwap": vw}
        below = below + 1 if b[3] < vw else 0
    return None


def sig_momentum(day, k, days, ctx):
    start = ST.SESSION[ctx["market"]]["start"]
    moves = []
    for d in days[max(0, k - 20):k]:
        idx = [j for j, m in enumerate(d["t"]) if m == start + 55]
        if idx and d["b"]:
            moves.append(abs(d["b"][idx[0]][3] / d["b"][0][0] - 1))
    if len(moves) < 10:
        return None
    moves.sort()
    thr = max(0.004, moves[len(moves) // 2])
    idx = [j for j, m in enumerate(day["t"]) if m == start + 55]
    if not idx or not day["b"]:
        return None
    i = idx[0]
    return (i, {}) if day["b"][i][3] / day["b"][0][0] - 1 > thr else None


def sig_meanrev(day, k, days, ctx):
    start = ST.SESSION[ctx["market"]]["start"]
    sr = ctx["sym_regime"](day["d"])
    if not sr or not day["b"]:
        return None
    o = day["b"][0][0]
    last_m = start + (225 if ctx["market"] == "india" else 1200)
    closes = []
    for i, (m, b) in enumerate(zip(day["t"], day["b"])):
        closes.append(b[3])
        if m + 5 > min(last_m, ctx["win_b"]):
            break
        if m < start + 45 or m + 5 < ctx["win_a"]:
            continue
        rv = rsi(closes)
        if b[3] <= o * (1 - sr["atr"]) and rv is not None and rv < 25:
            return i, {"vwap": vwap(day, i)}
    return None


def sig_volume(day, k, days, ctx):
    start = ST.SESSION[ctx["market"]]["start"]
    hi = None
    for i, (m, b, v) in enumerate(zip(day["t"], day["b"], day["v"])):
        if m + 5 > ctx["win_b"]:
            break
        if hi is not None and m >= start + 30 and m + 5 >= ctx["win_a"] and b[3] > hi:
            med = slot_volume_median(days, k, m)
            if med > 0 and v >= 3 * med:
                return i, {}
        hi = b[1] if hi is None else max(hi, b[1])
    return None


def bands(closes):
    n = len(closes)
    mean = sum(closes) / n
    sd = math.sqrt(sum((x - mean) ** 2 for x in closes) / n)
    return mean, sd


def sig_squeeze(day, k, days, ctx):
    hist = []
    for d in days[max(0, k - 5):k]:
        c = [b[3] for b in d["b"]]
        for i in range(20, len(c)):
            m, sd = bands(c[i - 20:i])
            hist.append(4 * sd / m)
    if len(hist) < 100:
        return None
    hist.sort()
    lim = hist[len(hist) // 5]
    c = [b[3] for b in day["b"]]
    bw = []
    for i in range(20, len(c)):
        m, sd = bands(c[i - 20:i])
        bw.append(4 * sd / m)
        if day["t"][i] + 5 > ctx["win_b"]:
            break
        if day["t"][i] + 5 < ctx["win_a"]:
            continue
        if len(bw) >= 6 and min(bw[-6:-1]) <= lim and c[i] > m + 2 * sd:
            return i, {"band_lo": m - 2 * sd}
    return None


PCT = [("pct", 1.0), ("pct", 1.5)]
INTRADAY = [
    {"id": "orb", "version": ST.ORB_VERSION, "family": "Breakout", "signal": sig_orb, "stops": ST.STOPS, "targets": list(ST.TARGETS),
     "name": ["Opening-range breakout", "ओपनिंग-रेंज ब्रेकआउट", "Opening-range breakout"],
     "text": ["Buy when a completed 5-minute bar closes above the first 15 minutes' high, inside the entry window. "
              "Enter at the next bar's open. Stop: the range's middle or low, or 0.5, 1 or 1.5% below; target 1, 1.5 or 2R. "
              "Flat by the session's flat-by time. This is the rule the engine trades.",
              "पहले 15 मिनट के हाई के ऊपर पूरा 5-मिनट बार बंद होने पर, एंट्री विंडो में, खरीदें। अगले बार के ओपन पर एंट्री। "
              "स्टॉप: रेंज का बीच या लो, या 0.5, 1, 1.5% नीचे; टारगेट 1, 1.5 या 2R। फ्लैट-बाय समय तक बाहर। इंजन यही नियम चलाता है।",
              "Pehle 15 minute ke high ke upar poora 5-minute bar close ho to, entry window mein, kharido. Agle bar ke open par entry. "
              "Stop: range ka beech ya low, ya 0.5, 1, 1.5% neeche; target 1, 1.5 ya 2R. Flat-by time tak bahar. Engine yahi rule chalata hai."]},
    {"id": "orb_regime", "version": "orb-regime-3.0.0", "family": "Regime-conditioned", "signal": sig_orb_regime, "stops": ST.STOPS, "targets": list(ST.TARGETS),
     "name": ["Breakout in up-trends only", "सिर्फ़ अपट्रेंड में ब्रेकआउट", "Sirf uptrend mein breakout"],
     "text": ["The opening-range breakout, taken only when both the market (Nifty 50, or Bitcoin for crypto) and the stock "
              "were in an up-trend on the daily chart before the day (price above a rising 20-day average above the 50-day).",
              "ओपनिंग-रेंज ब्रेकआउट, सिर्फ़ तब जब दिन से पहले बाज़ार (Nifty 50, क्रिप्टो में Bitcoin) और शेयर दोनों डेली चार्ट पर अपट्रेंड में हों।",
              "Opening-range breakout, sirf tab jab din se pehle market (Nifty 50, crypto mein Bitcoin) aur share dono daily chart par uptrend mein hon."]},
    {"id": "vwap", "version": "vwap-3.0.0", "family": "VWAP", "signal": sig_vwap, "stops": [("sess_low", None)] + PCT, "targets": [1.0, 1.5, 2.0],
     "name": ["VWAP reclaim", "VWAP वापसी", "VWAP reclaim"],
     "text": ["After the first 45 minutes, buy when a bar closes back above the session's volume-weighted average price "
              "after at least six bars below it. Stop at the session low so far, or 1 or 1.5% below; target 1, 1.5 or 2R.",
              "पहले 45 मिनट के बाद, कम से कम छह बार VWAP के नीचे रहने के बाद बार VWAP के ऊपर बंद हो तो खरीदें। स्टॉप: सत्र का अब तक का लो, या 1, 1.5%; टारगेट 1, 1.5, 2R।",
              "Pehle 45 minute ke baad, kam se kam chhe bar VWAP ke neeche rehne ke baad bar VWAP ke upar close ho to kharido. Stop: session ka ab tak ka low, ya 1, 1.5%; target 1, 1.5, 2R."]},
    {"id": "momentum", "version": "mom-3.0.0", "family": "Momentum", "signal": sig_momentum, "stops": [("sess_low", None)] + PCT, "targets": [1.5, 2.0],
     "name": ["First-hour momentum", "पहले घंटे का मोमेंटम", "Pehle ghante ka momentum"],
     "text": ["If the first hour gained more than its usual size (the median of the last 20 sessions, at least 0.4%), "
              "buy at the next bar. Stop at the session low or 1 or 1.5% below; target 1.5 or 2R.",
              "अगर पहले घंटे की बढ़त सामान्य (पिछले 20 सत्रों का मीडियन, कम से कम 0.4%) से ज़्यादा हो, तो अगले बार पर खरीदें।",
              "Agar pehle ghante ki badhat normal (pichhle 20 sessions ka median, kam se kam 0.4%) se zyada ho, to agle bar par kharido."]},
    {"id": "meanrev", "version": "mr-3.0.0", "family": "Mean reversion", "signal": sig_meanrev, "stops": PCT, "targets": ["vwap", 1.0],
     "name": ["Intraday pullback to VWAP", "VWAP तक इंट्राडे वापसी", "Intraday pullback to VWAP"],
     "text": ["Buy when the price has fallen more than one day's average true range below the open and the 5-minute RSI is under 25, "
              "before the middle of the session. Target: back to VWAP, or 1R. Stop 1 or 1.5% below.",
              "जब भाव ओपन से एक दिन की औसत रेंज से ज़्यादा गिर जाए और 5-मिनट RSI 25 से कम हो, तो खरीदें। टारगेट: VWAP तक वापसी, या 1R।",
              "Jab bhav open se ek din ki average range se zyada gir jaaye aur 5-minute RSI 25 se kam ho, to kharido. Target: VWAP tak wapsi, ya 1R."]},
    {"id": "volume", "version": "volbo-3.0.0", "family": "Volume breakout", "signal": sig_volume, "stops": [("sess_low", None)] + PCT, "targets": [1.5, 2.0],
     "name": ["Volume breakout", "वॉल्यूम ब्रेकआउट", "Volume breakout"],
     "text": ["Buy when a bar closes above the session high on at least three times its usual volume for that time of day. "
              "Stop at the session low or 1 or 1.5% below; target 1.5 or 2R.",
              "जब कोई बार उस समय के सामान्य वॉल्यूम के तीन गुना पर सत्र के हाई के ऊपर बंद हो, तो खरीदें।",
              "Jab koi bar us samay ke normal volume ke teen guna par session ke high ke upar close ho, to kharido."]},
    {"id": "squeeze", "version": "sqz-3.0.0", "family": "Volatility compression", "signal": sig_squeeze, "stops": [("band_lo", None)] + PCT, "targets": [1.5, 2.0],
     "name": ["Squeeze breakout", "स्क्वीज़ ब्रेकआउट", "Squeeze breakout"],
     "text": ["When the 20-bar Bollinger bands narrow below the lowest fifth of recent sessions and a bar then closes above the "
              "upper band, buy at the next bar. Stop at the lower band or 1 or 1.5% below; target 1.5 or 2R.",
              "जब 20-बार बोलिंजर बैंड हाल के सत्रों के सबसे निचले पाँचवें हिस्से से कम सिकुड़ें और फिर बार ऊपरी बैंड के ऊपर बंद हो, तो खरीदें।",
              "Jab 20-bar Bollinger bands haal ke sessions ke sabse neeche paanchve hisse se kam sikudein aur phir bar upar wale band ke upar close ho, to kharido."]},
]


def vkey(stop, target):
    sk, sv = stop
    return "%s%s:%s" % (sk, "" if sv is None else "%g" % sv, target if isinstance(target, str) else "%gR" % target)


def stop_level(stop, ref, info, day, i):
    sk, sv = stop
    if sk == "or_mid":
        return (info["or"][0] + info["or"][1]) / 2
    if sk == "or_low":
        return info["or"][1]
    if sk == "sess_low":
        return min(b[2] for b in day["b"][:i + 1])
    if sk == "band_lo":
        return info["band_lo"]
    return ref * (1 - sv / 100.0)


def run_intraday(strat, days, market, rules, tick_fn, ctx, step=None, entry_override=None):
    """One row per session: {"d", "fired", "res": {key: {...}}}. Entry at the next bar's open after
    the signal bar (entry_override(day, k, i) can move it, for the random-entry baseline)."""
    win_a, win_b, until = ST.tmin(rules["no_entries_before"]), ST.tmin(rules["no_entries_after"]), ST.tmin(rules["flat_by"])
    c = dict(ctx, market=market, win_a=win_a, win_b=win_b)
    out = []
    for k, day in enumerate(days):
        row = {"d": day["d"], "fired": False, "res": {}}
        out.append(row)
        if not ST.complete(day, market):
            continue
        sig = strat["signal"](day, k, days, c)
        if not sig:
            continue
        i, info = sig
        if entry_override:
            i = entry_override(day, k, i)
            if i is None:
                continue
        if i + 1 >= len(day["b"]) or day["t"][i + 1] != day["t"][i] + 5 or day["t"][i + 1] + 5 > until:
            continue
        ref = day["b"][i + 1][0]
        tick = tick_fn(ref)
        liq = {"avg5m_value": ST.liquidity(days, k)}
        row.update(fired=True, sig_t=day["t"][i] + 5, k=k)
        for stp in strat["stops"]:
            for tg in strat["targets"]:
                v = eval_variant(market, rules, day, days, k, i, stp, tg, info, tick, liq, until, step)
                if v:
                    row["res"][vkey(stp, tg)] = v
    return out


def eval_variant(market, rules, day, days, k, i, stp, tg, info, tick, liq, until, step=None):
    """One variant of a signal at bar i: entry at bar i+1's open, exits by CALC_SPEC section 2."""
    ref = day["b"][i + 1][0]
    if stp[0].startswith("or") and "or" not in info:
        return None
    if stp[0] == "band_lo" and "band_lo" not in info:
        stp = ("pct", 1.0)
    raw = stop_level(stp, ref, info, day, i)
    if raw is None:
        return None
    stop = quant.to_tick(raw, tick, "down")
    if not stop < ref or ref - stop < quant.GATES["min_ticks"] * tick:
        return None
    if tg == "vwap":
        vw = info.get("vwap")
        if not vw or vw - ref < quant.GATES["min_ticks"] * tick:
            return None
        target = quant.to_tick(vw, tick, "near")
    else:
        target = quant.to_tick(ref + tg * (ref - stop), tick, "near")
        if target - ref < quant.GATES["min_ticks"] * tick:
            return None
    qty = ST.qty_for(market, rules, ref, stop, step)
    if not qty > 0:
        return None
    kind, j, bar_open, close = ST.walk_exit(day, i + 1, until, stop, target)
    level = stop if kind == "stop" else target if kind == "target" else None
    tn = quant.trade_net(market, qty, ref, stop, kind, level, bar_open, close, liq, tick)
    flat = quant.trade_net(market, qty, ref, stop, "time", None, None, ref, liq, tick)
    return {"kind": kind, "rn": tn["r_net"], "rg": tn["r_gross"], "net": tn["net"], "entry_t": day["t"][i + 1],
            "exit_t": day["t"][j] + 5 if j is not None else until, "cost_r": -flat["r_net"], "capital": qty * tn["entry_fill"]}


def random_baseline(strat, data, trades, market, rules, tick_fn, runs, seed=SEED):
    """Mean net R of the same trades with the entry moved to a random bar of the entry window, same
    variant, same exits and costs; one mean per run."""
    win_a, win_b, until = ST.tmin(rules["no_entries_before"]), ST.tmin(rules["no_entries_after"]), ST.tmin(rules["flat_by"])
    spec = {vkey(a, b): (a, b) for a in strat["stops"] for b in strat["targets"]}
    rng = random.Random(seed)
    prepared = []
    for t in trades:
        days = data[t["sym"]]["days"]
        day = days[t["k"]]
        idx = [j for j, m in enumerate(day["t"]) if m + 5 >= win_a and m + 5 <= win_b and j + 1 < len(day["t"])
               and day["t"][j + 1] == m + 5 and day["t"][j + 1] + 5 <= until]
        if idx and t["key"] in spec:
            prepared.append((t, days, day, idx, ST.opening_range(day, market), {"avg5m_value": ST.liquidity(days, t["k"])}))
    means = []
    for _ in range(runs):
        tot = n = 0
        for t, days, day, idx, OR, liq in prepared:
            i = rng.choice(idx)
            info = {"vwap": vwap(day, i)}
            if OR:
                info["or"] = OR
            ref = day["b"][i + 1][0]
            v = eval_variant(market, rules, day, days, t["k"], i, spec[t["key"]][0], spec[t["key"]][1], info, tick_fn(t["sym"])(ref), liq, until)
            if v:
                tot += v["rn"]
                n += 1
        if n:
            means.append(tot / n)
    return means


def as_tuples(rows):
    """The (kind, r_net, r_gross) shape of strategies.orb_sessions, for walk-forward selection."""
    return [{"d": r["d"], "fired": r["fired"], "res": {k: (v["kind"], v["rn"], v["rg"]) for k, v in r["res"].items()}} for r in rows]


def wf(rows_by_sym, gross=False, embargo=ST.EMBARGO, min_train=ST.MIN_TRAIN, first=WARMUP, net_positive_only=False, max_cost_r=None):
    """Walk-forward over generic rows of every symbol of a market, the variant chosen pooled (see
    strategies.walk_forward_pooled). gross=True ranks variants on gross R (the 2.0 way).
    Returns {sym: [trade]}."""
    filt = {sym: [{"d": r["d"], "fired": r["fired"], "res": {k: v for k, v in r["res"].items() if max_cost_r is None or v["cost_r"] <= max_cost_r}}
                  for r in rows] for sym, rows in rows_by_sym.items()}
    res, _ = ST.walk_forward_pooled(filt, embargo=embargo, min_train=min_train, first=first,
                                    val=(lambda v: v["rg"]) if gross else (lambda v: v["rn"]), net_positive_only=net_positive_only)
    out = {}
    for sym, trades in res.items():
        out[sym] = [{"d": t["d"], "k": t["k"], "sym": sym, "key": t["key"], "kind": t["res"]["kind"], "r_net": t["res"]["rn"],
                     "r_gross": t["res"]["rg"], "net": t["res"]["net"], "entry_t": t["res"]["entry_t"], "exit_t": t["res"]["exit_t"],
                     "capital": t["res"]["capital"], "train_mean": t["train_mean"]} for t in trades]
    return out


# ---------------------------------------------------------------- daily (swing) library
def atr_at(rows, i, n=14):
    if i < n + 1:
        return None
    trs = [max(rows[j][2] - rows[j][3], abs(rows[j][2] - rows[j - 1][4]), abs(rows[j][3] - rows[j - 1][4])) for j in range(i - n + 1, i + 1)]
    return sum(trs) / n


def sma(rows, i, n):
    return sum(x[4] for x in rows[i - n + 1:i + 1]) / n if i >= n - 1 else None


def swing(rows, market, rules, tick_fn, entry_fn, exit_fn, max_hold=20, product="delivery"):
    """Daily-bar long trades: the signal on day i's close, entry at day i+1's open, a stop at
    2 x ATR below the entry (1R), exit by exit_fn on a close (filled at the next open), the stop
    (with gaps), or after max_hold sessions. Charges: NSE delivery, or crypto spot."""
    out = []
    i = 60
    while i < len(rows) - 1:
        if not entry_fn(rows, i):
            i += 1
            continue
        a = atr_at(rows, i)
        ref = rows[i + 1][1]
        if not a or not ref:
            i += 1
            continue
        tick = tick_fn(ref)
        stop = quant.to_tick(ref - 2 * a, tick, "down")
        if not stop < ref:
            i += 1
            continue
        qty = ST.qty_for(market, rules, ref, stop)
        if not qty > 0:
            i += 1
            continue
        e_fill = quant.market_fill(market, "buy", qty, ref)
        kind, x_ref, j = None, None, None
        for j in range(i + 1, min(len(rows), i + 1 + max_hold)):
            o, h, lo, c = rows[j][1:5]
            if lo <= stop:
                kind, x_ref = "stop", min(stop, o) if j > i + 1 else stop
                break
            if j + 1 < len(rows) and exit_fn(rows, j, i):
                kind, x_ref = "exit", rows[j + 1][1]
                j += 1
                break
        if kind is None:
            if j is None or j + 1 >= len(rows):
                break                                       # still open at the end of the data: not counted
            kind, x_ref = "time", rows[j + 1][1]
            j += 1
        x_fill = quant.market_fill(market, "sell", qty, x_ref)
        prod = product if market == "india" else "intraday"
        costs = quant.fill_costs(market, "buy", qty, e_fill, prod) + quant.fill_costs(market, "sell", qty, x_fill, prod)
        gross = (x_fill - e_fill) * qty
        risk = qty * (ref - stop)
        out.append({"d": rows[i + 1][0], "exit_d": rows[j][0], "kind": kind, "r_net": (gross - costs) / risk, "r_gross": gross / risk,
                    "net": gross - costs, "capital": qty * e_fill, "hold": j - (i + 1)})
        i = j + 1
    return out


DAILY = [
    {"id": "trend", "version": "dtrend-3.0.0", "family": "Trend", "max_hold": 30,
     "entry": lambda R, i: sma(R, i, 50) and R[i][4] > sma(R, i, 20) > sma(R, i, 50) and R[i - 1][4] <= sma(R, i - 1, 20),
     "exit": lambda R, j, i0: R[j][4] < sma(R, j, 20),
     "name": ["Daily trend following", "डेली ट्रेंड फ़ॉलोइंग", "Daily trend following"],
     "text": ["Swing trade on daily bars: buy at the next open when the close crosses above the 20-day average while the 20-day is above "
              "the 50-day. Stop 2 ATR below; sell at the next open after a close below the 20-day average, or after 30 sessions. "
              "Delivery charges on NSE.",
              "डेली बार पर स्विंग: 20-दिन औसत 50-दिन से ऊपर हो और क्लोज़ 20-दिन औसत को पार करे तो अगले ओपन पर खरीदें। स्टॉप 2 ATR; 20-दिन औसत के नीचे क्लोज़ पर बेचें।",
              "Daily bars par swing: 20-day average 50-day se upar ho aur close 20-day average cross kare to agle open par kharido. Stop 2 ATR; 20-day average ke neeche close par becho."]},
    {"id": "breakout20", "version": "srbo-3.0.0", "family": "Support and resistance", "max_hold": 30,
     "entry": lambda R, i: i >= 21 and R[i][4] > max(x[2] for x in R[i - 20:i]),
     "exit": lambda R, j, i0: j >= 11 and R[j][4] < min(x[3] for x in R[j - 10:j]),
     "name": ["20-day high breakout", "20-दिन हाई ब्रेकआउट", "20-day high breakout"],
     "text": ["Buy at the next open after a close above the highest high of the last 20 sessions (a resistance level). Stop 2 ATR below; "
              "sell after a close below the lowest low of the last 10 sessions, or after 30 sessions.",
              "पिछले 20 सत्रों के सबसे ऊँचे हाई के ऊपर क्लोज़ के बाद अगले ओपन पर खरीदें। स्टॉप 2 ATR; 10 सत्रों के सबसे निचले लो के नीचे क्लोज़ पर बेचें।",
              "Pichhle 20 sessions ke sabse oonche high ke upar close ke baad agle open par kharido. Stop 2 ATR; 10 sessions ke sabse neeche low ke neeche close par becho."]},
]


def relative_strength(all_rows, market, rules, tick_fn, top=3, hold=5, lookback=63):
    """Every `hold` sessions, buy the `top` symbols with the best return over the last `lookback`
    sessions (to the previous close), hold `hold` sessions, stop 2 ATR below."""
    dates = sorted({x[0] for rows in all_rows.values() for x in rows})
    pos = {s: {x[0]: i for i, x in enumerate(rows)} for s, rows in all_rows.items()}
    out = []
    for di in range(lookback + 20, len(dates) - hold - 1, hold):
        d = dates[di]
        ranked = []
        for s, rows in all_rows.items():
            i = pos[s].get(d)
            if i is None or i < lookback + 15 or i + hold + 1 >= len(rows):
                continue
            ranked.append((rows[i][4] / rows[i - lookback][4] - 1, s, i))
        ranked.sort(reverse=True)
        for _, s, i in ranked[:top]:
            rows = all_rows[s]
            a = atr_at(rows, i)
            ref = rows[i + 1][1]
            if not a or not ref:
                continue
            tick = tick_fn(ref)
            stop = quant.to_tick(ref - 2 * a, tick, "down")
            qty = ST.qty_for(market, rules, ref, stop)
            if not (stop < ref and qty > 0):
                continue
            e_fill = quant.market_fill(market, "buy", qty, ref)
            kind, x_ref, jj = "time", None, None
            for j in range(i + 1, i + 1 + hold):
                if rows[j][3] <= stop:
                    kind, x_ref, jj = "stop", (min(stop, rows[j][1]) if j > i + 1 else stop), j
                    break
            if x_ref is None:
                jj = i + 1 + hold
                x_ref = rows[jj][1]
            x_fill = quant.market_fill(market, "sell", qty, x_ref)
            prod = "delivery" if market == "india" else "intraday"
            costs = quant.fill_costs(market, "buy", qty, e_fill, prod) + quant.fill_costs(market, "sell", qty, x_fill, prod)
            gross = (x_fill - e_fill) * qty
            risk = qty * (ref - stop)
            out.append({"d": rows[i + 1][0], "exit_d": rows[jj][0], "sym": s, "kind": kind, "r_net": (gross - costs) / risk,
                        "r_gross": gross / risk, "net": gross - costs, "capital": qty * e_fill})
    return out


RS = {"id": "rs", "version": "rs-3.0.0", "family": "Relative strength",
      "name": ["Relative-strength rotation", "रिलेटिव-स्ट्रेंथ रोटेशन", "Relative-strength rotation"],
      "text": ["Every 5 sessions, buy the 3 symbols with the best return over the last 63 sessions (to the previous close) at the next open, "
               "and sell them 5 sessions later. Stop 2 ATR below. Delivery charges on NSE.",
               "हर 5 सत्र में, पिछले 63 सत्रों में सबसे अच्छे रिटर्न वाले 3 सिंबल अगले ओपन पर खरीदें और 5 सत्र बाद बेचें।",
               "Har 5 session mein, pichhle 63 sessions mein sabse achhe return wale 3 symbol agle open par kharido aur 5 session baad becho."]}


# ---------------------------------------------------------------- statistics
def evidence(trades, dates, n_boot=2000):
    if not trades:
        return {"n": 0}
    sm = ST.summarize(trades)
    bs = quant.stationary_bootstrap_mean(ST.by_session(trades, dates), n_boot=n_boot, alpha=0.10)
    # one-sided p-value: the share of resampled means at or below zero (resampling recentred on zero
    # would be the textbook form; the percentile form is used and labelled approximate)
    groups = ST.by_session(trades, dates)
    rnd = quant.rng32(SEED + 7)
    m = len(groups)
    sums = [sum(g) for g in groups]
    cnts = [len(g) for g in groups]
    le = tot = 0
    for _ in range(n_boot):
        s = c = 0.0
        i = int(rnd() * m)
        for _ in range(m):
            s += sums[i]
            c += cnts[i]
            i = int(rnd() * m) if rnd() < 1 / 3 else (i + 1) % m
        if c:
            tot += 1
            le += (s / c) <= 0
    srt = sorted(trades, key=lambda x: x["d"])
    half = len(srt) // 2
    first = [x["r_net"] for x in srt[:half]]
    second = [x["r_net"] for x in srt[half:]]
    gross = sum(x["r_gross"] for x in trades) / len(trades)
    return {"n": sm["n"], "mean": sm["mean"], "gross_mean": gross, "median": sm["median"], "win_rate": sm["win_rate"], "pf": sm["pf"],
            "es": sm["es"], "max_dd_r": sm["max_dd"], "tf": sm["tf"], "sf": sm["sf"], "ci90": [bs["lo"], bs["hi"]],
            "lower90": bs["lower_one_sided"], "p": le / tot if tot else None,
            "halves": [sum(first) / len(first) if first else None, sum(second) / len(second) if second else None],
            "sessions": bs["sessions"]}


def holm(pvals):
    """Holm's step-down adjustment. pvals: {key: p}. Returns {key: adjusted p}."""
    items = sorted((p, k) for k, p in pvals.items() if p is not None)
    m = len(items)
    adj, run = {}, 0.0
    for rank, (p, k) in enumerate(items):
        run = max(run, min(1.0, (m - rank) * p))
        adj[k] = run
    return adj


def status_of(ev, adj_p):
    if not ev.get("n"):
        return "no trades", "The rule never fired on complete sessions in this data."
    if ev["n"] < quant.GATES["min_pooled_trades"]:
        return "insufficient evidence", "%d trades; at least %d are needed before any conclusion." % (ev["n"], quant.GATES["min_pooled_trades"])
    if ev["mean"] <= 0:
        return "rejected", "Loses %.3fR per trade on average after costs, out of sample." % ev["mean"]
    if ev["lower90"] > 0 and adj_p is not None and adj_p < 0.10 and all(h is not None and h > 0 for h in ev["halves"]):
        return "candidate", "Positive after costs in both halves; 90%% lower bound %+.3fR; adjusted p %.3f. Needs forward paper results before it could trade." % (ev["lower90"], adj_p)
    return "inconclusive", "Average %+.3fR after costs, but the interval includes zero or the result is not stable across the two halves." % ev["mean"]


# ---------------------------------------------------------------- portfolio with the paper rules
def portfolio(trades, rules, capital):
    """Take trades in time order with one position at a time, at most max_trades_per_day a day and
    stop for the day once the daily loss limit is hit. Returns the taken trades and the equity path."""
    by_day = {}
    for t in trades:
        by_day.setdefault(t["d"], []).append(t)
    eq, peak, dd = capital, capital, 0.0
    taken, curve = [], []
    for d in sorted(by_day):
        free_at, n, pnl = -1, 0, 0.0
        for t in sorted(by_day[d], key=lambda x: (x.get("entry_t", 0), x.get("sym", ""))):
            if n >= int(rules["max_trades_per_day"]) or -pnl >= float(rules["max_daily_loss_usd"]):
                break
            if t.get("entry_t", 0) < free_at or t["capital"] > eq * 0.9:
                continue
            eq += t["net"]
            pnl += t["net"]
            n += 1
            free_at = t.get("exit_t", 10 ** 9)
            taken.append(t)
            peak = max(peak, eq)
            dd = max(dd, peak - eq)
        curve.append([d, round(eq, 2)])
    return {"trades": len(taken), "net": round(eq - capital, 2), "return_pct": round((eq / capital - 1) * 100, 3),
            "max_dd_pct": round(dd / capital * 100, 3), "curve": curve[-120:]}


def buy_and_hold(data, first, last, market):
    """Equal weight in every symbol from the first session's open to the last session's close,
    with one buy and one sell each (delivery charges on NSE)."""
    rets = []
    for s, d in data.items():
        days = [x for x in d["days"] if first <= x["d"] <= last and x["b"]]
        if len(days) < 2:
            continue
        o, c = days[0]["b"][0][0], days[-1]["b"][-1][3]
        e = quant.market_fill(market, "buy", 1, o)
        x = quant.market_fill(market, "sell", 1, c)
        prod = "delivery" if market == "india" else "intraday"
        value = 10000.0
        q = value / e
        costs = quant.fill_costs(market, "buy", q, e, prod) + quant.fill_costs(market, "sell", q, x, prod)
        rets.append(((x - e) * q - costs) / value)
    return round(sum(rets) / len(rets) * 100, 3) if rets else None


# ---------------------------------------------------------------- the phase I comparison (A to G)
def ablation(data, market, rules, tick_fn, mkt_rows, capital):
    """The breakout family, on the same sessions, capital, costs and limits:
    A  2.0's rule: enter at the start of the entry window, variant chosen on gross results,
       trade whenever the chosen variant's gross training average is positive
    B  A, choosing and gating on results after costs, and skipping friction above 0.25R
    C  B, on data that passed the checks (sessions with gaps in the range or the first hour skipped)
    D  C, trading only in market regimes whose own training record after costs is positive
    E  D, with the breakout trigger as the entry (the rule executed is the rule tested) and a
       one-session embargo in the walk-forward choice
    F  E, also requiring a positive pooled walk-forward record for the market (lower bound > 0)
    G  the complete 3.0 engine: F plus the symbol's own record (8+ trades, positive) and the
       Time Machine's net expected value (approximated here by the training mean, see the note)
    Every trade is out of sample: chosen only from sessions before the one traded."""
    win_a = ST.tmin(rules["no_entries_before"])
    timed = {"id": "timed", "signal": lambda day, k, days, c: next(((i, {"or": ST.opening_range(day, market)}) for i, m in enumerate(day["t"]) if m + 5 >= win_a), None)
             if ST.opening_range(day, market) else None, "stops": ST.STOPS, "targets": list(ST.TARGETS)}
    regime_of = {}
    res = {}
    rows_timed, rows_orb = {}, {}
    for s, d in data.items():
        ctx = {"mkt_regime": lambda x: None, "sym_regime": lambda x: None}
        rows_timed[s] = run_intraday(timed, d["days"], market, rules, tick_fn(s), ctx)
        rows_orb[s] = run_intraday(INTRADAY[0], d["days"], market, rules, tick_fn(s), ctx)
    for s in data:
        for r in rows_orb[s]:
            if r["d"] not in regime_of:
                g = regime(mkt_rows, r["d"])
                regime_of[r["d"]] = g["trend"] if g else None
    dates = sorted({r["d"] for s in data for r in rows_orb[s]})

    spike_days = {}
    for s, d in data.items():
        rep = {"issues": []}
        dataqc.spikes(d["days"], rep)
        spike_days[s] = set(rep.get("spike_days", []))

    def clean(rows, s):
        """Skip sessions with a one-bar spike that reverted (a likely bad tick): 2.0 used them."""
        return [r if r["d"] not in spike_days[s] else dict(r, fired=False, res={}) for r in rows]

    gate_cache = {}

    def pooled_gate(trades_by_sym, upto_date):
        if upto_date in gate_cache:
            return gate_cache[upto_date]
        gate_cache[upto_date] = _pooled(trades_by_sym, upto_date)
        return gate_cache[upto_date]

    def _pooled(trades_by_sym, upto_date):
        tr = [t for v in trades_by_sym.values() for t in v if t["d"] < upto_date]
        if len(tr) < quant.GATES["min_pooled_trades"]:
            return False
        bs = quant.stationary_bootstrap_mean(ST.by_session(tr, [d for d in dates if d < upto_date]), n_boot=300)
        return (bs.get("lower_one_sided") or -1) > 0

    def collect(rows_by_sym, **kw):
        return wf(rows_by_sym, **kw)

    A = collect(rows_timed, gross=True, embargo=0, net_positive_only=True)
    B = collect(rows_timed, embargo=0, net_positive_only=True, max_cost_r=quant.GATES["max_cost_r"])
    C = collect({s: clean(r, s) for s, r in rows_timed.items()}, embargo=0, net_positive_only=True, max_cost_r=quant.GATES["max_cost_r"])

    def regime_filter(tr_by_sym):
        out = {}
        for s, tr in tr_by_sym.items():
            keep = []
            for t in tr:
                g = regime_of.get(t["d"])
                hist = [x["r_net"] for v in tr_by_sym.values() for x in v if x["d"] < t["d"] and regime_of.get(x["d"]) == g]
                if g and len(hist) >= 20 and sum(hist) / len(hist) > 0:
                    keep.append(t)
            out[s] = keep
        return out
    D = regime_filter(C)
    E_all = collect({s: clean(r, s) for s, r in rows_orb.items()}, embargo=1, net_positive_only=True, max_cost_r=quant.GATES["max_cost_r"])
    E = regime_filter(E_all)
    # F and G need the pooled record known before each day: computed from E_all's own earlier trades
    F = {s: [t for t in tr if pooled_gate(E_all, t["d"])] for s, tr in E.items()}
    G = {}
    for s, tr in F.items():
        keep = []
        for t in tr:
            own = [x["r_net"] for x in E_all[s] if x["d"] < t["d"]]
            if len(own) >= quant.GATES["min_oos_trades"] and sum(own) / len(own) > 0 and (t["train_mean"] or 0) > 0:
                keep.append(t)
        G[s] = keep
    labels = {"A": "2.0 rule (gross choice, timed entry)", "B": "+ net-of-cost choice and friction limit", "C": "+ data checks",
              "D": "+ regime filter", "E": "+ breakout trigger entry and embargo", "F": "+ pooled walk-forward gate",
              "G": "complete 3.0 engine gates"}
    for k, tb in (("A", A), ("B", B), ("C", C), ("D", D), ("E", E), ("F", F), ("G", G)):
        tr = [t for v in tb.values() for t in v]
        ev = evidence(tr, dates, n_boot=1000) if tr else {"n": 0}
        pf = portfolio(tr, rules, capital)
        res[k] = {"label": labels[k], "trades": len(tr), "mean": ev.get("mean"), "gross_mean": ev.get("gross_mean"), "ci90": ev.get("ci90"),
                  "win_rate": ev.get("win_rate"), "portfolio": {k2: v for k2, v in pf.items() if k2 != "curve"}}
    first = dates[WARMUP] if len(dates) > WARMUP else None
    return {"rows": res, "first": first, "last": dates[-1] if dates else None,
            "note": "G uses the training mean in place of a full Time Machine run for every past trade; the engine runs the Time Machine live."}


# ---------------------------------------------------------------- main
STATE = os.environ.get("TM_STATE") or os.path.join(ROOT, "state")


def education_cutoff():
    """The last Indian session scripts/education.py left in the data, or a far date when it has not run."""
    try:
        with open(os.path.join(DATA, "engine.json")) as fh:
            return (json.load(fh).get("education") or {}).get("cutoff") or "9999"
    except (OSError, ValueError):
        return "9999"


def main():
    t0 = time.time()
    if "--if-older" in sys.argv:
        age = float(sys.argv[sys.argv.index("--if-older") + 1])
        kept = os.path.join(STATE, "lab.json")
        if os.path.exists(kept):
            doc = json.load(open(kept))
            last = ((doc.get("markets") or {}).get("india") or {}).get("last") or ""
            # a result that saw Indian prices newer than the education cut is never reused
            if time.time() - doc.get("built_at", 0) < age and last <= education_cutoff():
                os.makedirs(DATA, exist_ok=True)
                with open(os.path.join(DATA, "lab.json"), "w") as fh:
                    json.dump(doc, fh, separators=(",", ":"))
                print("lab.json is %.1f hours old: kept" % ((time.time() - doc["built_at"]) / 3600))
                return 0
    uni = json.load(open(os.path.join(ROOT, "scripts", "universe.json")))
    rules = {m: json.load(open(os.path.join(ROOT, "trader-budget", "config.%s.example.json" % m))) for m in ("india", "crypto")}
    lab = {"version": LAB_VERSION, "calc": quant.VERSION, "built_at": int(time.time()), "markets": {}, "strategies": [], "tests": 0}
    pvals = {}
    rows_out = {}
    for market in ("india", "crypto"):
        data = load_market(market, uni)
        if not data:
            continue
        mkt_rows = load_index("^NSEI") if market == "india" else (data.get("BTC") or {}).get("daily", [])
        tick_fn = lambda s, m=market: (lambda p: quant.nse_tick(p)) if m == "india" else (lambda p: quant.tick_for("crypto", p))
        all_dates = sorted({d["d"] for v in data.values() for d in v["days"]})
        lab["markets"][market] = {"symbols": len(data), "sessions": len(all_dates), "first": all_dates[0] if all_dates else None,
                                  "last": all_dates[-1] if all_dates else None,
                                  "daily_first": min((v["daily"][0][0] for v in data.values() if v["daily"]), default=None),
                                  "capital": float(rules[market]["budget"])}
        mreg = {}
        for strat in INTRADAY:
            trades = []
            rnd_means = []
            rows_by = {}
            for s, d in data.items():
                sreg = {}
                ctx = {"mkt_regime": lambda x: mreg.setdefault(x, regime(mkt_rows, x)),
                       "sym_regime": lambda x, rows=d["daily"]: sreg.setdefault(x, regime(rows, x))}
                rows_by[s] = run_intraday(strat, d["days"], market, rules[market], tick_fn(s), ctx)
            for s, tr in wf(rows_by).items():
                for t in tr:
                    g = mreg.setdefault(t["d"], regime(mkt_rows, t["d"]))
                    t["trend"], t["vol"] = (g["trend"], g["vol"]) if g else (None, None)
                trades += tr
            ev = evidence(trades, all_dates)
            if ev.get("n") and RANDOM_RUNS:
                rnd_means = random_baseline(strat, data, trades, market, rules[market], tick_fn, RANDOM_RUNS)
            by_reg = {}
            for t in trades:
                for dim in ("trend", "vol"):
                    by_reg.setdefault("%s:%s" % (dim, t.get(dim)), []).append(t["r_net"])
            pf = portfolio(trades, rules[market], float(rules[market]["budget"]))
            key = "%s:%s" % (strat["id"], market)
            pvals[key] = ev.get("p")
            rows_out[key] = {"id": strat["id"], "market": market, "evidence": ev,
                             "random": {"runs": len(rnd_means), "mean": sum(rnd_means) / len(rnd_means) if rnd_means else None,
                                        "percentile": (sum(1 for x in rnd_means if x < ev["mean"]) / len(rnd_means)) if rnd_means and ev.get("n") else None},
                             "by_regime": {k: {"n": len(v), "mean": sum(v) / len(v)} for k, v in sorted(by_reg.items())},
                             "portfolio": pf, "chosen": sorted({t["key"] for t in trades})[:12]}
        for strat in DAILY:
            trades = []
            for s, d in data.items():
                for t in swing(d["daily"], market, rules[market], tick_fn(s), strat["entry"], strat["exit"], strat["max_hold"]):
                    t["sym"] = s
                    g = regime(mkt_rows, t["d"])
                    t["trend"], t["vol"] = (g["trend"], g["vol"]) if g else (None, None)
                    t["entry_t"] = 0
                    trades.append(t)
            ddates = sorted({x[0] for v in data.values() for x in v["daily"]})
            ev = evidence(trades, ddates)
            key = "%s:%s" % (strat["id"], market)
            pvals[key] = ev.get("p")
            by_reg = {}
            for t in trades:
                for dim in ("trend", "vol"):
                    by_reg.setdefault("%s:%s" % (dim, t.get(dim)), []).append(t["r_net"])
            rows_out[key] = {"id": strat["id"], "market": market, "evidence": ev, "random": None,
                             "by_regime": {k: {"n": len(v), "mean": sum(v) / len(v)} for k, v in sorted(by_reg.items())},
                             "portfolio": portfolio(trades, dict(rules[market], max_trades_per_day=1), float(rules[market]["budget"])), "chosen": []}
        tr = relative_strength({s: d["daily"] for s, d in data.items() if len(d["daily"]) > 100}, market, rules[market],
                               (lambda p: quant.nse_tick(p)) if market == "india" else (lambda p: quant.tick_for("crypto", p)))
        for t in tr:
            t["entry_t"] = 0
        ddates = sorted({x[0] for v in data.values() for x in v["daily"]})
        ev = evidence(tr, ddates)
        key = "rs:%s" % market
        pvals[key] = ev.get("p")
        rows_out[key] = {"id": "rs", "market": market, "evidence": ev, "random": None, "by_regime": {},
                         "portfolio": portfolio(tr, dict(rules[market], max_trades_per_day=3), float(rules[market]["budget"])), "chosen": []}
        first = all_dates[WARMUP] if len(all_dates) > WARMUP else all_dates[0]
        lab["markets"][market]["buy_and_hold_pct"] = buy_and_hold(data, first, all_dates[-1], market)
        lab["markets"][market]["test_first"] = first
        lab["markets"][market]["ablation"] = ablation(data, market, rules[market], tick_fn, mkt_rows, float(rules[market]["budget"]))
        print("[%5.1fs] %s done" % (time.time() - t0, market), flush=True)
    adj = holm(pvals)
    lab["tests"] = len(pvals)
    for strat in INTRADAY + DAILY + [RS]:
        entry = {"id": strat["id"], "version": strat["version"], "family": strat["family"], "name": strat["name"], "text": strat["text"],
                 "horizon": "intraday" if strat in INTRADAY else "swing", "markets": {}}
        for market in ("india", "crypto"):
            key = "%s:%s" % (strat["id"], market)
            if key not in rows_out:
                continue
            ro = rows_out[key]
            ev = ro["evidence"]
            st, why = status_of(ev, adj.get(key))
            ro.update(adj_p=adj.get(key), status=st, why=why)
            entry["markets"][market] = ro
        lab["strategies"].append(entry)
    for market in ("india", "crypto"):
        cands = [s for s in lab["strategies"] if (s["markets"].get(market) or {}).get("status") == "candidate"]
        lab["markets"].setdefault(market, {})["champion"] = {
            "id": "cash", "text": "Stay in cash: no strategy has positive, stable, multiple-testing-adjusted evidence after costs."} if not cands else {
            "id": "cash", "text": "Stay in cash for now: %s passed the research tests and needs forward paper results before it can trade." % ", ".join(c["name"][0] for c in cands),
            "challengers": [c["id"] for c in cands]}
    lab["seconds"] = round(time.time() - t0, 1)
    lab["method"] = ("Walk-forward choice of variants with a one-session embargo; costs, spread, slippage and stop gaps by the calc spec; "
                     "a session (stationary) bootstrap for intervals; Holm's adjustment across %d tests; random-entry and buy-and-hold "
                     "baselines; the paper rules for the portfolio run. Intraday data: about 60 NSE sessions and 30 crypto days, "
                     "growing with the archive; daily data: about a year." % len(pvals))
    os.makedirs(DATA, exist_ok=True)
    lab["archive"] = bool(ARCHIVE)
    for path in (os.path.join(DATA, "lab.json"), os.path.join(STATE, "lab.json") if os.path.isdir(STATE) else None):
        if path:
            with open(path, "w") as fh:
                json.dump(lab, fh, separators=(",", ":"), default=lambda x: None)
    print("[%5.1fs] lab.json written: %d strategies, %d tests" % (time.time() - t0, len(lab["strategies"]), len(pvals)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
