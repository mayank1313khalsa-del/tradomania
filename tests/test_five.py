"""The top-five bot (scripts/five.py): no look-ahead, honest money maths, and the publishing delay."""
import copy
import datetime as dt
import random
import unittest

from _load import load

F = load("scripts", "five")


def series(seed, n=900, drift=0.0004, start=dt.date(2018, 1, 1)):
    rng, px, d, out = random.Random(seed), 100.0, start, []
    while len(out) < n:
        if d.weekday() < 5:
            o = px * (1 + rng.gauss(0, 0.003))
            px = o * (1 + rng.gauss(drift, 0.012))
            out.append([d.isoformat(), o, px, 1e7 * (1 + rng.random())])
        d += dt.timedelta(days=1)
    return out


def market(name="india", n=12, **kw):
    data = {"S%02d" % i: series(i, drift=0.0001 * i, **kw) for i in range(n)}
    return F.Market(name, data, series(99, **kw))


class Decisions(unittest.TestCase):
    def test_later_prices_never_change_an_earlier_decision(self):
        a = market()
        d = a.decide[-8]
        data, index = copy.deepcopy(a.data), copy.deepcopy(a.index)
        for rows in list(data.values()) + [index]:
            for r in rows:
                if r[0] > d:
                    r[1] *= 7.0
                    r[2] *= 0.2
        b = F.Market("india", data, index)
        self.assertEqual(a.feats(d), b.feats(d))
        for v in F.VARIANTS.values():
            wa = F.choose(a.feats(d), v, F.regime_ok(a.index, a.ipos, d))
            self.assertEqual(wa, F.choose(b.feats(d), v, F.regime_ok(b.index, b.ipos, d)))

    def test_at_most_five_names_and_never_borrowed_money(self):
        m = market()
        for d in m.decide[-15:]:
            for v in F.VARIANTS.values():
                w = F.choose(m.feats(d), v, True)
                self.assertLessEqual(len(w), F.TOP)
                self.assertLessEqual(sum(w.values()), 1 + 1e-9)
                self.assertTrue(all(x > 0 and m.feats(d)[s]["mom12"] > 0 for s, x in w.items()))

    def test_regime_veto_means_cash(self):
        m = market()
        self.assertEqual(F.choose(m.feats(m.decide[-1]), F.VARIANTS["committee_regime"], False), {})

    def test_under_a_year_of_history_is_not_ranked(self):
        self.assertIsNone(F.features(series(1), 251))
        self.assertIsNotNone(F.features(series(1), 252))


class Money(unittest.TestCase):
    def test_one_name_without_costs_is_the_price_change_open_to_open(self):
        m = market()
        r = m.run(lambda d, f: {"S03": 1.0}, m.decide[14][:7], cost=False)
        ds = [d for d, _ in r["curve"]]
        want = m.next_open("S03", ds[-1]) / m.next_open("S03", ds[0])
        self.assertAlmostEqual(r["curve"][-1][1] / r["curve"][0][1], want, places=9)

    def test_costs_always_lower_the_result(self):
        for name in ("india", "crypto"):
            m = market(name)
            first = m.decide[14][:7]
            net, gross = m.variant("momentum", first), m.variant("momentum", first, cost=False)
            self.assertLess(net["curve"][-1][1], gross["curve"][-1][1])

    def test_holding_cash_changes_nothing(self):
        m = market()
        r = m.run(lambda d, f: {}, m.decide[14][:7])
        self.assertTrue(all(x == 0 for _, x in r["months"]))

    def test_stats_on_known_months(self):
        s = F.stats({"months": [("m", x) for x in (0.1, -0.5, 0.2, 0.0, 0.0, 0.0)], "turnover": 0})
        self.assertAlmostEqual(s["total"], 1.1 * 0.5 * 1.2 - 1)
        self.assertAlmostEqual(s["max_dd"], 0.5)

    def test_no_difference_is_never_called_a_lead(self):
        a = [("%04d" % i, 0.01 * (i % 3)) for i in range(40)]
        b = F.boot_diff(a, a, n=200)
        self.assertEqual((b["lo"], b["hi"], b["p"]), (0, 0, 1))


class Publishing(unittest.TestCase):
    def test_indian_names_are_at_least_31_days_old(self):
        self.assertGreaterEqual(F.LAG_DAYS["india"], 31)
        now = dt.datetime(2026, 12, 25, tzinfo=dt.timezone.utc)
        dates = ["2026-09-30", "2026-10-30", "2026-11-24", "2026-11-25", "2026-12-24"]
        self.assertEqual(F.lagged(dates, "india", now), "2026-11-24")
        self.assertEqual(F.lagged(dates, "crypto", now), "2026-12-24")

    def test_the_published_page_data_stops_at_the_lagged_day(self):
        m = market(start=dt.date.today() - dt.timedelta(days=1300), n=6)
        names = {s: s for s in m.data}
        d, five, _, rows = F.today(m, "momentum", names, names)
        self.assertLessEqual(d, (dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=31)).strftime("%Y-%m-%d"))
        i = m.pos["S01"][d]
        want = m.data["S01"][i][2] / m.data["S01"][i - 21][2] - 1
        self.assertAlmostEqual(next(r for r in rows if r["sym"] == "S01")["r1"], want, places=4)

    def test_a_bad_print_cuts_the_history_before_it(self):
        rows = series(1, n=50)
        for r in rows[20:]:
            r[2] *= 0.1
        self.assertEqual(F.clean(rows)[0][0], rows[20][0])


if __name__ == "__main__":
    unittest.main()
