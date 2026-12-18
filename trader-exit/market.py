"""Which market the trader skills work on: us (the original), india (NSE) or crypto.

A copy of this file sits in every trader-* folder, so each skill still works on
its own. Each script calls market.apply(globals()) once at import: for "us"
nothing changes; for "india" and "crypto" it swaps the clock, the calendar,
the session hours and the Yahoo ticker mapping for that market's.

The market comes from, in order:
  1. the TRADER_MARKET environment variable
  2. "market" in trader/config.json (the project's rules file)
  3. "us"

india   NSE cash market. Times are IST (UTC+5:30, no daylight saving). The
        session is 9:15 AM to 3:30 PM, Monday to Friday, minus NSE holidays.
        Tickers are NSE symbols (RELIANCE, TCS, M&M); Yahoo calls them
        RELIANCE.NS. A ticker that already ends in .NS or .BO (BSE) is kept.
        Amounts are rupees.
crypto  24/7. Times are UTC and each day runs 00:00 to 24:00 UTC (5:30 AM to
        5:30 AM IST), the same day Yahoo's daily candles use. Tickers are coins
        (BTC, ETH, SOL); Yahoo calls them BTC-USD. A ticker with a dash
        (BTC-INR, ETH-USDT) is kept. Amounts are US dollars; fractional
        quantities are fine.

Holidays: config "holidays": {"2027-01-26": "Republic Day", ...} adds days to
the built-in list (NSE publishes each year's list in December).
"""

import datetime
import json
import os
import re
import sys

# NSE equity segment trading holidays for 2026 (NSE circular, published December 2025).
NSE_HOLIDAYS = {
    "2026-01-26": "Republic Day",
    "2026-03-03": "Holi",
    "2026-03-26": "Shri Ram Navami",
    "2026-03-31": "Shri Mahavir Jayanti",
    "2026-04-03": "Good Friday",
    "2026-04-14": "Dr. Baba Saheb Ambedkar Jayanti",
    "2026-05-01": "Maharashtra Day",
    "2026-05-28": "Bakri Id",
    "2026-06-26": "Muharram",
    "2026-09-14": "Ganesh Chaturthi",
    "2026-10-02": "Mahatma Gandhi Jayanti",
    "2026-10-20": "Dussehra",
    "2026-11-10": "Diwali Balipratipada",
    "2026-11-24": "Prakash Gurpurb Sri Guru Nanak Dev",
    "2026-12-25": "Christmas",
}

PROFILES = {
    "india": {
        "label": "India (NSE)", "exchange": "NSE", "site": "nseindia.com", "tz": "IST", "offset": 5.5,
        "open": datetime.time(9, 15), "close": datetime.time(15, 30), "weekends": False,
        "holidays": NSE_HOLIDAYS, "years": (2026,), "currency": "\u20b9", "fractional": False,
        "session_bars": 75,  # 9:15 to 15:30 in 5-minute bars
        "defaults": {"no_entries_before": "09:30", "no_entries_after": "15:00", "flat_by": "15:15"},
    },
    "crypto": {
        "label": "Crypto (24/7, UTC days)", "exchange": "crypto", "site": "", "tz": "UTC", "offset": 0,
        "open": datetime.time(0, 0), "close": datetime.time(23, 59, 59), "weekends": True,
        "holidays": {}, "years": tuple(range(2000, 2100)), "currency": "$", "fractional": True,
        "session_bars": 288,  # a whole UTC day in 5-minute bars
        "defaults": {"no_entries_before": "00:15", "no_entries_after": "23:00", "flat_by": "23:45"},
    },
}

CONFIG = "trader/config.json"


def read_config(path=CONFIG):
    try:
        with open(path, encoding="utf-8") as fh:
            cfg = json.load(fh)
        return cfg if isinstance(cfg, dict) else {}
    except (OSError, ValueError):
        return {}


def name(cfg=None):
    m = os.environ.get("TRADER_MARKET")
    if not m:
        m = (read_config() if cfg is None else cfg).get("market")
    m = str(m or "us").strip().lower()
    if m in ("in", "nse", "bse", "indian", "india"):
        return "india"
    if m in ("crypto", "cryptocurrency", "coins"):
        return "crypto"
    return "us"


# ---------------------------------------------------------------- tickers

def to_yahoo(sym, market):
    s = str(sym).strip().upper()
    if not s or s.startswith("^") or market == "us":
        return s
    if market == "india":
        if s.endswith((".NS", ".BO")):
            return s
        return s + ".NS"
    if market == "crypto":
        return s if "-" in s else s + "-USD"
    return s


def from_yahoo(ysym, market):
    s = str(ysym).strip().upper()
    if market == "india" and s.endswith(".NS"):
        return s[:-3]
    if market == "crypto" and s.endswith("-USD"):
        return s[:-4]
    return s


# ---------------------------------------------------------------- text

def translator(market):
    """Rewrites the US wording in what the scripts print."""
    p = PROFILES[market]
    tz = p["tz"]
    subs = [
        (re.compile(r"New York time"), tz),
        (re.compile(r"New York"), tz),
        (re.compile(r"\bET\b"), tz),
        (re.compile(r"\bNYSE\b"), p["exchange"]),
        (re.compile(r"nyse\.com"), p["site"] or "your exchange"),
        (re.compile(r"US-listed"), p["label"]),
    ]
    if market == "crypto":  # coins, not shares
        subs += [(re.compile(r"([\d,]+)\+ shares"), r"$\1+ volume"),
                 (re.compile(r"\bwhole shares\b"), "coins (6 decimals)"), (re.compile(r"\bshares\b"), "coins"),
                 (re.compile(r"\bshare\b"), "coin")]
    if p["currency"] != "$":
        subs.append((re.compile(r"\$(?=[\d{\-(])"), p["currency"]))

    def tr(text):
        for rx, rep in subs:
            text = rx.sub(rep, text)
        return text
    return tr


class _Out(object):
    def __init__(self, stream, tr):
        self._s, self._tr = stream, tr

    def write(self, text):
        return self._s.write(self._tr(text) if isinstance(text, str) else text)

    def __getattr__(self, k):
        return getattr(self._s, k)


# ---------------------------------------------------------------- apply

def apply(g, cfg=None):
    """Rebind the clock, calendar and ticker functions in a script's globals."""
    cfg = read_config() if cfg is None else cfg
    market = name(cfg)
    g["MARKET"] = market
    if market == "us":
        return market
    p = PROFILES[market]
    hol = dict(p["holidays"])
    extra = cfg.get("holidays")
    if isinstance(extra, dict):
        hol.update({str(k): str(v) for k, v in extra.items()})
    elif isinstance(extra, list):
        hol.update({str(k): "holiday" for k in extra})
    years = tuple(sorted(set(p["years"]) | {int(k[:4]) for k in hol if k[:4].isdigit()}))
    off = p["offset"]

    def eastern_offset(utc):
        return off

    def to_eastern(utc):
        return utc.replace(tzinfo=None) + datetime.timedelta(hours=off)

    def eastern_to_utc(local):
        return local.replace(tzinfo=None) - datetime.timedelta(hours=off)

    def trading_day(d):
        if not p["weekends"] and d.weekday() >= 5:
            return False, "weekend"
        h = hol.get(d.isoformat())
        if h:
            return False, "%s holiday: %s" % (p["exchange"], h)
        return True, ""

    def ysym(sym):
        return to_yahoo(sym, market)

    for k, v in (("eastern_offset", eastern_offset), ("to_eastern", to_eastern),
                 ("eastern_to_utc", eastern_to_utc), ("trading_day", trading_day)):
        if k in g:
            g[k] = v
    for k in ("yahoo_symbol", "to_yahoo"):
        if k in g:
            g[k] = ysym
    g["ysym"] = ysym
    g["from_ysym"] = lambda y: from_yahoo(y, market)
    if "OPEN" in g:
        g["OPEN"] = p["open"]
    if "CLOSE" in g:
        g["CLOSE"] = p["close"]
    if "EARLY" in g:
        g["EARLY"] = datetime.time(23, 59, 59, 999999)  # no early closes outside the US
    if "NYSE_HOLIDAYS" in g:
        g["NYSE_HOLIDAYS"] = hol
    if "NYSE_EARLY_CLOSE" in g:
        g["NYSE_EARLY_CLOSE"] = {}
    if "CALENDAR_YEARS" in g:
        g["CALENDAR_YEARS"] = years
    if "OPEN_MIN" in g:
        g["OPEN_MIN"] = p["open"].hour * 60 + p["open"].minute
    if "CLOSE_MIN" in g:
        g["CLOSE_MIN"] = g.get("OPEN_MIN", 0) + 5 * p["session_bars"]
    if "EARLY_MIN" in g:
        g["EARLY_MIN"] = g.get("CLOSE_MIN", 0)
    if "SESSION_BARS" in g:
        g["SESSION_BARS"] = p["session_bars"]
    if "TICKER" in g:  # NSE: M&M, BAJAJ-AUTO, 3MINDIA; crypto: BTC, 1INCH, BTC-INR
        g["TICKER"] = re.compile(r"^[A-Z0-9][A-Z0-9&\-]{0,19}(\.(NS|BO))?$")
    if isinstance(g.get("DEFAULTS"), dict):
        for k, v in p["defaults"].items():
            if k in g["DEFAULTS"]:
                g["DEFAULTS"][k] = v
        if "fractional" in g["DEFAULTS"]:
            g["DEFAULTS"]["fractional"] = p["fractional"]
    g["MARKET_PROFILE"] = p
    if not os.environ.get("TRADER_NO_TRANSLATE"):
        tr = translator(market)
        if not isinstance(sys.stdout, _Out):
            sys.stdout = _Out(sys.stdout, tr)
        if not isinstance(sys.stderr, _Out):
            sys.stderr = _Out(sys.stderr, tr)
    return market
