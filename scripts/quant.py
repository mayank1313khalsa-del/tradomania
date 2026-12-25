"""Tradomania's one calculation spec for money (docs/engine/CALC_SPEC.md), in Python.

site/js/core/quant.js is the same spec in JavaScript; webtests/gen_fixtures.py writes cases from
this file and webtests/suites/quant.js checks the browser gets the same numbers. Change both
together and bump VERSION.

What is here:
  costs       the charges of one fill (the schedule in site/js/core/fin.js, checked 2026-12-18)
  execution   the price a simulated order gets: half-spread, slippage, size impact, ticks, gaps
  trade_net   one trade from plan to exit: fills, costs, gross and net, in money and in R
  dist_stats  the shape of a set of net R outcomes: mean, median, loss chance, expected shortfall
  sizing      the smallest of four limits (trader-budget/size.py and fin.js sizePosition)
  bootstrap   uncertainty of a mean from independent sessions (stationary bootstrap by day)

No numpy here, so the tests and the skills can import it anywhere. Python 3.8 or newer.
"""
import math
from decimal import Decimal

VERSION = "calc-3.0.0"
EPS = 2.220446049250313e-16  # Number.EPSILON, so rounding matches JavaScript bit for bit

# ---------------------------------------------------------------- charges (fin.js)
INDIA_COSTS = {
    "intraday": {"brokerage_pct": 0.0003, "brokerage_cap": 20.0, "stt_buy_pct": 0.0, "stt_sell_pct": 0.00025,
                 "stamp_buy_pct": 0.00003, "dp_sell": 0.0},
    "delivery": {"brokerage_pct": 0.0, "brokerage_cap": 0.0, "stt_buy_pct": 0.001, "stt_sell_pct": 0.001,
                 "stamp_buy_pct": 0.00015, "dp_sell": 13.0},
    "exchange_pct": 0.0000297, "sebi_pct": 0.000001, "gst_pct": 0.18,
}
CRYPTO_FEE_PCT = 0.001

# ---------------------------------------------------------------- execution (paper.js LIMITS)
EXEC = {
    "india": {"half_spread_bps": 3.0, "base_slip_bps": 2.0, "impact_per_turnover_bps": 10.0,
              "default_impact_bps": 5.0, "max_impact_bps": 60.0},
    # no free order book in research: half a tick or 1 bp, whichever is larger, plus 1 bp of slippage
    "crypto": {"min_half_spread_bps": 1.0, "base_slip_bps": 1.0, "max_impact_bps": 60.0},
    "demo": {"half_spread_bps": 3.0, "base_slip_bps": 0.0},
}
# NSE cash-market tick sizes by price band (NSE circular 33/2025, from 15 Apr 2025)
NSE_TICKS = [(250.0, 0.01), (1000.0, 0.05), (5000.0, 0.10), (10000.0, 0.50), (20000.0, 1.00), (float("inf"), 5.00)]
# gates for an automated paper entry (docs/engine/CALC_SPEC.md, "Gates")
GATES = {"max_cost_r": 0.25, "min_ticks": 3, "min_oos_trades": 8, "min_pooled_trades": 60, "pooled_alpha": 0.10}


def js_round(v, d=2):
    """util.js round(): Math.round((v + EPSILON) * 10^d) / 10^d."""
    k = 10.0 ** d
    return math.floor((v + EPS) * k + 0.5) / k


def nse_tick(price):
    for top, tick in NSE_TICKS:
        if price < top:
            return tick
    return 5.0


def tick_for(market, price, tick=None):
    """The tick for a price: the given one (crypto from the exchange), NSE's band, or an estimate."""
    if tick and tick > 0:
        return float(tick)
    if market == "india":
        return nse_tick(price)
    if price <= 0:
        return 1e-8
    # crypto without exchange data: five significant digits, the usual Binance precision
    return 10.0 ** (math.floor(math.log10(price)) - 4)


def to_tick(px, tick, mode="near"):
    """A price on the tick grid. mode 'down', 'up' or 'near'."""
    if not (tick > 0):
        return px
    n = px / tick
    n = math.floor(n + 1e-9) if mode == "down" else math.ceil(n - 1e-9) if mode == "up" else math.floor(n + 0.5 + 1e-9)
    dec = max(0, -int(math.floor(math.log10(tick) + 1e-12))) + 2
    return round(n * tick, dec)


# ---------------------------------------------------------------- charges of one fill
def fill_costs(market, side, qty, price, product="intraday", dp_once=True):
    """Total charges of one fill, rounded to 4 places as fin.js fillCosts does."""
    value = abs(qty * price)
    if not (value > 0):
        return 0.0
    if market == "india":
        p = INDIA_COSTS["delivery" if product == "delivery" else "intraday"]
        brokerage = min(p["brokerage_cap"], value * p["brokerage_pct"]) if p["brokerage_cap"] else value * p["brokerage_pct"]
        stt = value * (p["stt_buy_pct"] if side == "buy" else p["stt_sell_pct"])
        exchange = value * INDIA_COSTS["exchange_pct"]
        sebi = value * INDIA_COSTS["sebi_pct"]
        stamp = value * p["stamp_buy_pct"] if side == "buy" else 0.0
        dp = p["dp_sell"] if side == "sell" and dp_once else 0.0
        gst = (brokerage + exchange + sebi + dp) * INDIA_COSTS["gst_pct"]
        return js_round(brokerage + stt + exchange + sebi + stamp + gst + dp, 4)
    if market == "crypto":
        return js_round(value * CRYPTO_FEE_PCT, 4)
    return 0.0


# ---------------------------------------------------------------- execution
def exec_bps(market, side, qty, ref, liq=None, tick=None):
    """Basis points a market order pays over (buy) or under (sell) the reference price."""
    liq = liq or {}
    if market == "india":
        e = EXEC["india"]
        five = liq.get("avg5m_value") or 0
        value = qty * ref
        impact = min(e["max_impact_bps"], e["impact_per_turnover_bps"] * value / five) if five > 0 else e["default_impact_bps"]
        return e["half_spread_bps"] + e["base_slip_bps"] + impact
    if market == "crypto":
        e = EXEC["crypto"]
        t = tick_for("crypto", ref, tick)
        half = max(e["min_half_spread_bps"], 0.5 * t / ref * 1e4) if ref > 0 else e["min_half_spread_bps"]
        return half + e["base_slip_bps"]
    e = EXEC["demo"]
    return e["half_spread_bps"] + e["base_slip_bps"]


def market_fill(market, side, qty, ref, liq=None, tick=None):
    """The price a simulated market order fills at, before rounding to a tick."""
    bps = exec_bps(market, side, qty, ref, liq, tick)
    return ref * (1 + bps / 1e4) if side == "buy" else ref * (1 - bps / 1e4)


def exit_fill(market, kind, qty, level, bar_open=None, close=None, liq=None, tick=None):
    """Where a long position's exit fills.
    kind 'stop':   a stop-market order: at the stop, or at the bar's open when it opened below (a gap),
                   then a market sell's spread and slippage.
    kind 'target': a resting limit: at the target, or at the open when it opened above.
    kind 'time':   a market sell at the close (the flat-by or end of the window)."""
    if kind == "stop":
        ref = min(level, bar_open) if bar_open is not None else level
        return market_fill(market, "sell", qty, ref, liq, tick), ref < level
    if kind == "target":
        return (max(level, bar_open) if bar_open is not None else level), False
    return market_fill(market, "sell", qty, close, liq, tick), False


def trade_net(market, qty, entry_ref, stop, kind, level=None, bar_open=None, close=None, liq=None, tick=None,
              product="intraday"):
    """One long trade: planned at entry_ref with a stop, exiting by `kind`. Returns money and R.
    1R is the money planned at risk: qty x (entry_ref - stop)."""
    risk_money = qty * (entry_ref - stop)
    e_fill = market_fill(market, "buy", qty, entry_ref, liq, tick)
    x_fill, gapped = exit_fill(market, kind, qty, level if level is not None else stop, bar_open, close, liq, tick)
    gross = (x_fill - e_fill) * qty
    costs = fill_costs(market, "buy", qty, e_fill, product) + fill_costs(market, "sell", qty, x_fill, product)
    net = gross - costs
    return {"entry_fill": e_fill, "exit_fill": x_fill, "gapped": gapped, "gross": gross, "costs": costs, "net": net,
            "r_gross": gross / risk_money if risk_money > 0 else float("nan"),
            "r_net": net / risk_money if risk_money > 0 else float("nan")}


def plan_economics(market, qty, entry, stop, target, liq=None, tick=None, product="intraday"):
    """The two clean outcomes of a plan, after every cost: the net gain at the target and the net loss
    at the stop (no gap), the net reward to risk, and the share of decided trades that must reach the
    target to break even."""
    win = trade_net(market, qty, entry, stop, "target", target, None, None, liq, tick, product)
    loss = trade_net(market, qty, entry, stop, "stop", stop, None, None, liq, tick, product)
    W, L = win["net"], -loss["net"]
    flat = trade_net(market, qty, entry, stop, "time", None, None, entry, liq, tick, product)
    risk_money = qty * (entry - stop)
    return {"win_net": W, "loss_net": L, "rr_net": W / L if L > 0 else float("nan"),
            "breakeven": L / (W + L) if W > 0 and L > 0 else (1.0 if W <= 0 else 0.0),
            # friction: what a round trip at an unchanged price loses (charges, spread and slippage), in R
            "cost_r": -flat["net"] / risk_money if risk_money > 0 else float("inf"),
            "capital": qty * win["entry_fill"]}


# ---------------------------------------------------------------- distributions
def quantile(sorted_xs, q):
    """Linear interpolation between order statistics (util.js quantile)."""
    n = len(sorted_xs)
    if not n:
        return float("nan")
    p = (n - 1) * q
    b = int(math.floor(p))
    r = p - b
    return sorted_xs[b] + r * (sorted_xs[b + 1] - sorted_xs[b]) if b + 1 < n else sorted_xs[b]


def dist_stats(xs, tail=0.05):
    """Mean, median, spread and the left tail of a set of net R outcomes.
    es: expected shortfall, the mean of the worst `tail` share. mc_se: the Monte Carlo standard error
    of the mean, which measures simulation noise only, never how right the model is."""
    xs = [x for x in xs if x == x]
    n = len(xs)
    if not n:
        return {"n": 0}
    s = sorted(xs)
    mean = sum(s) / n
    var = sum((x - mean) ** 2 for x in s) / (n - 1) if n > 1 else 0.0
    k = max(1, int(math.ceil(tail * n)))
    return {"n": n, "mean": mean, "median": quantile(s, 0.5), "sd": math.sqrt(var), "mc_se": math.sqrt(var / n),
            "p_loss": sum(1 for x in s if x < 0) / n, "es": sum(s[:k]) / k, "q05": quantile(s, 0.05),
            "q25": quantile(s, 0.25), "q75": quantile(s, 0.75), "q95": quantile(s, 0.95), "min": s[0], "max": s[-1]}


# ---------------------------------------------------------------- sizing (fin.js sizePosition)
def _decimals(x):
    """Digits after the point in JavaScript's String(x): fixed notation between 1e-7 and 1e21."""
    x = float(x)
    t = repr(x)
    if "e" in t or "E" in t:
        if abs(x) < 1e-7 or abs(x) >= 1e21:
            return 99
        t = format(Decimal(t), "f")
    if "." in t:
        t = t.rstrip("0").rstrip(".")
    i = t.find(".")
    return 0 if i < 0 else len(t) - i - 1


def size_position(entry, stop, rules, cash=float("inf"), fractional=False):
    """The largest size inside four limits: max loss / risk per unit, the position cap, the max order
    and the cash after the buffer. Whole shares, or 6 decimals for crypto."""
    dd = max(_decimals(entry), _decimals(stop))
    risk = round(entry - stop, dd) if dd <= 10 else entry - stop
    budget = float(rules["budget"])
    buffer = round(budget * float(rules.get("cash_buffer_pct") or 0) / 100, 2)
    avail = max(0.0, round(min(budget, cash) - buffer, 2))
    limits = [
        ("maxLoss", float(rules["max_loss_per_trade_usd"]) / risk if risk > 0 else 0.0),
        ("positionCap", round(budget * float(rules.get("max_position_pct") or 100) / 100, 2) / entry),
        ("maxOrder", float(rules.get("max_order_usd") or float("inf")) / entry),
        ("cash", avail / entry),
    ]
    cap = min(v for _, v in limits)
    if not (risk > 0) or not (entry > 0):
        qty = 0
    elif fractional:
        qty = max(0.0, math.floor(cap * 1e6 + 1e-9) / 1e6)
    else:
        qty = max(0, int(math.floor(cap + 1e-9)))
    decided = min(limits, key=lambda kv: kv[1])[0]
    return {"qty": qty, "risk": risk, "decided_by": decided}


# ---------------------------------------------------------------- uncertainty from independent sessions
def rng32(seed):
    """mulberry32, the generator in site/js/core/util.js, so a seed gives the same draws in both."""
    st = [seed & 0xFFFFFFFF]

    def nxt():
        a = (st[0] + 0x6D2B79F5) & 0xFFFFFFFF
        st[0] = a
        t = ((a ^ (a >> 15)) * (1 | a)) & 0xFFFFFFFF
        t = ((t + (((t ^ (t >> 7)) * (61 | t)) & 0xFFFFFFFF)) & 0xFFFFFFFF) ^ t
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296.0
    return nxt


def stationary_bootstrap_mean(groups, n_boot=2000, alpha=0.10, block=3.0, seed=19):
    """Confidence interval for the mean trade result when trades come in sessions.

    groups: one list of trade results per session, in time order (empty lists allowed). Sessions are
    resampled with the stationary bootstrap (Politis and Romano), mean block `block` sessions, so a
    run of good or bad days stays together. Returns the mean, the two-sided (1 - alpha) interval,
    the one-sided lower bound at 1 - alpha, and the number of trades and sessions. The draws are
    mulberry32's, so quant.js gives the same interval for the same seed."""
    flat = [x for g in groups for x in g]
    n_tr = len(flat)
    m = len(groups)
    if n_tr == 0:
        return {"n": 0, "sessions": m}
    rnd = rng32(seed)
    p = 1.0 / block
    sums = [sum(g) for g in groups]
    means = []
    for _ in range(n_boot):
        tot = 0.0
        cnt = 0
        i = int(math.floor(rnd() * m))
        for _ in range(m):
            tot += sums[i]
            cnt += len(groups[i])
            i = int(math.floor(rnd() * m)) if rnd() < p else (i + 1) % m
        if cnt:
            means.append(tot / cnt)
    means.sort()
    return {"n": n_tr, "sessions": m, "mean": sum(flat) / n_tr, "lo": quantile(means, alpha / 2),
            "hi": quantile(means, 1 - alpha / 2), "lower_one_sided": quantile(means, alpha), "boot": len(means)}
