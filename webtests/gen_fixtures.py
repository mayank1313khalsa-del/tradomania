"""Cases the browser code must agree on with the Python code, computed by the Python code.

Writes webtests/fixtures/cross.json (not committed; run.sh makes it first):
  sizing  random plans and rules sized by trader-budget/size.py (India in whole shares, crypto to 6 decimals)
  costs   random fills priced by the engine's cost estimate (scripts/engine.py)
  quant   the 3.0 calculation spec (scripts/quant.py): trades, plan economics, ticks, distributions,
          the session bootstrap, sizing, and whole simulated paths priced after costs
Writes webtests/fixtures/studio.json too: made-up monthly panels and random rules run by scripts/panel.py, which
the Bot Studio's simulator (site/js/core/panel.js) must reproduce month for month (suites/studio.js).
The JavaScript suites compute the same cases with site/js/core.

Usage: python3 -I webtests/gen_fixtures.py [cases]
"""
import importlib.util
import json
import math
import os
import random
import sys
import types

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "webtests", "fixtures", "cross.json")
SEED = 20261218


def load(name, path, market=None):
    if market:
        os.environ["TRADER_MARKET"] = market
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def cents(x):
    return round(x * 100) / 100.0


def main():
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 3000
    try:
        import numpy  # noqa: F401
    except ImportError:
        sys.modules["numpy"] = types.ModuleType("numpy")   # the cost functions do not use it
    engine = load("engine_x", os.path.join(ROOT, "scripts", "engine.py"))
    size_in = load("size_india", os.path.join(ROOT, "trader-budget", "size.py"), "india")
    size_cr = load("size_crypto", os.path.join(ROOT, "trader-budget", "size.py"), "crypto")
    assert size_in.MARKET == "india" and size_cr.MARKET == "crypto", (size_in.MARKET, size_cr.MARKET)
    rnd = random.Random(SEED)
    sizing, costs = [], []
    while len(sizing) < n:
        crypto = rnd.random() < 0.4
        budget = cents(10 ** rnd.uniform(3, 7))
        entry = cents(10 ** rnd.uniform(-0.3, 4.8))
        stop = cents(entry * (1 - rnd.uniform(0.001, 0.12)))
        if not 0 < stop < entry:
            continue
        target = cents(entry + (entry - stop) * rnd.uniform(0.5, 4))
        if target <= entry:
            continue
        rules = {"budget": budget, "cash_buffer_pct": rnd.choice([0, 5, 10, 10, 20, 35]),
                 "max_position_pct": rnd.choice([10, 25, 50, 75, 75, 100]),
                 "max_order_usd": cents(budget * rnd.uniform(0.05, 1.2)),
                 "max_loss_per_trade_usd": cents(max(0.01, budget * rnd.uniform(0.0002, 0.05))),
                 "min_order_usd": 0, "min_reward_risk": 0, "fractional": True, "blocked": []}
        cash = None if rnd.random() < 0.5 else cents(budget * rnd.uniform(0, 1.3))
        mod = size_cr if crypto else size_in
        plan = {"symbol": "X", "side": "buy", "entry": entry, "stop": stop, "target": target}
        try:
            s = mod.size_trade(plan, rules, cash=cash)
        except mod.SizeError:
            continue
        sizing.append({"market": "crypto" if crypto else "india", "entry": entry, "stop": stop, "target": target,
                       "rules": rules, "cash": cash, "qty": s["qty"], "bound_by": s["bound_by"]})
    while len(costs) < n:
        crypto = rnd.random() < 0.4
        price = cents(10 ** rnd.uniform(-0.3, 4.8)) if not crypto else round(10 ** rnd.uniform(-2, 5), 4)
        qty = rnd.randint(1, 5000) if not crypto else round(rnd.uniform(0.000001, 50), 6)
        side = rnd.choice(["buy", "sell"])
        costs.append({"market": "crypto" if crypto else "india", "side": side, "qty": qty, "price": price,
                      "total": engine.fill_costs(crypto, side, qty, price)})
    qx = quant_cases(rnd, n)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w") as fh:
        json.dump({"seed": SEED, "sizing": sizing, "costs": costs, "quant": qx}, fh, separators=(",", ":"), allow_nan=False)
    print("wrote %d sizing, %d cost and %d quant cases to %s" % (len(sizing), len(costs), sum(len(v) for v in qx.values()),
                                                                  os.path.relpath(OUT, ROOT)))


def quant_cases(rnd, n):
    """Cases for webtests/suites/quant.js, computed by scripts/quant.py (the 3.0 spec)."""
    q = load("quant_x", os.path.join(ROOT, "scripts", "quant.py"))
    fin = lambda x: x if x == x and abs(x) != float("inf") else None
    out = {"version": q.VERSION, "trades": [], "plans": [], "ticks": [], "dist": [], "boot": [], "size": [], "paths": []}

    def plan_inputs():
        market = "crypto" if rnd.random() < 0.4 else "india"
        if market == "india":
            ref = cents(10 ** rnd.uniform(0.5, 4.6))
            tick = q.nse_tick(ref)
            qty = rnd.randint(1, 4000)
            liq = {"avg5m_value": rnd.choice([0, 0, round(10 ** rnd.uniform(4, 9), 2)])}
        else:
            ref = round(10 ** rnd.uniform(-2, 5), 6)
            tick = rnd.choice([None, 10.0 ** (int(math.floor(math.log10(ref))) - 4), 10.0 ** (int(math.floor(math.log10(ref))) - 2)])
            qty = round(rnd.uniform(0.000001, 40), 6)
            liq = {}
        stop = ref * (1 - rnd.uniform(0.001, 0.08))
        target = ref + (ref - stop) * rnd.uniform(0.3, 4)
        return market, ref, tick, qty, liq, stop, target

    while len(out["trades"]) < n:
        market, ref, tick, qty, liq, stop, target = plan_inputs()
        kind = rnd.choice(["stop", "target", "time"])
        level = stop if kind == "stop" else target if kind == "target" else None
        bar_open = None if rnd.random() < 0.5 else ref * (1 + rnd.uniform(-0.1, 0.1))
        close = ref * (1 + rnd.uniform(-0.05, 0.05))
        tn = q.trade_net(market, qty, ref, stop, kind, level, bar_open, close, liq, tick)
        out["trades"].append({"market": market, "qty": qty, "ref": ref, "stop": stop, "kind": kind, "level": level, "bar_open": bar_open,
                              "close": close, "avg5m": liq.get("avg5m_value", 0), "tick": tick,
                              "out": {k: (fin(v) if not isinstance(v, bool) else v) for k, v in tn.items()}})
    while len(out["plans"]) < n // 2:
        market, ref, tick, qty, liq, stop, target = plan_inputs()
        pe = q.plan_economics(market, qty, ref, stop, target, liq, tick)
        out["plans"].append({"market": market, "qty": qty, "ref": ref, "stop": stop, "target": target, "avg5m": liq.get("avg5m_value", 0), "tick": tick,
                             "out": {k: fin(v) for k, v in pe.items()}})
    while len(out["ticks"]) < n:
        px = round(10 ** rnd.uniform(-1, 5.2), rnd.choice([2, 4, 6]))
        tick = rnd.choice([q.nse_tick(px), 0.01, 0.05, 0.0001, 0.5, 1e-8])
        out["ticks"].append({"px": px, "nse": q.nse_tick(px), "tick": tick, "near": q.to_tick(px, tick, "near"),
                             "down": q.to_tick(px, tick, "down"), "up": q.to_tick(px, tick, "up")})
    while len(out["dist"]) < n // 10:
        k = rnd.randint(1, 400)
        xs = [round(rnd.gauss(rnd.uniform(-0.3, 0.3), rnd.uniform(0.1, 2)), rnd.choice([3, 6, 12])) for _ in range(k)]
        out["dist"].append({"xs": xs, "out": {k2: fin(v) for k2, v in q.dist_stats(xs).items()}})
    while len(out["boot"]) < n // 30:
        m = rnd.randint(1, 50)
        groups = [[round(rnd.gauss(0, 1), 4) for _ in range(rnd.choice([0, 1, 1, 2, 3]))] for _ in range(m)]
        nb, blk, seed = rnd.choice([200, 500]), rnd.choice([1.0, 3.0, 5.0]), rnd.randint(1, 10 ** 6)
        bo = q.stationary_bootstrap_mean(groups, n_boot=nb, block=blk, seed=seed)
        out["boot"].append({"groups": groups, "n_boot": nb, "block": blk, "seed": seed, "out": {k2: fin(v) for k2, v in bo.items()}})
    while len(out["size"]) < n:
        frac = rnd.random() < 0.4
        budget = cents(10 ** rnd.uniform(3, 7))
        entry = cents(10 ** rnd.uniform(-0.3, 4.8)) if not frac else round(10 ** rnd.uniform(-2, 5), 4)
        stop = round(entry * (1 - rnd.uniform(0.001, 0.12)), 2 if not frac else 6)
        if not 0 < stop < entry:
            continue
        rules = {"budget": budget, "cash_buffer_pct": rnd.choice([0, 5, 10, 20]), "max_position_pct": rnd.choice([10, 25, 50, 75, 100]),
                 "max_order_usd": cents(budget * rnd.uniform(0.05, 1.2)), "max_loss_per_trade_usd": cents(max(0.01, budget * rnd.uniform(0.0002, 0.05)))}
        cash = None if rnd.random() < 0.5 else cents(budget * rnd.uniform(0, 1.3))
        z = q.size_position(entry, stop, rules, float("inf") if cash is None else cash, frac)
        out["size"].append({"entry": entry, "stop": stop, "rules": rules, "cash": cash, "fractional": frac, "qty": z["qty"], "by": z["decided_by"]})
    while len(out["paths"]) < n // 10:
        market, ref, tick, qty, liq, stop, target = plan_inputs()
        k = rnd.randint(2, 60)
        rows, p = [], ref
        bars = []
        for _ in range(k):
            vol = rnd.uniform(0.0005, 0.02)
            ro = 1 + rnd.gauss(0, vol / 4)
            rc = ro * (1 + rnd.gauss(0, vol))
            rh = max(ro, rc) * (1 + abs(rnd.gauss(0, vol / 2)))
            rl = min(ro, rc) * (1 - abs(rnd.gauss(0, vol / 2)))
            rows.append([ro, rh, rl, rc])
            O, C = p * ro, p * rc
            H, L = max(p * rh, O, C), min(p * rl, O, C)
            bars.append((O, H, L, C))
            p = C
        kind, level, bo, close = "time", None, None, bars[-1][3]
        for (O, H, L, C) in bars:
            if L <= stop:
                kind, level, bo = "stop", stop, O
                break
            if H >= target:
                kind, level, bo = "target", target, O
                break
        tn = q.trade_net(market, qty, ref, stop, kind, level, bo, close, liq, tick)
        out["paths"].append({"market": market, "qty": qty, "ref": ref, "stop": stop, "target": target, "avg5m": liq.get("avg5m_value", 0), "tick": tick,
                             "rows": rows, "kind": kind, "r_net": tn["r_net"], "r_gross": tn["r_gross"]})
    return out


def studio(cases):
    """Random panels with gaps, late listings and ties, and random rules, priced by scripts/panel.py."""
    p = load("panel_x", os.path.join(ROOT, "scripts", "panel.py"))
    rnd, out = random.Random(SEED + 5), []
    for _ in range(cases):
        T, k = rnd.randint(22, 60), rnd.randint(8, 24)
        dates = [f"{2010 + (m // 12)}-{m % 12 + 1:02d}-28" for m in range(T)]
        syms = []
        for i in range(k):
            a, x, c, o = rnd.choice([0, 0, 0, rnd.randint(1, T // 2)]), 10 ** rnd.uniform(0, 4), [], []
            for t in range(T):
                x *= math.exp(rnd.gauss(0.01, 0.09))
                gone = t < a or rnd.random() < 0.01
                c.append(None if gone else round(x, 2))
                o.append(None if gone else round(x * math.exp(rnd.gauss(0, 0.01)), 2))
            seen = [t >= a + 12 for t in range(T)]
            syms.append({"sym": f"S{i:02d}", "sector": "ABCDE"[rnd.randrange(5)], "c": c, "o": o,
                         "vol": [round(rnd.uniform(0.02, 0.9), 2) if s else None for s in seen],
                         "ab": [rnd.randint(0, 1) if s else None for s in seen],
                         "hi": [round(rnd.uniform(0.4, 1), 2) if s else None for s in seen]})
        x, ic, io = 100.0, [], []
        for t in range(T):
            x *= math.exp(rnd.gauss(0.008, 0.05))
            ic.append(round(x, 2))
            io.append(round(x * math.exp(rnd.gauss(0, 0.005)), 2))
        P = {"dates": dates, "syms": syms, "index": {"c": ic, "o": io, "up": [rnd.randint(0, 1) for _ in range(T)]}}
        fee = {"buy": rnd.uniform(0, 0.003), "sell": rnd.uniform(0, 0.003), "flat": rnd.choice([0, 0, 15.34])}
        cap = 1e5 if fee["flat"] else 1.0
        runs = []
        for _ in range(4):
            rule = {"votes": rnd.sample(["m12", "m6", "m3", "dip", "calm", "high"], rnd.randint(1, 4)), "n": rnd.randint(1, 20), "trend": rnd.random() < 0.4,
                    "up": rnd.random() < 0.4, "regime": rnd.random() < 0.3, "size": rnd.choice(["equal", "calm"]), "keep": rnd.random() < 0.6, "cap": rnd.choice([0, 0, 1, 2]), "every": rnd.choice([1, 1, 3, 6, 12])}
            r = p.run_rule(P, fee, rule, 13, T - 1, cap)
            runs.append({"rule": rule, "months": [m[1] for m in r["months"]], "turnover": r["turnover"], "paid": r["paid"], "stats": p.stats(r)})
        e = p.equal_weight(P, fee, 13, T - 1, cap)
        out.append({"P": P, "fee": fee, "cap": cap, "runs": runs, "equal": [m[1] for m in e["months"]], "index": [m[1] for m in p.index_hold(P, 13, T - 1)["months"]]})
    with open(os.path.join(ROOT, "webtests", "fixtures", "studio.json"), "w") as f:
        json.dump(out, f)


if __name__ == "__main__":
    main()
    studio(60)
