"""Cases the browser code must agree on with the Python code, computed by the Python code.

Writes webtests/fixtures/cross.json (not committed; run.sh makes it first):
  sizing  random plans and rules sized by trader-budget/size.py (India in whole shares, crypto to 6 decimals)
  costs   random fills priced by the engine's cost estimate (scripts/engine.py)
The JavaScript suite (suites/cross.js) sizes and prices the same cases with site/js/core/fin.js.

Usage: python3 -I webtests/gen_fixtures.py [cases]
"""
import importlib.util
import json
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
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w") as fh:
        json.dump({"seed": SEED, "sizing": sizing, "costs": costs}, fh, separators=(",", ":"))
    print("wrote %d sizing and %d cost cases to %s" % (len(sizing), len(costs), os.path.relpath(OUT, ROOT)))


if __name__ == "__main__":
    main()
