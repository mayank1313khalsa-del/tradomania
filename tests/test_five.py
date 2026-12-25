"""The house bot (scripts/five.py) and the simulator it shares with the Bot Studio (scripts/panel.py):
no look-ahead, honest money maths, and the publishing delay."""
import copy
import datetime as dt
import random
import unittest

from _load import load

F = load("scripts", "five")
P = F.P
FEE = {"buy": 0.0022, "sell": 0.0021, "flat": 15.34}
FREE = {"buy": 0.0, "sell": 0.0, "flat": 0.0}
RULE = {"votes": ["m12"], "n": 5, "trend": 0, "up": 0, "regime": 0, "size": "equal", "keep": 0, "cap": 0, "every": 1}


def series(seed, n=900, drift=0.0004, start=dt.date(2018, 1, 1)):
    rng, px, d, out = random.Random(seed), 100.0, start, []
    while len(out) < n:
        if d.weekday() < 5:
            o = px * (1 + rng.gauss(0, 0.003))
            px = o * (1 + rng.gauss(drift, 0.012))
            out.append([d.isoformat(), o, px, 1e7 * (1 + rng.random())])
        d += dt.timedelta(days=1)
    return out


def raw(names=12, n=900, **kw):
    return {"S%02d" % i: series(i, n, 0.0001 * i, **kw) for i in range(names)}, series(99, n, **kw)


def panel(data, index):
    meta = {s: (s, "ABC"[int(s[1:]) % 3]) for s in data}
    return P.build(data, index, F.month_ends([r[0] for r in index]), meta, F.features)


class NoLookAhead(unittest.TestCase):
    def test_later_prices_never_change_an_earlier_decision(self):
        data, index = raw()
        a = panel(data, index)
        t = len(a["dates"]) - 8
        d2, i2 = copy.deepcopy(data), copy.deepcopy(index)
        for rows in list(d2.values()) + [i2]:
            for r in rows:
                if r[0] > a["dates"][t]:
                    r[1], r[2] = r[1] * 7.0, r[2] * 0.2
        b = panel(d2, i2)
        self.assertEqual(P.eligible(a, t), P.eligible(b, t))
        for rule in F.FAMILY[::7]:
            self.assertEqual(P.pick(a, t, rule), P.pick(b, t, rule))

    def test_the_yearly_choice_uses_only_months_that_had_ended(self):
        rng = random.Random(3)
        returns = [[rng.gauss(0.01, 0.05) for _ in range(80)] for _ in F.FAMILY]
        later = [r[:50] + [rng.gauss(0, 1) for _ in r[50:]] for r in returns]
        self.assertEqual(F.choose_rules(returns, 50), F.choose_rules(later, 50))
        self.assertEqual(len(F.choose_rules(returns, 50)), F.KEEP_RULES)

    def test_walk_forward_never_sees_the_future(self):
        data, index = raw(n=1900, start=dt.date(2014, 1, 1))
        a = panel(data, index)
        start, rules, run = F.walk_forward(a, FEE, 1e5)
        first = next(t for t in range(len(a["dates"])) if len(P.eligible(a, t)) >= 8)
        self.assertGreaterEqual(start, first + F.MIN_MONTHS)
        t = start + 14
        d2, i2 = copy.deepcopy(data), copy.deepcopy(index)
        for rows in list(d2.values()) + [i2]:
            for r in rows:
                if r[0] > a["dates"][t]:
                    r[1], r[2] = r[1] * 3.0, r[2] * 0.3
        s2, rules2, run2 = F.walk_forward(panel(d2, i2), FEE, 1e5)
        self.assertEqual(start, s2)
        for k in range(start, t + 1):
            self.assertEqual(rules[k], rules2[k])
        self.assertEqual(run["months"][:t - start - 1], run2["months"][:t - start - 1])

    def test_the_rules_change_only_in_december(self):
        a = panel(*raw(n=1900, start=dt.date(2014, 1, 1)))
        start, rules, _ = F.walk_forward(a, FEE, 1e5)
        for t in range(start + 1, len(a["dates"])):
            if a["dates"][t][5:7] != "12":
                self.assertIs(rules[t], rules[t - 1])

    def test_under_a_year_of_history_is_not_ranked(self):
        self.assertIsNone(F.features(series(1), 251))
        self.assertIsNotNone(F.features(series(1), 252))


class Money(unittest.TestCase):
    def setUp(self):
        self.p = panel(*raw())
        self.T = len(self.p["dates"]) - 1

    def test_one_name_without_costs_is_the_price_change_open_to_open(self):
        r = P.simulate(self.p, FREE, lambda t, held: {3: 1.0}, 14, self.T, 1.0)
        o = self.p["syms"][3]["o"]
        self.assertAlmostEqual(r["curve"][-1][1], o[self.T] / o[14], places=9)

    def test_costs_always_lower_the_result(self):
        for rule in F.FAMILY[::9]:
            net, gross = (P.run_rule(self.p, f, rule, 14, self.T, 1e5)["curve"][-1][1] for f in (FEE, FREE))
            self.assertLessEqual(net, gross)

    def test_holding_cash_changes_nothing(self):
        r = P.simulate(self.p, FEE, lambda t, held: {}, 14, self.T, 1e5)
        self.assertTrue(all(x == 0 for _, x in r["months"]))

    def test_the_blend_never_borrows(self):
        for t in range(14, self.T, 3):
            w = F.blend(self.p, t, F.FAMILY[::5])
            self.assertLessEqual(sum(w.values()), 1 + 1e-9)
            self.assertTrue(all(x > 0 for x in w.values()))

    def test_a_falling_index_means_cash_for_a_rule_that_asks_for_it(self):
        self.p["index"]["up"][20] = 0
        self.assertEqual(P.pick(self.p, 20, dict(RULE, regime=1)), {})
        self.assertEqual(len(P.pick(self.p, 20, RULE)), 5)

    def test_the_sector_limit_holds(self):
        w = P.pick(self.p, 20, dict(RULE, n=6, cap=1))
        self.assertEqual(len({self.p["syms"][i]["sector"] for i in w}), len(w))

    def test_stats_on_known_months(self):
        s = P.stats({"months": [("m", x) for x in (0.1, -0.5, 0.2, 0.0, 0.0, 0.0)], "turnover": 0})
        self.assertAlmostEqual(s["total"], 1.1 * 0.5 * 1.2 - 1)
        self.assertAlmostEqual(s["max_dd"], 0.5)

    def test_no_difference_is_never_called_a_lead(self):
        a = [("%04d" % i, 0.01 * (i % 3)) for i in range(40)]
        b = F.boot_diff(a, a, n=200)
        self.assertEqual((b["lo"], b["hi"], b["p"]), (0, 0, 1))


class Publishing(unittest.TestCase):
    def test_indian_prices_are_at_least_31_days_old(self):
        self.assertGreaterEqual(F.LAG_DAYS["india"], 31)
        now = dt.datetime(2026, 12, 25, tzinfo=dt.timezone.utc)
        rows = [[d, 1, 1, 1] for d in ("2026-09-30", "2026-10-30", "2026-11-24", "2026-11-25", "2026-12-24")]
        self.assertEqual(F.cut(rows, F.lag_limit("india", now))[-1][0], "2026-11-24")
        self.assertEqual(F.cut(rows, F.lag_limit("crypto", now))[-1][0], "2026-12-24")

    def test_a_decision_day_needs_a_following_session(self):
        days = ["2026-09-29", "2026-09-30", "2026-10-01", "2026-10-30"]
        self.assertEqual(F.month_ends(days), ["2026-09-30"])

    def test_a_bad_print_cuts_the_history_before_it(self):
        rows = series(1, n=50)
        for r in rows[20:]:
            r[2] *= 0.1
        self.assertEqual(F.clean(rows)[0][0], rows[20][0])


if __name__ == "__main__":
    unittest.main()
