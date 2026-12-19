"""Strategy Lab (scripts/research.py) and the pooled walk-forward choice (scripts/strategies.py).

These check that the research code does what it says: the Lab's breakout is the engine's breakout,
variants are chosen only from earlier sessions of every symbol, the multiple-testing adjustment and
the status rules follow their definitions, and the portfolio run keeps the paper rules. They say
nothing about whether a strategy makes money: that is what lab.json reports, from data.
"""
import datetime as dt
import json
import os
import random
import sys
import types
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
sys.path.insert(0, os.path.join(ROOT, "tests"))
try:
    import numpy  # noqa: F401
except ImportError:
    sys.modules["numpy"] = types.ModuleType("numpy")
import quant  # noqa: E402
import research as R  # noqa: E402
import strategies as ST  # noqa: E402
from test_engine3 import RULES_IN, days_list, session_day  # noqa: E402

TICK = lambda px: quant.nse_tick(px)  # noqa: E731


class LabBreakoutIsTheEngineRule(unittest.TestCase):
    def test_same_trades_as_the_engine(self):
        days = days_list(40, seed=5)
        eng = ST.orb_sessions(days, "india", RULES_IN, TICK)
        ctx = {"mkt_regime": lambda d: None, "sym_regime": lambda d: None}
        lab = R.run_intraday(R.INTRADAY[0], days, "india", RULES_IN, TICK, ctx)
        self.assertEqual(len(eng), len(lab))
        fired = 0
        for e, lb in zip(eng, lab):
            self.assertEqual(e["fired"], lb["fired"], e["d"])
            if not e["fired"]:
                continue
            fired += 1
            for v in ST.VARIANTS:
                k_e = ST.vkey(v)
                k_l = R.vkey((v[0], v[1]), v[2])
                self.assertEqual(k_e in e["res"], k_l in lb["res"], (e["d"], k_e))
                if k_e in e["res"]:
                    kind, rn, rg = e["res"][k_e]
                    self.assertEqual(kind, lb["res"][k_l]["kind"])
                    self.assertAlmostEqual(rn, lb["res"][k_l]["rn"], places=12)
                    self.assertAlmostEqual(rg, lb["res"][k_l]["rg"], places=12)
        self.assertGreater(fired, 5)

    def test_signals_never_use_later_bars(self):
        """Rewriting every bar after the signal bar leaves the signal where it was."""
        days = days_list(30, seed=9)
        ctx = dict(market="india", win_a=ST.tmin(RULES_IN["no_entries_before"]), win_b=ST.tmin(RULES_IN["no_entries_after"]),
                   mkt_regime=lambda d: {"trend": "up", "vol": "normal", "atr": 0.02},
                   sym_regime=lambda d: {"trend": "up", "vol": "normal", "atr": 0.02})
        for strat in R.INTRADAY:
            for k in range(25, 30):
                day = days[k]
                sig = strat["signal"](day, k, days, ctx)
                if not sig:
                    continue
                i = sig[0]
                later = dict(day, b=[b if j <= i else [x * 1.3 for x in b] for j, b in enumerate(day["b"])])
                d2 = days[:k] + [later] + days[k + 1:]
                sig2 = strat["signal"](later, k, d2, ctx)
                self.assertTrue(sig2 and sig2[0] == i, (strat["id"], day["d"]))


class PooledWalkForward(unittest.TestCase):
    def rows(self, sym_bias):
        out = {}
        for s, bias in sym_bias.items():
            out[s] = [{"d": "d%02d" % k, "fired": True, "res": {"x": ("time", (1.0 if k < 20 else -1.0) + bias, 0), "y": ("time", 0.45 + bias, 0)}}
                      for k in range(30)]
        return out

    def test_choice_uses_only_earlier_sessions_of_every_symbol(self):
        res, chosen = ST.walk_forward_pooled(self.rows({"A": 0.0, "B": 0.1}), keys=["x", "y"], embargo=1, min_train=5, first=10)
        self.assertEqual(chosen["d20"][0], "x")          # d18 and before (embargo 1) all say x
        self.assertEqual(chosen["d29"][0], "y")          # x's losses from d20 on have pulled it below y
        for sym, trades in res.items():
            for t in trades:
                self.assertEqual(t["key"], chosen[t["d"]][0])
                self.assertGreaterEqual(t["d"], "d10")

    def test_changing_a_session_never_changes_earlier_choices(self):
        a = self.rows({"A": 0.0, "B": 0.1})
        b = json.loads(json.dumps(a))
        for r_ in b["A"][25:]:
            r_["res"]["x"] = ["time", 5.0, 0]
        _, ca = ST.walk_forward_pooled(a, keys=["x", "y"])
        _, cb = ST.walk_forward_pooled(b, keys=["x", "y"])
        for d in sorted(ca):
            if d <= "d26":                                 # d25 enters training at d27 (embargo 1)
                self.assertEqual(ca[d], cb[d], d)

    def test_lab_wf_ranks_on_gross_or_net(self):
        rows = {"A": [{"d": "d%02d" % k, "fired": True, "res": {
            "cheap": {"kind": "time", "rn": 0.10, "rg": 0.12, "net": 1, "entry_t": 600, "exit_t": 700, "capital": 1, "cost_r": 0.02},
            "dear": {"kind": "time", "rn": -0.05, "rg": 0.30, "net": -1, "entry_t": 600, "exit_t": 700, "capital": 1, "cost_r": 0.35}}}
            for k in range(25)]}
        gross = R.wf(rows, gross=True)["A"]
        net = R.wf(rows)["A"]
        capped = R.wf(rows, gross=True, max_cost_r=0.25)["A"]
        self.assertTrue(gross and all(t["key"] == "dear" for t in gross))     # the 2.0 way picks the costly variant
        self.assertTrue(net and all(t["key"] == "cheap" for t in net))
        self.assertTrue(capped and all(t["key"] == "cheap" for t in capped))  # the friction limit removes it


class Statistics(unittest.TestCase):
    def test_holm(self):
        adj = R.holm({"a": 0.01, "b": 0.04, "c": 0.03, "d": None})
        self.assertAlmostEqual(adj["a"], 0.03)            # 3 x 0.01
        self.assertAlmostEqual(adj["c"], 0.06)            # 2 x 0.03
        self.assertAlmostEqual(adj["b"], 0.06)            # max(0.06, 1 x 0.04): never below an earlier one
        self.assertNotIn("d", adj)
        self.assertEqual(R.holm({"a": 0.9, "b": 0.8}), {"b": 1.0, "a": 1.0})

    def test_status_rules(self):
        base = {"n": 200, "mean": 0.05, "lower90": 0.01, "halves": [0.04, 0.06]}
        self.assertEqual(R.status_of({"n": 0}, None)[0], "no trades")
        self.assertEqual(R.status_of(dict(base, n=59), 0.01)[0], "insufficient evidence")
        self.assertEqual(R.status_of(dict(base, mean=-0.01), 0.01)[0], "rejected")
        self.assertEqual(R.status_of(base, 0.05)[0], "candidate")
        self.assertEqual(R.status_of(base, 0.2)[0], "inconclusive")              # not significant after adjustment
        self.assertEqual(R.status_of(dict(base, halves=[0.1, -0.02]), 0.05)[0], "inconclusive")   # not stable
        self.assertEqual(R.status_of(dict(base, lower90=-0.01), 0.05)[0], "inconclusive")

    def test_evidence_counts_and_interval(self):
        rnd = random.Random(3)
        dates = ["2026-10-%02d" % k for k in range(1, 29)]
        trades = [{"d": d, "r_net": rnd.gauss(-0.1, 1), "r_gross": 0.0, "kind": "time"} for d in dates for _ in range(rnd.randint(0, 3))]
        ev = R.evidence(trades, dates, n_boot=400)
        self.assertEqual(ev["n"], len(trades))
        self.assertLessEqual(ev["ci90"][0], ev["lower90"])
        self.assertLessEqual(ev["lower90"], ev["ci90"][1])
        self.assertTrue(0 <= ev["p"] <= 1)


class Portfolio(unittest.TestCase):
    def trade(self, d, t0, t1, net, cap=1000.0):
        return {"d": d, "entry_t": t0, "exit_t": t1, "net": net, "capital": cap, "sym": "S%d" % t0}

    def test_one_position_at_a_time_and_daily_limits(self):
        rules = dict(RULES_IN, max_trades_per_day=2, max_daily_loss_usd=150)
        tr = [self.trade("d1", 600, 700, -100), self.trade("d1", 650, 690, 50),   # overlaps the first: skipped
              self.trade("d1", 705, 720, -100), self.trade("d1", 730, 740, 500),  # daily loss hit after 2 trades
              self.trade("d2", 600, 610, 10)]
        pf = R.portfolio(tr, rules, 100000.0)
        self.assertEqual(pf["trades"], 3)
        self.assertAlmostEqual(pf["net"], -190.0)
        self.assertAlmostEqual(pf["max_dd_pct"], 0.2)

    def test_position_never_larger_than_equity(self):
        pf = R.portfolio([self.trade("d1", 600, 700, 5, cap=95000.0)], dict(RULES_IN), 100000.0)
        self.assertEqual(pf["trades"], 0)


class Swing(unittest.TestCase):
    def rows(self, n=140, seed=2):
        rnd = random.Random(seed)
        out, p = [], 100.0
        d0 = dt.date(2026, 1, 1)
        for k in range(n):
            o = p
            c = o * (1 + rnd.gauss(0.002, 0.015))
            h, lo = max(o, c) * (1 + abs(rnd.gauss(0, 0.005))), min(o, c) * (1 - abs(rnd.gauss(0, 0.005)))
            out.append([(d0 + dt.timedelta(days=k)).isoformat(), o, h, lo, c, 1e6])
            p = c
        return out

    def test_entries_after_the_signal_and_costs_counted(self):
        rows = self.rows()
        for strat in R.DAILY:
            tr = R.swing(rows, "india", RULES_IN, TICK, strat["entry"], strat["exit"], max_hold=strat["max_hold"])
            idx = {r_[0]: k for k, r_ in enumerate(rows)}
            last_exit = None
            for t in tr:
                k = idx[t["d"]]
                self.assertTrue(strat["entry"](rows, k - 1), (strat["id"], t["d"]))   # signal on the close before
                self.assertLess(t["r_net"], t["r_gross"])                              # delivery charges
                self.assertGreaterEqual(t["r_net"], -1.5)                              # a gap can cost more than 1R, not wildly more here
                if last_exit:
                    self.assertGreater(t["d"], last_exit)                              # one position at a time
                last_exit = t["exit_d"]

    def test_stop_gap_fills_at_the_open(self):
        rows = self.rows(90, seed=4)
        # force a signal at day 70 (entry 71) and a gap far below any stop on day 73
        entry_fn = lambda R_, i: i == 70  # noqa: E731
        exit_fn = lambda R_, j, i0: False  # noqa: E731
        rows[73] = [rows[73][0], rows[72][4] * 0.7, rows[72][4] * 0.71, rows[72][4] * 0.69, rows[72][4] * 0.7, 1e6]
        tr = R.swing(rows, "india", RULES_IN, TICK, entry_fn, exit_fn, max_hold=10)
        self.assertEqual(len(tr), 1)
        self.assertEqual(tr[0]["kind"], "stop")
        self.assertLess(tr[0]["r_gross"], -1.0)                                        # filled at the gap open, below the stop


if __name__ == "__main__":
    unittest.main()
