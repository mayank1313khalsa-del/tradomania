"""The engine's paper broker (scripts/engine.py, desk 8): fills, costs and the cash it keeps.

The broker functions are plain Python. numpy is only needed by the engine's replays, so it is
stubbed here when it is not installed; the GitHub workflow installs the real one.
"""
import datetime as dt
import importlib.util
import os
import sys
import types
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
try:
    import numpy  # noqa: F401
except ImportError:
    sys.modules["numpy"] = types.ModuleType("numpy")
spec = importlib.util.spec_from_file_location("engine", os.path.join(ROOT, "scripts", "engine.py"))
engine = importlib.util.module_from_spec(spec)
spec.loader.exec_module(engine)

RULES = {"budget": 100000, "flat_by": "15:15", "no_entries_before": "09:30", "no_entries_after": "15:00",
         "max_trades_per_day": 3, "max_daily_loss_usd": 1500}
IST = dt.timezone(dt.timedelta(hours=5, minutes=30))


def pos(**kw):
    p = {"sym": "TEST", "name": "Test", "day": "2026-12-17", "opened_min": 600, "opened_at": "2026-12-17T10:05+05:30",
         "entry": 100.0, "stop": 98.0, "target": 104.0, "qty": 10}
    p.update(kw)
    return p


def bars(*rows):
    """rows: (start minute, open, high, low, close)"""
    return {"t": [r[0] for r in rows], "b": [list(r[1:]) for r in rows]}


class Fills(unittest.TestCase):
    def test_entry_bar_cannot_stop_it_out(self):
        # opened on the 10:00 bar (opened_min 600): its low of 97 happened before the entry at its close
        b = bars((600, 99.5, 100.2, 97.0, 100.0), (605, 100.0, 101.0, 99.5, 100.8))
        self.assertEqual(engine.exit_from_bars(pos(), b, 915), (None, None))

    def test_stop_checked_first_on_a_bar_touching_both(self):
        b = bars((605, 100.0, 104.5, 97.9, 101.0))
        px, why = engine.exit_from_bars(pos(), b, 915)
        self.assertEqual(px, 98.0)
        self.assertIn("Stop hit at 10:10", why)

    def test_gap_below_the_stop_fills_at_the_open(self):
        b = bars((605, 100.0, 100.5, 99.0, 99.5), (610, 96.5, 97.0, 96.0, 96.8))
        px, why = engine.exit_from_bars(pos(), b, 915)
        self.assertEqual(px, 96.5)
        self.assertIn("opened below the stop", why)

    def test_target_fills_at_the_target(self):
        b = bars((605, 100.0, 103.0, 99.5, 102.5), (610, 103.0, 105.0, 102.8, 104.8))
        self.assertEqual(engine.exit_from_bars(pos(), b, 915)[0], 104.0)

    def test_bars_after_flat_by_are_ignored(self):
        b = bars((605, 100.0, 101.0, 99.5, 100.5), (915, 100.0, 100.0, 90.0, 91.0))
        self.assertEqual(engine.exit_from_bars(pos(), b, 915), (None, None))
        self.assertEqual(engine.flat_price(pos(), b, 915), 100.5)


class Costs(unittest.TestCase):
    def test_india_intraday_round_trip_by_hand(self):
        # buy 10 at 100 (₹1,000), sell 10 at 104 (₹1,040)
        buy = 0.3 + 1000 * 0.0000297 + 1000 * 0.000001 + 1000 * 0.00003
        buy += (0.3 + 1000 * 0.0000297 + 1000 * 0.000001) * 0.18
        sell = 0.312 + 1040 * 0.00025 + 1040 * 0.0000297 + 1040 * 0.000001
        sell += (0.312 + 1040 * 0.0000297 + 1040 * 0.000001) * 0.18
        self.assertAlmostEqual(engine.round_trip_costs(False, 10, 100, 104), buy + sell, places=3)

    def test_brokerage_is_capped_at_20(self):
        big = engine.fill_costs(False, "buy", 1000, 1000)   # ₹10 lakh: 0.03 % would be ₹300
        self.assertLess(big, 20 * 1.18 + 1_000_000 * (0.0000297 + 0.000001) * 1.18 + 1_000_000 * 0.00003 + 0.01)

    def test_crypto_is_a_tenth_of_a_percent_each_side(self):
        self.assertAlmostEqual(engine.round_trip_costs(True, 0.5, 40000, 41000), 0.001 * (20000 + 20500), places=4)


class Book(unittest.TestCase):
    def run_broker(self, book, day_bars, now, today_key="2026-12-17"):
        events = []
        out = engine.broker(book, [], {"TEST": 101.0}, {"TEST": {"2026-12-17": day_bars}}, RULES, now, today_key,
                            False, True, events)
        return out, events

    def test_stop_close_takes_costs_off_the_cash_and_the_day(self):
        book = {"cash": 99000.0, "start": 100000.0, "open": [pos()], "closed": [], "curve": [], "days": {}}
        b = bars((605, 100.0, 100.5, 97.5, 98.2))
        out, events = self.run_broker(book, b, dt.datetime(2026, 12, 17, 10, 20, tzinfo=IST))
        c = out["closed"][0]
        self.assertEqual(c["exit"], 98.0)
        self.assertEqual(c["pnl"], -20.0)
        self.assertAlmostEqual(c["costs"], engine.round_trip_costs(False, 10, 100, 98), places=4)
        self.assertAlmostEqual(c["net"], round(-20.0 - c["costs"], 2), places=2)
        self.assertAlmostEqual(out["cash"], 99000 + 980 - c["costs"], places=6)
        self.assertAlmostEqual(out["days"]["2026-12-17"]["pnl"], c["net"], places=2)
        self.assertLess(c["R_net"], -1.0)
        self.assertEqual(out["stats"]["trades"], 1)
        self.assertIn("after estimated costs", events[0]["text"])

    def test_left_open_after_flat_closes_at_the_flat_bar_on_the_next_run(self):
        # the run after flat-by comes the next morning: the position still closes at its own day's 15:10 bar
        book = {"cash": 99000.0, "start": 100000.0, "open": [pos()], "closed": [], "curve": [], "days": {}}
        b = bars((605, 100.0, 100.5, 99.5, 100.2), (910, 100.4, 100.9, 100.3, 100.7), (915, 100.7, 101.0, 100.6, 100.9))
        out, _ = self.run_broker(book, b, dt.datetime(2026, 12, 18, 9, 20, tzinfo=IST), today_key="2026-12-18")
        c = out["closed"][0]
        self.assertEqual(c["exit"], 100.7)
        self.assertIn("flat-by time 3:15", c["why_exit"].replace(" PM", "").replace(" pm", ""))

    def test_still_open_marks_to_the_last_price(self):
        book = {"cash": 99000.0, "start": 100000.0, "open": [pos()], "closed": [], "curve": [], "days": {}}
        b = bars((605, 100.0, 100.5, 99.5, 100.2))
        out, _ = self.run_broker(book, b, dt.datetime(2026, 12, 17, 10, 20, tzinfo=IST))
        self.assertEqual(len(out["open"]), 1)
        self.assertEqual(out["open"][0]["upnl"], 10.0)
        self.assertAlmostEqual(out["equity"], 99000 + 1010, places=2)


if __name__ == "__main__":
    unittest.main()
