"""Engine 3.0: the calculation spec, data checks, the breakout rule, walk-forward selection, the
Time Machine, the forecast ledger, the risk veto and the paper broker's 3.0 fills.

Software tests check that the code does what docs/engine/CALC_SPEC.md says. They are not evidence that
any strategy makes money: that question is answered (or not) by the walk-forward record.
"""
import copy
import datetime as dt
import importlib.util
import json
import math
import os
import random
import sys
import tempfile
import types
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
try:
    import numpy as np  # noqa: F401
    HAVE_NP = True
except ImportError:
    HAVE_NP = False
    sys.modules["numpy"] = types.ModuleType("numpy")
import dataqc  # noqa: E402
import ledger  # noqa: E402
import quant  # noqa: E402
import strategies as ST  # noqa: E402

spec = importlib.util.spec_from_file_location("engine3", os.path.join(ROOT, "scripts", "engine.py"))
engine = importlib.util.module_from_spec(spec)
spec.loader.exec_module(engine)
IST = dt.timezone(dt.timedelta(hours=5, minutes=30))
UTC = dt.timezone.utc
RULES_IN = json.load(open(os.path.join(ROOT, "trader-budget", "config.india.example.json")))
RULES_CR = json.load(open(os.path.join(ROOT, "trader-budget", "config.crypto.example.json")))


def session_day(d, base, rng, drift=0.0, vol=0.002, market="india", break_at=None):
    """A synthetic complete NSE session of 5-minute bars starting at 9:15."""
    t0, n = (555, 75) if market == "india" else (0, 288)
    t, b, v = [], [], []
    p = base
    for i in range(n):
        o = p
        c = o * (1 + drift + rng.gauss(0, vol))
        if break_at is not None and i == break_at:
            c = o * 1.01
        h = max(o, c) * (1 + abs(rng.gauss(0, vol / 2)))
        lo = min(o, c) * (1 - abs(rng.gauss(0, vol / 2)))
        t.append(t0 + 5 * i)
        b.append([round(o, 2), round(h, 2), round(lo, 2), round(c, 2)])
        v.append(1000)
        p = c
    return {"d": d, "t": t, "b": b, "v": v}


def days_list(n, seed=1, market="india"):
    rng = random.Random(seed)
    start = dt.date(2026, 9, 1)
    out, base = [], 1000.0
    k = 0
    while len(out) < n:
        day = start + dt.timedelta(days=k)
        k += 1
        if day.weekday() >= 5:
            continue
        d = session_day(day.isoformat(), base, rng, market=market)
        base = d["b"][-1][3]
        out.append(d)
    return out


class Spec(unittest.TestCase):
    def test_costs_match_the_hand_calculation(self):
        # ₹50,000 NSE intraday buy and sell
        buy = quant.fill_costs("india", "buy", 50, 1000)
        brokerage = 15.0
        exch, sebi, stamp = 50000 * 0.0000297, 50000 * 0.000001, 50000 * 0.00003
        self.assertAlmostEqual(buy, round(brokerage + exch + sebi + stamp + 0.18 * (brokerage + exch + sebi), 4), places=4)
        sell = quant.fill_costs("india", "sell", 50, 1000)
        self.assertAlmostEqual(sell, round(brokerage + exch + sebi + 12.5 + 0.18 * (brokerage + exch + sebi), 4), places=4)
        self.assertEqual(quant.fill_costs("crypto", "buy", 2, 500), 1.0)

    def test_engine_2_and_3_schedules_agree(self):
        rng = random.Random(3)
        for _ in range(2000):
            q, p = rng.randint(1, 500), rng.uniform(10, 5000)
            for side in ("buy", "sell"):
                self.assertAlmostEqual(engine.fill_costs(False, side, q, p), quant.fill_costs("india", side, q, p), places=3)

    def test_trade_identities(self):
        rng = random.Random(4)
        for _ in range(5000):
            m = rng.choice(["india", "crypto"])
            ref = rng.uniform(20, 3000)
            stop = ref * (1 - rng.uniform(0.002, 0.03))
            qty = rng.randint(1, 300) if m == "india" else rng.uniform(0.01, 5)
            kind = rng.choice(["stop", "target", "time"])
            level = stop if kind == "stop" else ref + 2 * (ref - stop)
            bar_open = rng.choice([None, ref * (1 + rng.gauss(0, 0.01))])
            close = ref * (1 + rng.gauss(0, 0.01))
            tn = quant.trade_net(m, qty, ref, stop, kind, level if kind != "time" else None, bar_open, close)
            self.assertAlmostEqual(tn["net"], tn["gross"] - tn["costs"], places=9)
            self.assertGreater(tn["entry_fill"], ref)                       # a buy pays the spread
            if kind == "stop":
                self.assertLessEqual(tn["exit_fill"], stop)                # never better than the stop
                if bar_open is not None and bar_open < stop:
                    self.assertTrue(tn["gapped"])
            if kind == "target":
                self.assertGreaterEqual(tn["exit_fill"], level)
            self.assertLess(tn["r_net"], tn["r_gross"])                   # costs always cost

    def test_breakeven_and_friction(self):
        e = quant.plan_economics("india", 50, 1000, 990, 1020)
        self.assertAlmostEqual(e["breakeven"], e["loss_net"] / (e["win_net"] + e["loss_net"]), places=12)
        self.assertGreater(e["breakeven"], 1 / 3)                         # costs move it above the gross 1/(1+2)
        self.assertGreater(e["cost_r"], 0)
        z = quant.plan_economics("crypto", 1000, 0.2809, 0.2808, 0.2809)   # the 19 Dec TRX plan: target = entry
        self.assertEqual(z["breakeven"], 1.0)

    def test_ticks(self):
        self.assertEqual(quant.nse_tick(249.99), 0.01)
        self.assertEqual(quant.nse_tick(250), 0.05)
        self.assertEqual(quant.nse_tick(1000), 0.10)
        self.assertEqual(quant.nse_tick(20000), 5.0)
        self.assertEqual(quant.to_tick(1234.567, 0.05, "down"), 1234.55)
        self.assertEqual(quant.to_tick(1234.567, 0.05, "up"), 1234.6)
        self.assertEqual(quant.to_tick(0.28085, 0.0001, "near"), 0.2809)

    def test_distribution_tail(self):
        xs = [-1.0] * 5 + [0.5] * 95
        st = quant.dist_stats(xs)
        self.assertAlmostEqual(st["es"], -1.0)
        self.assertAlmostEqual(st["p_loss"], 0.05)
        self.assertAlmostEqual(st["mean"], (-5 + 47.5) / 100)

    def test_bootstrap_is_reproducible_and_brackets_the_mean(self):
        rng = random.Random(9)
        groups = [[rng.gauss(0.1, 1) for _ in range(rng.randint(0, 4))] for _ in range(60)]
        a = quant.stationary_bootstrap_mean(groups, n_boot=500)
        b = quant.stationary_bootstrap_mean(groups, n_boot=500)
        self.assertEqual(a, b)
        self.assertLess(a["lo"], a["mean"])
        self.assertGreater(a["hi"], a["mean"])
        self.assertLessEqual(a["lower_one_sided"], a["mean"])

    def test_mulberry_matches_javascript(self):
        r = quant.rng32(19)
        self.assertEqual([r(), r(), r()], [0.05854421923868358, 0.32688822830095887, 0.4525164095684886])

    def test_sizing_limits(self):
        s = quant.size_position(1000, 990, RULES_IN)
        self.assertEqual(s["qty"], 50)                   # ₹500 / ₹10 per share
        self.assertEqual(s["decided_by"], "maxLoss")
        s = quant.size_position(1000, 999, RULES_IN)
        self.assertEqual(s["qty"], 75)                   # 75% position cap of ₹1,00,000
        s = quant.size_position(100, 99, RULES_CR, fractional=True)
        self.assertEqual(s["qty"], 7.5)


class DataChecks(unittest.TestCase):
    def raw(self, rows, currency="INR", symbol="TEST.NS"):
        return {"meta": {"currency": currency, "symbol": symbol}, "timestamp": [x[0] for x in rows],
                "indicators": {"quote": [{"open": [x[1] for x in rows], "high": [x[2] for x in rows], "low": [x[3] for x in rows],
                                          "close": [x[4] for x in rows], "volume": [x[5] for x in rows]}]}}

    def ts(self, d, hh, mm):
        return int(dt.datetime(2026, 12, d, hh, mm, tzinfo=IST).timestamp())

    def test_partial_duplicate_future_and_closing_print(self):
        now = dt.datetime(2026, 12, 17, 10, 7, 30, tzinfo=IST)
        rows = [(self.ts(17, 9, 15), 100, 101, 99, 100.5, 10), (self.ts(17, 9, 20), 100.5, 101, 100, 100.8, 10),
                (self.ts(17, 9, 20), 100.5, 101.2, 100, 100.9, 12),                       # duplicate slot
                (self.ts(16, 15, 30), 99, 99, 99, 99, 0),                                  # closing print
                (self.ts(17, 10, 5) + 150, 101, 101.5, 100.9, 101.2, 5),                  # still forming
                (self.ts(17, 11, 0), 101, 101, 101, 101, 1)]                              # in the future
        days, rep = dataqc.parse_intraday(self.raw(rows), IST, "india", now, "TEST.NS", "INR")
        codes = {i["code"] for i in rep["issues"]}
        self.assertIn("duplicate", codes)
        self.assertIn("future", codes)
        self.assertNotIn("outside_session", codes)
        self.assertEqual(rep["partial"]["t"], 605)
        today = days[-1]
        self.assertEqual(today["t"], [555, 560])                                           # completed bars only
        self.assertEqual(today["b"][1][1], 101.2)                                          # merged high

    def test_impossible_bar_dropped_and_currency_quarantined(self):
        now = dt.datetime(2026, 12, 17, 12, 0, tzinfo=IST)
        rows = [(self.ts(17, 9, 15), 100, 99, 101, 100, 1), (self.ts(17, 9, 20), 100, 101, 99, 100.5, 1)]
        days, rep = dataqc.parse_intraday(self.raw(rows, currency="USD"), IST, "india", now, "TEST.NS", "INR")
        codes = {i["code"] for i in rep["issues"]}
        self.assertIn("impossible_ohlc", codes)
        self.assertEqual(rep["status"], "quarantine")
        self.assertEqual(len(days[0]["b"]), 1)

    def test_spike_that_reverts_is_flagged_and_a_shock_is_kept(self):
        rng = random.Random(2)
        days = [session_day("2026-12-%02d" % (i + 1), 1000, rng) for i in range(5)]
        b = days[2]["b"]
        b[30] = [b[29][3], b[29][3] * 1.12, b[29][3], b[29][3] * 1.12]                    # one bar +12 %
        b[31] = [b[30][3], b[30][3], b[29][3] * 0.99, b[29][3]]                            # and straight back
        days[3]["b"][40] = [days[3]["b"][39][3], days[3]["b"][39][3], days[3]["b"][39][3] * 0.9, days[3]["b"][39][3] * 0.9]
        for i in range(41, 75):
            days[3]["b"][i] = [x * 0.9 for x in days[3]["b"][i]]                           # -10 % that holds
        rep = {"issues": []}
        dataqc.spikes(days, rep)
        codes = {i["code"]: i["n"] for i in rep["issues"]}
        self.assertEqual(codes.get("spike_reverted"), 1)
        self.assertGreaterEqual(codes.get("shock_kept", 0), 1)

    def test_split_and_cross_provider(self):
        rep = {"issues": []}
        dataqc.check_daily([("2026-11-01", 1000), ("2026-11-02", 500.5)], [{"d": "2026-10-01", "b": []}], rep)
        self.assertEqual(rep["status"], "quarantine")                                      # a 2:1 split inside the window
        rep = {"issues": []}
        dataqc.cross_check(rep, 100, 104, "second")
        self.assertEqual(rep["status"], "quarantine")
        rep = {"issues": []}
        dataqc.cross_check(rep, 100, 100.4, "second")
        self.assertEqual(rep["status"], "ok")

    def test_quarantine_and_recovery(self):
        cur, inc = dataqc.quarantine_ledger({}, {"A": {"status": "quarantine", "issues": [{"code": "currency", "n": 1}]}, "B": {"status": "ok", "issues": []}}, "t1")
        self.assertIn("A", cur)
        self.assertEqual(inc[0]["kind"], "quarantine")
        cur2, inc2 = dataqc.quarantine_ledger(cur, {"A": {"status": "ok", "issues": []}}, "t2")
        self.assertEqual(cur2, {})
        self.assertEqual(inc2[0]["kind"], "recovered")


class Rule(unittest.TestCase):
    def test_trigger_is_the_first_close_above_the_range(self):
        rng = random.Random(5)
        d = session_day("2026-12-01", 1000, rng, vol=0.0005)
        OR = ST.opening_range(d, "india")
        i = ST.orb_trigger(d, "india", 570, 900, OR[0])
        if i >= 0:
            self.assertGreater(d["b"][i][3], OR[0])
            self.assertTrue(all(d["b"][k][3] <= OR[0] for k in range(3, i)))

    def test_missing_range_bar_means_no_trade(self):
        rng = random.Random(6)
        d = session_day("2026-12-01", 1000, rng)
        del d["t"][1], d["b"][1], d["v"][1]
        self.assertIsNone(ST.opening_range(d, "india"))

    def test_plan_respects_ticks(self):
        self.assertIsNone(ST.plan_for(("or_mid", None, 2.0), 0.2809, (0.2809, 0.2808), 0.0001))
        stop, target = ST.plan_for(("pct", 1.0, 2.0), 1000.0, (1001, 990), 0.1)
        self.assertEqual(stop, 990.0)
        self.assertEqual(target, 1020.0)

    def test_walk_exit_stop_first_and_time(self):
        d = {"t": [600, 605, 610], "b": [[100, 101, 99.5, 100.5], [100.5, 103, 97, 100], [100, 100.2, 99.9, 100.1]]}
        self.assertEqual(ST.walk_exit(d, 0, 915, 98, 102)[0], "stop")
        self.assertEqual(ST.walk_exit(d, 2, 915, 98, 102)[:1], ("time",))

    def test_no_look_ahead(self):
        days = days_list(40, seed=11)
        tick = lambda p: quant.nse_tick(p)
        a = ST.walk_forward(ST.orb_sessions(days[:30], "india", RULES_IN, tick))
        later = copy.deepcopy(days)
        for d in later[30:]:
            d["b"] = [[x * 1.3 for x in b] for b in d["b"]]              # change the future
        b = ST.walk_forward(ST.orb_sessions(later, "india", RULES_IN, tick))
        self.assertEqual(a, [x for x in b if x["d"] <= days[29]["d"]])

    def test_selection_uses_only_earlier_sessions(self):
        sess = [{"d": "d%02d" % k, "fired": True, "res": {"x": ("time", 1.0 if k < 20 else -1.0, 0), "y": ("time", 0.5, 0)}} for k in range(30)]
        oos = ST.walk_forward(sess, keys=["x", "y"], embargo=1, min_train=5)
        self.assertEqual(oos[-1]["key"], "y")                             # x stopped working at 20; y caught up by 29
        self.assertEqual([o["key"] for o in oos if o["d"] == "d20"], ["x"])


@unittest.skipUnless(HAVE_NP, "numpy needed for the Time Machine")
class TimeMachine(unittest.TestCase):
    def test_paths_and_evaluation_agree_with_the_spec(self):
        days = days_list(25, seed=12)
        ref, stop, target, qty = 1000.0, 990.0, 1020.0, 50
        tm = ST.time_machine(days, "india", 600, 915, ref, stop, target, qty, {"avg5m_value": 1e7}, 0.1, n=4000, n_max=4000)
        self.assertAlmostEqual(tm["tf"] + tm["sf"] + tm["nei"], 1.0, places=9)
        self.assertLess(tm["ev_net"], tm["ev_gross"])
        p = ST.simulate_paths(days, "india", 600, 915, ref, 300, 5)
        k, rn, rg, gp = ST.evaluate_paths("india", p, ref, stop, target, qty, {"avg5m_value": 1e7}, 0.1)
        O, H, L, C = p[:4]
        for i in range(300):
            kind = None
            for j in range(O.shape[1]):
                if L[i, j] <= stop:
                    kind = ("stop", O[i, j])
                    break
                if H[i, j] >= target:
                    kind = ("target", O[i, j])
                    break
            if kind:
                tn = quant.trade_net("india", qty, ref, stop, kind[0], stop if kind[0] == "stop" else target, kind[1], None, {"avg5m_value": 1e7}, 0.1)
            else:
                tn = quant.trade_net("india", qty, ref, stop, "time", None, None, C[i, -1], {"avg5m_value": 1e7}, 0.1)
            self.assertAlmostEqual(tn["r_net"], rn[i], delta=1e-3)

    def test_seeded_and_both_methods(self):
        days = days_list(25, seed=13)
        a = ST.time_machine(days, "india", 600, 915, 1000, 990, 1020, 50, n=3000, n_max=3000, method="block")
        b = ST.time_machine(days, "india", 600, 915, 1000, 990, 1020, 50, n=3000, n_max=3000, method="block")
        c = ST.time_machine(days, "india", 600, 915, 1000, 990, 1020, 50, n=3000, n_max=3000, method="iid")
        self.assertEqual(a["ev_net"], b["ev_net"])
        self.assertEqual(c["method"], "iid")

    def test_adds_paths_until_converged(self):
        days = days_list(25, seed=14)
        tm = ST.time_machine(days, "india", 600, 915, 1000, 990, 1020, 50, n=2000, n_max=50000, se_target=0.01)
        self.assertGreater(tm["n"], 2000)
        self.assertTrue(tm["converged"] or tm["n"] == 50000)


class Ledger(unittest.TestCase):
    def test_chain_detects_edits(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = os.path.join(tmp, "l.jsonl")
            lines = []
            for i in range(5):
                ledger.append(p, lines, {"type": "forecast", "id": "f%d" % i, "probs": {"p_target_first": 0.4}, "expected": {}, "decision": {}})
            loaded = ledger.load(p)
            self.assertEqual(ledger.verify(loaded), (True, None))
            loaded[2]["rec"]["probs"]["p_target_first"] = 0.9                # someone edits a forecast after the fact
            self.assertEqual(ledger.verify(loaded), (False, 2))
            loaded = ledger.load(p)
            del loaded[1]
            self.assertEqual(ledger.verify(loaded)[0], False)

    def test_scores(self):
        s = ledger.score([(0.8, 1), (0.8, 0), (0.2, 0), (0.2, 0)])
        self.assertAlmostEqual(s["brier"], (0.04 + 0.64 + 0.04 + 0.04) / 4)
        self.assertEqual(s["n"], 4)
        self.assertAlmostEqual(s["base_rate"], 0.25)
        perfect = ledger.score([(1.0, 1), (0.0, 0)])
        self.assertAlmostEqual(perfect["ece"], 0.0)


class Risk(unittest.TestCase):
    def cand(self, **kw):
        c = {"sym": "TEST", "name": "Test", "sector": "Banks", "kind": "stock", "why": ["x"], "adv": 1e9,
             "plan": {"ref": 1000.0, "stop": 990.0, "target": 1020.0, "qty": 50, "tR": 2.0, "entry_fill": 1000.4, "entry_costs": 21.0,
                      "entry_min": 610, "loss_net": 560.0, "win_net": 900.0, "rr_net": 1.6, "variant": "pct1:2R", "liq": None, "tick": 0.1},
             "tm": {"tf": 0.4, "sf": 0.5, "ev_net": 0.05}, "decision": {"taken": False, "stage": "risk", "reasons": []}}
        c["plan"].update(kw)
        return c

    def book(self):
        return {"cash": 100000.0, "start": 100000.0, "open": [], "closed": [], "curve": [], "days": {}}

    def run_broker(self, book, cands, now=dt.datetime(2026, 12, 17, 10, 7, tzinfo=IST), pause=None):
        ev = []
        out = engine.broker(book, cands, {"TEST": 1000.0}, {}, RULES_IN, now, "2026-12-17", False, True, ev,
                            ctx={"corr": lambda a, b: None, "pause": pause or {}})
        return out, ev

    def test_loss_with_costs_over_the_limit_is_blocked(self):
        c = self.cand()                                                    # ₹560 at the stop with costs > ₹500
        out, _ = self.run_broker(self.book(), [c])
        self.assertFalse(c["decision"]["taken"])
        self.assertTrue(any("Loss at the stop" in x for x in c["decision"]["reasons"]))
        self.assertEqual(out["open"], [])

    def test_pass_opens_a_3_0_position_with_its_fill_and_costs(self):
        c = self.cand(loss_net=480.0)
        out, ev = self.run_broker(self.book(), [c])
        self.assertTrue(c["decision"]["taken"])
        p = out["open"][0]
        self.assertEqual(p["exec"], quant.VERSION)
        self.assertAlmostEqual(out["cash"], 100000 - 1000.4 * 50 - 21.0, places=6)

    def test_emergency_pause_blocks_new_entries(self):
        c = self.cand(loss_net=480.0)
        self.run_broker(self.book(), [c], pause={"paused": True, "reason": "test"})
        self.assertFalse(c["decision"]["taken"])

    def test_daily_loss_and_rejected_candidates_never_open(self):
        b = self.book()
        b["days"]["2026-12-17"] = {"trades": 1, "pnl": -1200.0}
        c = self.cand(loss_net=480.0)
        self.run_broker(b, [c])
        self.assertFalse(c["decision"]["taken"])
        g = self.cand(loss_net=100.0)
        g["decision"] = {"taken": False, "stage": "gates", "reasons": ["suspended"]}
        out, _ = self.run_broker(self.book(), [g])
        self.assertEqual(out["open"], [])

    def test_3_0_stop_exit_pays_the_spread(self):
        c = self.cand(loss_net=480.0)
        out, _ = self.run_broker(self.book(), [c])
        bars = {"TEST": {"2026-12-17": {"t": [610, 615], "b": [[1000, 1001, 999, 1000.5], [999, 999.5, 985, 986]]}}}
        ev = []
        out = engine.broker(out, [], {"TEST": 986.0}, bars, RULES_IN, dt.datetime(2026, 12, 17, 10, 22, tzinfo=IST), "2026-12-17",
                            False, True, ev, ctx={"corr": lambda a, b: None, "pause": {}})
        cl = out["closed"][0]
        self.assertLess(cl["exit"], 990.0)
        self.assertEqual(cl["exit_kind"], "stop")
        self.assertAlmostEqual(cl["net"], round(cl["pnl"] - cl["costs"], 2), places=2)
        self.assertLess(cl["R_net"], -1.0)


if __name__ == "__main__":
    unittest.main()
