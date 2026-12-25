"""Company results: units, currencies, missing figures and the years kept between runs."""
import json
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
import results  # noqa: E402


def series(kind, rows, cur="INR", period="12M"):
    return {"meta": {"type": [kind]}, kind: [None if v is None else {"asOfDate": d, "periodType": period, "currencyCode": cur, "reportedValue": {"raw": v}} for d, v in rows]}


class Results(unittest.TestCase):
    def test_rupees_become_crore_and_gaps_stay_empty(self):
        r = results.shape([series("annualNetIncome", [("2025-03-31", 2.44649e10), ("2026-03-31", 3.51171e10)]),
                           series("annualOperatingRevenue", [None, ("2026-03-31", 1e10)][1:]), series("annualTotalRevenue", [("2025-03-31", 5e9), ("2026-03-31", 6e9)]),
                           series("quarterlyNetIncome", [("2026-09-30", 1.08408e10)], period="3M")])
        self.assertEqual(r["y"]["2026-03-31"], {"np": 3511.71, "rev": 1000.0})
        self.assertEqual(r["y"]["2025-03-31"], {"np": 2446.49, "rev": 500.0})   # the second name fills in only where the first is missing
        self.assertEqual(r["q"], {"2026-09-30": {"np": 1084.08}})

    def test_wrong_period_or_mixed_currency_is_dropped(self):
        r = results.shape([series("annualNetIncome", [("2026-03-31", 1e10)]), series("annualPretaxIncome", [("2026-03-31", 1e10)], cur="USD"),
                           series("quarterlyNetIncome", [("2026-09-30", 1e10)], period="12M")])
        self.assertEqual(r["y"], {"2026-03-31": {"np": 1000.0}})
        self.assertEqual(r["q"], {})

    def test_a_dollar_reporter_is_marked(self):
        r = results.shape([series("annualNetIncome", [("2026-03-31", 3.3e9)], cur="USD")])
        self.assertEqual((r["cur"], r["y"]["2026-03-31"]["np"]), ("USD", 3300.0))
        self.assertEqual(results.merge(r, None, None)["cur"], "USD")
        self.assertNotIn("2025-03-31", results.merge(r, {"y": {"2025-03-31": {"np": 1}}}, None)["y"])   # rupee rows never sit beside dollar rows

    def test_old_years_are_kept_and_new_figures_win(self):
        out = results.merge({"cur": "INR", "y": {"2026-03-31": {"np": 5}}, "q": {}}, {"y": {"2022-03-31": {"np": 1}, "2026-03-31": {"np": 4}}, "q": {}},
                            {"2022-03-31": {"np": 9}, "2021-03-31": {"np": -2, "std": 1}})
        self.assertEqual(out["y"], {"2021-03-31": {"np": -2, "std": 1}, "2022-03-31": {"np": 1}, "2026-03-31": {"np": 5}})

    def test_a_failed_company_keeps_its_last_figures(self):
        def get(s):
            raise RuntimeError("refused")
        rows, failed = results.build(["A"], get=get, old={"A": {"y": {"2026-03-31": {"np": 5}}, "q": {}}})
        self.assertEqual((rows["A"]["y"]["2026-03-31"]["np"], failed), (5, ["A"]))

    def test_hand_checked_years_add_up_and_name_their_source(self):
        with open(os.path.join(ROOT, "scripts", "results_checked.json")) as fh:
            doc = json.load(fh)
        for sym, ys in doc.items():
            for d, v in ys.items():
                self.assertRegex(d, r"^20\d\d-\d\d-\d\d$")
                self.assertTrue(v["src"], sym)
                self.assertEqual(v["pbt"] - v["tax"], v["np"], sym + d)

    def test_the_workflow_collects_results_before_the_state_is_saved(self):
        with open(os.path.join(ROOT, ".github", "workflows", "live.yml")) as fh:
            s = fh.read()
        self.assertLess(s.index("scripts/results.py"), s.index("Save the paper portfolio"))


if __name__ == "__main__":
    unittest.main()
