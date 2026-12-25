"""The education cut (scripts/education.py): nothing newer than 30 days about Indian shares is published."""
import datetime as dt
import json
import os
import re
import tempfile
import unittest

from _load import load

E = load("scripts", "education")
NOW = dt.datetime(2026, 12, 25, 10, 0, tzinfo=E.IST)
CUT = "2026-11-24"


def session(day, px):
    return {"d": day, "t": [555, 560, 925], "b": [[px, px + 2, px - 1, px + 1], [px + 1, px + 3, px, px + 2], [px + 2, px + 4, px + 1, px + 3]], "v": [10, 20, 30]}


class Cut(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.d = self.tmp.name
        for sub in ("bars", "daily"):
            os.mkdir(os.path.join(self.d, sub))
        days = ["2026-11-20", "2026-11-23", "2026-11-24", "2026-11-25", "2026-12-24"]
        put = self.put
        put("bars/ABC.json", {"sym": "ABC", "tz": "IST", "days": [session(x, 100 + i) for i, x in enumerate(days)], "partial": session("2026-12-25", 500)})
        put("bars/NEW.json", {"sym": "NEW", "tz": "IST", "days": [session("2026-12-24", 9)], "partial": None})
        put("bars/BTC.json", {"sym": "BTC", "tz": "UTC", "days": [session("2026-12-24", 7)], "partial": session("2026-12-25", 8)})
        put("daily/ABC.json", {"sym": "ABC", "rows": [[x, 1, 2, 0.5, 1.5, 9] for x in days]})
        put("daily/_NSEI.json", {"sym": "^NSEI", "rows": [[x, 1, 2, 0.5, 1.5 + i, 9] for i, x in enumerate(days)]})
        put("daily/BTC.json", {"sym": "BTC", "rows": [["2026-12-24", 1, 2, 0.5, 1.5, 9]]})
        row = {"name": "n", "price": 777.77, "day": "2026-12-24", "chg": 1}
        put("market.json", {"stocks": [dict(row, sym="ABC"), dict(row, sym="NEW")], "indices": [dict(row, sym="^NSEI"), dict(row, sym="^VIX")], "crypto": [dict(row, sym="BTC")],
                            "scanner": {"india_orb": {"hits": [1]}, "india_daily": {"hits": [1]}, "crypto_orb": {"hits": [2]}}})
        s, c = {"sym": "ABC", "kind": "stock"}, {"sym": "BTC", "kind": "crypto"}
        put("engine.json", {"built_at": 1, "picks": {"stock": [s], "crypto": [c]}, "leader": [s, c], "analyst": [s, c], "alerts": [{"sym": "ABC"}, {"sym": "BTC"}], "books": {"india": {"open": [s]}, "crypto": {"open": []}},
                            "desks": {"news": {"items": [{"sym": "ABC"}, {"sym": "BTC"}]}, "bigmoney": {"top": [{"sym": "ABC"}, {"sym": "BTC"}]}, "regimes": {"market": {"india": {"trend": "up"}, "crypto": {"trend": "up"}}},
                                      "scanner": {"ran": {"india_orb": "now", "india_daily": "now", "crypto_orb": "now"}}}, "log": [{"desk": "Regimes", "msg": "NSE up"}, {"desk": "Alerts", "msg": "ABC hit"}, {"desk": "Data", "msg": "ok"}]})

        put("ledger.json", {"lines": 2, "recent": [{"market": "india", "sym": "ABC", "plan": {"ref": 777.77}}, {"market": "crypto", "sym": "BTC"}]})

    def put(self, name, doc):
        with open(os.path.join(self.d, name), "w") as fh:
            json.dump(doc, fh)

    def get(self, name):
        with open(os.path.join(self.d, name)) as fh:
            return json.load(fh)

    def test_nothing_indian_is_newer_than_the_cutoff(self):
        out = E.run(self.d, NOW)
        self.assertEqual(out["cutoff"], CUT)
        for name in ("bars/ABC.json", "bars/NEW.json", "daily/ABC.json", "daily/_NSEI.json"):
            days = re.findall(r"2026-\d\d-\d\d", json.dumps(self.get(name)))
            self.assertTrue(all(x <= CUT for x in days), name)
        self.assertIsNone(self.get("bars/ABC.json")["partial"])
        m = self.get("market.json")
        self.assertNotIn("777.77", json.dumps(m["stocks"] + m["indices"]))
        self.assertEqual([r["sym"] for r in m["stocks"]], ["ABC"])        # NEW has no old session, so it goes
        self.assertEqual([r["sym"] for r in m["indices"]], ["^NSEI"])     # no history, no row

    def test_a_row_is_rebuilt_from_the_last_allowed_session(self):
        E.run(self.d, NOW)
        r = self.get("market.json")["stocks"][0]
        self.assertEqual((r["day"], r["price"], r["prev"], r["high"], r["low"], r["vol"]), (CUT, 105, 104, 106, 101, 60))
        self.assertAlmostEqual(r["chg"], (105 / 104 - 1) * 100, places=3)

    def test_the_engine_says_nothing_about_indian_shares(self):
        E.run(self.d, NOW)
        e = self.get("engine.json")
        self.assertNotIn("ABC", json.dumps(e))
        self.assertEqual(e["picks"]["stock"], [])
        self.assertIsNone(e["books"]["india"])
        self.assertEqual(list(e["desks"]["regimes"]["market"]), ["crypto"])
        self.assertEqual(e["education"], {"lag_days": 31, "cutoff": CUT})

    def test_crypto_is_untouched(self):
        before = (self.get("bars/BTC.json"), self.get("daily/BTC.json"), self.get("market.json")["crypto"])
        E.run(self.d, NOW)
        self.assertEqual(before, (self.get("bars/BTC.json"), self.get("daily/BTC.json"), self.get("market.json")["crypto"]))
        e = self.get("engine.json")
        self.assertEqual([x["sym"] for x in e["leader"] + e["analyst"] + e["alerts"] + e["desks"]["news"]["items"]], ["BTC"] * 4)

    def test_recent_forecasts_name_no_indian_share(self):
        E.run(self.d, NOW)
        led = self.get("ledger.json")
        self.assertEqual((led["lines"], [x["sym"] for x in led["recent"]]), (2, ["BTC"]))

    def test_running_twice_changes_nothing(self):
        E.run(self.d, NOW)
        a = {f: self.get(f) for f in ("market.json", "engine.json", "bars/ABC.json")}
        E.run(self.d, NOW)
        self.assertEqual(a, {f: self.get(f) for f in a})

    def test_the_delay_cannot_be_shortened(self):
        self.assertEqual(E.cutoff(NOW, 3), CUT)
        self.assertLess(E.cutoff(NOW, 60), CUT)

    def test_a_missed_file_stops_the_publish(self):
        self.assertEqual(E.check(self.d, CUT, {"ABC", "NEW", "^NSEI"})[:1], ["bars/ABC.json"])



class Neighbours(unittest.TestCase):
    def test_the_trend_card_is_the_engine_s_own(self):
        import random
        import numpy as np
        eng = load("scripts", "engine")
        for n in (30, 60, 199, 200, 230):
            rng, px, rows = random.Random(n), 100.0, []
            for i in range(n):
                o, px = px, px * (1 + rng.gauss(0, 0.02))
                rows.append(["d%03d" % i, o, max(o, px) * 1.01, min(o, px) * 0.99, px, 1000 + i])
            col = lambda k: np.array([float(x[k]) for x in rows])
            want = eng.analyst({"c": col(4), "h": col(2), "l": col(3), "v": col(5)})
            got = E.card(rows)
            for k, v in got.items():
                self.assertAlmostEqual(v, want[k], places=1, msg="%s with %d days" % (k, n)) if v is not None else self.assertIsNone(want[k])
        self.assertIsNone(E.card(rows[:29]))

    def test_the_archive_stores_indian_sessions_only_after_31_days(self):
        A = load("scripts", "archive")
        with tempfile.TemporaryDirectory() as tmp:
            A.BARS = os.path.join(tmp, "bars")
            os.mkdir(A.BARS)
            for sym, tz, n in (("ABC", "IST", 75), ("BTC", "UTC", 288)):
                with open(os.path.join(A.BARS, sym + ".json"), "w") as fh:
                    json.dump({"sym": sym, "tz": tz, "days": [{"d": x, "t": list(range(n)), "b": [[1, 1, 1, 1]] * n} for x in (CUT, "2026-11-25", "2026-12-24", "2026-12-25")]}, fh)
            A.merge_sessions(os.path.join(tmp, "out"), NOW.astimezone(dt.timezone.utc))
            got = {}
            for m in ("india", "crypto"):
                got[m] = []
                for base, _, files in os.walk(os.path.join(tmp, "out", m)):
                    for f in files:
                        with open(os.path.join(base, f)) as fh:
                            got[m] += [d["d"] for d in json.load(fh)]
                got[m].sort()
        self.assertEqual(got, {"india": [CUT], "crypto": [CUT, "2026-11-25", "2026-12-24"]})

    def test_the_cut_runs_before_the_lab_and_the_publish(self):
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        with open(os.path.join(root, ".github", "workflows", "live.yml")) as fh:
            y = fh.read()
        order = [y.index(x) for x in ("scripts/engine.py\n", "scripts/education.py site/data", "scripts/research.py --if", "scripts/five.py --if", "upload-pages-artifact")]
        self.assertEqual(order, sorted(order))
        step = y[y.index("- name: Education cut"):y.index("- name: Strategy Lab")]
        self.assertNotIn("continue-on-error", step)


if __name__ == "__main__":
    unittest.main()
