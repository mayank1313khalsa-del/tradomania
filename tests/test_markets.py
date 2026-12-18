"""India (NSE) and crypto: the market switch in market.py, end to end on saved charts."""
import contextlib
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

from _load import ROOT, FIX

MK = os.path.join(FIX, "markets")
SKILLS = ["trader-alerts", "trader-broker", "trader-budget", "trader-entry", "trader-exit", "trader-news",
          "trader-risk", "trader-scanner", "trader-timemachine"]


def run(script, *args, cwd):
    env = dict(os.environ)
    env.pop("TRADER_MARKET", None)
    p = subprocess.run([sys.executable, os.path.join(ROOT, script)] + list(args), cwd=cwd, env=env,
                       capture_output=True, text=True, timeout=120)
    return p.returncode, p.stdout + p.stderr


class Base(unittest.TestCase):
    market, cfg = None, None

    def setUp(self):
        self.dir = tempfile.mkdtemp()
        os.makedirs(os.path.join(self.dir, "trader"))
        with open(os.path.join(ROOT, "trader-budget", "config.%s.example.json" % self.market)) as fh:
            cfg = json.load(fh)
        cfg.update(self.cfg or {})
        with open(os.path.join(self.dir, "trader", "config.json"), "w") as fh:
            json.dump(cfg, fh)

    def tearDown(self):
        shutil.rmtree(self.dir)

    def run_(self, script, *args):
        return run(script, *args, cwd=self.dir)


class SameMarketFile(unittest.TestCase):
    def test_every_adapted_skill_has_the_same_market_py(self):
        texts = set()
        for s in SKILLS:
            with open(os.path.join(ROOT, s, "market.py")) as fh:
                texts.add(fh.read())
        self.assertEqual(len(texts), 1)

    def test_us_is_the_default(self):
        sys.path.insert(0, os.path.join(ROOT, "trader-entry"))
        import market
        old = os.environ.pop("TRADER_MARKET", None)
        try:
            self.assertEqual(market.name({}), "us")
            self.assertEqual(market.name({"market": "NSE"}), "india")
            self.assertEqual(market.to_yahoo("M&M", "india"), "M&M.NS")
            self.assertEqual(market.to_yahoo("TCS.BO", "india"), "TCS.BO")
            self.assertEqual(market.to_yahoo("BTC", "crypto"), "BTC-USD")
            self.assertEqual(market.to_yahoo("ETH-INR", "crypto"), "ETH-INR")
            self.assertEqual(market.from_yahoo("RELIANCE.NS", "india"), "RELIANCE")
        finally:
            if old is not None:
                os.environ["TRADER_MARKET"] = old


class India(Base):
    market = "india"

    def test_one_trade_end_to_end(self):
        chart = os.path.join(MK, "RELIANCE-2026-10-19-5m.json")
        now = "2026-10-19 10:02"
        code, out = self.run_("trader-entry/entry.py", "check", "RELIANCE", "--offline", chart, "--now", now, "--write")
        self.assertEqual(code, 0, out)
        self.assertIn("Opening range 9:15-9:30", out)
        self.assertIn("TRIGGERED 10:00 AM at \u20b93641.76", out)
        self.assertIn("IST", out)
        self.assertNotIn("New York", out)
        code, out = self.run_("trader-exit/exit.py", "plan", "--from", "trader/entry.json", "--stop", "or-mid",
                              "--target", "1R", "--now", now, "--write")
        self.assertEqual(code, 0, out)
        self.assertIn("Flat by       15:15 IST", out)
        code, out = self.run_("trader-budget/size.py", "--now", now, "--write")
        self.assertIn("Size: 8 shares of RELIANCE", out)
        self.assertIn("\u20b9500 max loss", out)
        code, out = self.run_("trader-risk/check.py", "--now", now)
        self.assertIn("PASS  #1 buy RELIANCE 8 shares", out)
        code, out = self.run_("trader-broker/ticket.py", "show", "--now", now)
        self.assertIn("local paper ledger (no broker)", out)
        self.assertNotIn("place_stock_order", out)
        code, out = self.run_("trader-broker/ticket.py", "approve", "--index", "1", "--reply", "yes", "--now", now)
        self.assertIn("Local paper trade", out)
        with open(os.path.join(self.dir, "trader", "state", "broker.json")) as fh:
            self.assertIn("+05:30", fh.read())

    def test_window_holiday_weekend(self):
        cases = {"2026-10-19 15:05": "no new entries after 15:00 IST",
                 "2026-10-19 16:00": "the session is 09:15 to 15:30",
                 "2026-10-20 10:00": "NSE holiday: Dussehra",
                 "2026-10-24 10:00": "weekend"}
        chart = os.path.join(MK, "RELIANCE-2026-10-19-5m.json")
        self.run_("trader-entry/entry.py", "check", "RELIANCE", "--offline", chart, "--now", "2026-10-19 10:02", "--write")
        self.run_("trader-exit/exit.py", "plan", "--from", "trader/entry.json", "--stop", "or-mid", "--target", "1R",
                  "--now", "2026-10-19 10:02", "--write")
        self.run_("trader-budget/size.py", "--now", "2026-10-19 10:02", "--write")
        for now, want in cases.items():
            code, out = self.run_("trader-risk/check.py", "--now", now, "--no-write")
            self.assertIn(want, out, now)

    def test_clock_and_extra_holidays(self):
        with open(os.path.join(self.dir, "trader", "config.json")) as fh:
            cfg = json.load(fh)
        cfg["holidays"] = {"2027-01-26": "Republic Day"}
        with open(os.path.join(self.dir, "trader", "config.json"), "w") as fh:
            json.dump(cfg, fh)
        code, out = self.run_("trader-alerts/alerts.py", "clock", "--now", "2026-10-19 09:00")
        self.assertIn("Next open: 2026-10-19 09:15 IST", out)
        code, out = self.run_("trader-alerts/alerts.py", "clock", "--now", "2027-01-26 11:00")
        self.assertIn("NSE holiday: Republic Day", out)

    def test_universe_from_nse_list(self):
        csv = os.path.join(self.dir, "EQUITY_L.csv")
        with open(csv, "w") as fh:
            fh.write("SYMBOL,NAME OF COMPANY, SERIES, DATE OF LISTING\nRELIANCE,Reliance,EQ,x\nM&M,Mahindra,EQ,x\n"
                     "FOO,Foo,BE,x\n")
        code, out = self.run_("trader-scanner/scan.py", "universe", "--offline", csv)
        self.assertEqual(code, 0, out)
        with open(os.path.join(self.dir, "trader", "universe.txt")) as fh:
            self.assertEqual([l.split("|")[0] for l in fh.read().split()], ["RELIANCE", "M&M"])

    def test_orb_scan(self):
        chart = os.path.join(MK, "RELIANCE-2026-10-19-5m.json")
        code, out = self.run_("trader-scanner/scan.py", "orb", "--offline", chart, "--now", "2026-10-19 10:15",
                              "--no-write")
        self.assertEqual(code, 0, out)
        self.assertIn("(9:15 AM to 9:30 AM)", out)
        self.assertIn("RELIANCE", out)


class Crypto(Base):
    market = "crypto"

    def test_one_trade_end_to_end(self):
        chart = os.path.join(MK, "BTC-2026-10-19-5m.json")
        now = "2026-10-19 04:12"
        code, out = self.run_("trader-entry/entry.py", "check", "BTC", "--offline", chart, "--now", now, "--write")
        self.assertEqual(code, 0, out)
        self.assertIn("Opening range 0:00-0:15", out)
        self.assertIn("UTC", out)
        code, out = self.run_("trader-exit/exit.py", "plan", "--from", "trader/entry.json", "--stop", "or-mid",
                              "--target", "2R", "--now", now, "--write")
        self.assertEqual(code, 0, out)
        code, out = self.run_("trader-budget/size.py", "--now", now, "--write")
        self.assertIn("0.017123 coins of BTC", out)
        code, out = self.run_("trader-risk/check.py", "--now", now)
        self.assertIn("PASS  #1 buy BTC 0.017123", out)

    def test_weekends_trade(self):
        code, out = self.run_("trader-alerts/alerts.py", "clock", "--now", "2026-10-24 03:00")
        self.assertIn("crypto OPEN", out)

    def test_universe_is_the_coin_list(self):
        code, out = self.run_("trader-scanner/scan.py", "universe")
        self.assertEqual(code, 0, out)
        with open(os.path.join(self.dir, "trader", "universe.txt")) as fh:
            self.assertTrue(fh.read().startswith("BTC|Bitcoin\nETH|Ethereum\n"))


if __name__ == "__main__":
    unittest.main()
