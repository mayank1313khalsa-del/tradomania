# The calculation spec (calc-3.0.0)

One definition of every money number, used by the engine (`scripts/quant.py`), the browser
(`site/js/core/quant.js`) and, through the browser's paper engine, the Supabase functions. The
generated tests (`webtests/suites/quant.js`) check that Python and JavaScript agree on the same cases.
When a formula changes, both files change together and `VERSION` goes up.

## 1. Charges of one fill

The schedule in `site/js/core/fin.js` (checked 2026-12-18), unchanged:

- NSE intraday: brokerage 0.03% capped at ₹20 an order; STT 0.025% on the sell; stamp duty 0.003% on
  the buy; exchange fee 0.00297%; SEBI fee 0.0001%; GST 18% on brokerage, exchange and SEBI fees.
- NSE delivery: no brokerage; STT 0.1% each side; stamp 0.015% on the buy; DP charge ₹13 on the
  first sell fill of an order; GST as above.
- Crypto spot: 0.1% of the value on each fill.

The total of a fill is the sum of its parts, rounded to 4 decimals once.

## 2. Execution: the price a simulated order gets

A market order pays more than the reference price on a buy and receives less on a sell, by:

| Market | Basis points |
| --- | --- |
| NSE | half-spread 3 + slippage 2 + size impact `min(60, 10 × order value / average 5-minute traded value)`; 5 when turnover is unknown |
| Crypto, research (no order book) | half-spread `max(1, half a tick in bps)` + slippage 1 |
| Crypto, personal paper | the live best bid or ask, plus a walk of the book beyond the top size (paper.js) |

Exits of a long position:

- **Stop** (a stop-market order): triggered when a bar's low reaches the stop. It fills at the stop,
  or at the bar's open when the bar opened below the stop (a gap), and then pays a market sell's
  spread and slippage. A stop is an order, not a promise.
- **Target** (a resting limit): fills at the target, or at the open when the bar opened above it.
- **Time** (flat-by, or the end of the entry's session): a market sell at the last completed bar's close.
- A bar that touches both the stop and the target counts as the stop.

Stops are rounded down to the tick and targets to the nearest tick. NSE ticks follow circular
33/2025: ₹0.01 under ₹250, ₹0.05 to ₹1,000, ₹0.10 to ₹5,000, ₹0.50 to ₹10,000, ₹1 to ₹20,000,
₹5 above. Crypto ticks come from the exchange's own symbol rules when the engine can read them.

## 3. One trade, gross and net

1R is the money planned at risk: `quantity × (planned entry − stop)`.

```
entry fill  = buy fill at the planned entry (section 2)
exit fill   = by the exit kind (section 2)
gross       = (exit fill − entry fill) × quantity
costs       = charges(buy at entry fill) + charges(sell at exit fill)
net         = gross − costs
R gross     = gross / 1R        R net = net / 1R
```

Spread and slippage are inside the fills, and charges are counted once per fill, so nothing is
counted twice.

## 4. A plan's economics

For a plan (entry, stop, target, quantity):

- **Net gain at the target** W and **net loss at the stop** L (no gap), from section 3.
- **Net reward to risk** `W / L`.
- **Break-even share** `L / (W + L)`: the share of decided trades that must reach the target for the
  net result to be zero. It is 100% when the target nets nothing.
- **Friction in R**: what a round trip at an unchanged price loses (charges, spread and slippage),
  divided by 1R.
- **Capital** used: quantity × entry fill. **Expected return on capital** = expected net money ÷ capital,
  for one trade, never annualised.

## 5. A distribution of outcomes

From a set of net R results (simulated paths, or past sessions):

- mean (the **net expected value**), median, standard deviation;
- **chance of a loss**: the share below zero;
- **expected shortfall**: the mean of the worst 5%;
- the 5th, 25th, 75th and 95th percentiles;
- the **Monte Carlo standard error** `sd / √n`. It measures simulation noise only. Thousands of
  simulated paths are not thousands of observations: they are drawn from the same few dozen past
  sessions.

**Gross expected value** is the same mean computed from R gross.

## 6. Uncertainty from real sessions

The evidence for a rule is its results on past sessions it did not choose itself (section 7). Their
mean has a confidence interval from the **stationary bootstrap** by session (mean block 3 sessions,
2,000 resamples, mulberry32 seed 19, so Python and the browser give the same interval). The
**one-sided lower bound at 90%** is what the gates use.

## 7. Choosing a variant without fooling ourselves

Each strategy has a few variants (stop rule × target). The variant used on day *d* is the one with
the best mean net R over the sessions before *d − 1* (one session of embargo), never including *d*.
Walking forward through the data gives one out-of-sample result per day the rule fired: that series,
not the winner's in-sample record, is the evidence shown and used.

## 8. Gates for an automated paper entry (engine 3.0)

An automated entry needs all of these. Any one failing is a rejection with its reason recorded.

1. The symbol's data passed the quality checks and is not quarantined.
2. The rule actually triggered on the latest **completed** bar, inside the entry window.
3. Friction ≤ 0.25R, and the stop and the target are at least 3 ticks from the entry.
4. The simulated **net** expected value is above zero (block bootstrap, section 9).
5. The symbol's out-of-sample record for the selected variant has at least 8 trades and a net mean
   above zero.
6. The strategy's pooled out-of-sample record in that market has at least 60 trades and a one-sided
   90% lower bound above zero. Otherwise the strategy is **suspended** in that market: it keeps being
   measured, and it trades nothing.
7. The portfolio risk engine approves (per-trade and daily loss including costs, weekly loss,
   drawdown, open risk, sector and correlation limits, emergency pause). It has a veto no score can
   override.

## 9. Simulation (the Time Machine)

- **iid** (2.0, kept as the baseline): every future 5-minute bar drawn independently from past bars
  at the same time of day (±10 minutes).
- **block** (3.0 default): runs of consecutive bars are copied from one past session at the same time
  of day, then the path jumps to another session (stationary bootstrap, mean run 6 bars). Runs keep
  volatility clustering and short-run momentum that independent draws lose.
- Each simulated bar has an open, so a gap through the stop fills at that open (section 2).
- **Convergence**: the engine runs the paths in 10 batches and reports the spread of the batch means.
  It adds paths, up to 100,000, only while the standard error of the net expected value is above
  0.01R.
