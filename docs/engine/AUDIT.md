# Tradomania 3.0: audit of the 2.0 code (phase A)

Written 19 Dec 2026 before any 3.0 change, from the code on `main` at 81c31b8 (Tradomania 2.0, live
since 19 Dec 2026) and the engine state on the `state` branch. The current implementation is the
source of truth here; where the docs and the code disagree, the code is quoted.

## Checkpoint and baseline

| What | Where |
| --- | --- |
| Backup of the live code | branch `backup/pre-3.0-2026-12-19` (= `main` 81c31b8), pushed |
| Backup of the public automated portfolio | branch `backup/state-2026-12-19` (= `state` 6d02561), pushed |
| Older backups, kept | `backup/pre-2.0-2026-12-18`, `backup/state-2026-12-18` |
| Work branch | `tradomania-3.0`, from `main` |
| Local unpublished changes | none: `tradomania-2.0` was clean and equal to `origin/tradomania-2.0` |

Baseline tests on this Mac, before any change (Python 3.9.6 with numpy 2.0.2 in a virtualenv outside
the repo; JavaScriptCore for the web tests, as `webtests/run.sh` does without Node):

- `python -m unittest discover -s tests`: **337 tests, all pass** (23 s).
- `./webtests/run.sh`: **55,154 generated cases, 317,191 checks, 0 failed** (8.4 s).

Public automated portfolio at the checkpoint (`state` branch, engine run of 19 Dec 2026 06:56 UTC):

| Book | Start | Cash | Closed trades | Net after costs | Costs |
| --- | --- | --- | --- | --- | --- |
| India (₹) | 1,00,000 | 1,00,000 | 0 | 0 | 0 |
| Crypto (USD) | 1,000 | 998.32 | 6 (1 win) | −1.69 | 5.36 |

These records are kept as they are. 3.0 reads the same files and appends to them.

## Findings that change numbers (phase B fixes them)

**F1. Automated entries are gated on gross expected value.** `scripts/engine.py` opens a paper trade
when `pk["tm"]["best"]["ev"] > 0` (broker, line 557) and the risk desk's check is "Positive average R
in the replays" (line 776). Both are gross of every cost: brokerage, taxes, fees, spread, slippage. A
setup whose costs exceed its edge passes. A real example from the public book: TRX on 19 Dec 2026 was
opened at 0.2809 with a target that rounded to 0.2809. It "hit the target" and lost $1.50 after
costs. The costs of that trade were larger than its whole reward.

**F2. The best variant is chosen and reported on the same data (selection bias).** For each symbol the
engine tries up to 15 stop and target variants and keeps the best by `0.7 × replay EV + 0.3 × past
sessions' average R`. The replays are drawn from the same 60 sessions the past-session average is
measured on, so the two are not independent evidence, and the reported figures are in-sample for the
variant that won a 15-way contest. The maximum of 15 noisy estimates is biased upward.

**F3. The executed entry is not the rule that was tested.** In market hours the engine enters at the
last bar's close, at any time inside the entry window ("now" mode). Its opening-range stop variants
are evaluated on past sessions as breakout entries (the first close above the range high), a
different rule. The evidence shown does not describe the trades taken.

**F4. Stops are counted as exactly −1R in the research.** The engine's replays and past-session
check, and the browser's Time Machine, count every stop at the stop price. A bar that opens below
the stop fills lower. Both paper brokers already model this gap; the research does not.

**F5. The public book fills with no spread or slippage.** The engine's broker opens at the planned
price and exits at the exact stop or target. The personal paper engine (site/js/core/paper.js)
charges a half-spread and slippage (3 + 2 bps plus size impact on NSE). The two books are not
comparable.

**F6. A live, unfinished 5-minute bar is used as if complete.** `group_days` folds the bar still
forming into its 5-minute slot, and the engine plans from that bar's price and range.

**F7. News changes the ranking although the docs say it does not.** `docs/LIMITATIONS.md` says a
headline is "shown as context, never as a signal", but `score_symbol` adds up to ±5 points from a
keyword count, and the score decides which symbols reach the deep replay and the paper broker.

**F8. Python and the browser size a trade slightly differently.** `size()` in the engine takes the
cash buffer from the budget and ignores the book's real cash; the browser's `sizePosition` takes it
from the smaller of the budget and the cash and rounds like trader-budget. They agree when the cash
covers the budget, which is the common case.

**F9. The browser's net figure covers fees but not execution.** `costRFor` charges the round trip at
the entry price and `evNet = ev − costR`. Spread, slippage and the stop gap are not in it.

**F10. No forecast is kept.** Each run overwrites `site/data/engine.json`. Nothing records what was
forecast before the outcome, so calibration cannot be measured. The public book stores the replay
odds of the trades it opened (6 so far), nothing for rejected setups.

**F11. The Time Machine resamples 5-minute bars independently.** Moves are drawn one by one from the
same time of day. Volatility clustering and short-run momentum are lost, so the spread of outcomes is
likely understated (already stated in LIMITATIONS.md). The seed is fixed (19) and there is no
convergence check behind the 20,000 and 100,000 counts.

**F12. The engine has no data checks.** It drops rows with missing values and nothing else: no
duplicate, order, future-time, session-boundary, spike or split checks, and no quarantine. The
browser's step 1 has the OHLC, gap, outlier, staleness and volume checks, and drops bad bars. The
engine researches crypto on Yahoo USD prices while personal crypto orders fill on Binance USDT; the
two are never compared.

## Findings about claims and labels

- The research score is labelled "a ranking from 0 to 100, not a chance of winning" in all three
  languages. Correct, kept.
- Sharpe is annualised only with 20 or more days of returns and says so. Kept; Sortino and Calmar
  are added under the same rule.
- "Not a SEBI-registered adviser" and "Educational only" are on every page footer. Kept.
- The public portfolio is driven by GitHub Actions cron (every 5 minutes in NSE hours, hourly
  otherwise). GitHub can start runs late or skip them. The site already says so; 3.0 shows the
  measured gap between runs in System Health.
- Personal paper accounts run in the browser (guest mode) unless the owner configures Supabase.
  The Supabase code (RLS, server prices, compare-and-swap, idempotent keys, audit log, cron worker)
  is written and tested against a local stand-in, never against a real project. It stays switched
  off until the owner sets it up (docs/BACKEND.md).

## What already works (kept as is)

Personal paper trading with market, limit, stop and bracket orders, partial crypto fills, gaps
through stops, NSE intraday square-off at 3:20 PM, settlement from recorded bars after a gap,
duplicate and rate protection, cross-tab locking and an invariant audit after every action; the
cost schedule for NSE intraday and delivery and crypto spot, cross-checked against the Python tools;
the market clock with NSE holidays; the 11-step analysis in a Web Worker that reports real timings;
the out-of-sample and look-ahead checks in the browser's Time Machine; three languages (English,
Hindi, Hinglish); Beginner and Advanced modes; reduced motion; the lessons and glossary.

## Classification of every 3.0 request

Codes: **1** implemented and verified · **2** implemented but incomplete · **3** missing ·
**4** needs more data · **5** needs external infrastructure · **6** unnecessary duplication.

| Brief section | Item | Code | Note |
| --- | --- | --- | --- |
| 05 IA | Home, Discover, Paper Trading, Portfolio, Academy (Learn) | 1 | pages exist |
| 05 IA | Intelligence (AI Analysis) | 2 | 11 real steps; no network view, no regime or validation step |
| 05 IA | AutoPilot, Strategy Lab, System Health / Trust Centre | 3 | |
| 05 IA | Mobile More menu | 3 | the tab bar holds 6 items |
| 05 IA | Beginner default, Advanced, three languages, keep data on switch | 1 | |
| 06 Home | status, IST clock, freshness, portfolio, opportunities, lessons | 2 | no AutoPilot status, no resume, no alert list |
| 07 Intelligence Centre | real steps with timings, evidence per step | 2 | 11 steps; regime, multi-timeframe, validation, costs, outcome monitoring missing |
| 08 Profitability | gross EV, net EV, costs | 2 | engine gross only (F1); browser fees only (F9) |
| 08 Profitability | slippage, spread, gap, timed exit costs | 2 | paper engines yes; research no (F4, F5, F9) |
| 08 Profitability | break-even probability, ES, return on capital, uncertainty | 3 | browser shows break-even win rate only |
| 08 Profitability | one calculation spec across Python, JS, backend | 2 | fees shared and cross-tested; EV and sizing differ (F1, F8, F9) |
| 09 Data verification | OHLC, gaps, outliers, stale, volume (browser) | 1 | |
| 09 Data verification | duplicates, order, future times, sessions, splits, quarantine | 3 | F12 |
| 09 Data verification | Yahoo USD vs Binance USDT comparison | 3 | |
| 09 Data verification | progressive archive of history | 3 | Yahoo serves 60 days of 5-minute bars |
| 10 Strategy research | ORB with variants | 2 | one family, in-sample selection (F2) |
| 10 Strategy research | momentum, mean reversion, trend, VWAP, relative strength, volume breakout, squeeze, S/R, regime-conditioned | 3 | |
| 10 Strategy research | isolated portfolios, cash and benchmark baselines, champion vs challenger | 3 | |
| 11 Regimes | trend, volatility, breadth, correlation | 3 | daily trend and ATR exist per symbol only |
| 12 Multi-timeframe | daily trend + 5-minute entry | 2 | completed candles not enforced (F6) |
| 12 Market context | Nifty, Bank Nifty, India VIX quotes | 2 | fetched for display only |
| 12 Market context | FII/DII, RBI events, funding rates, open interest, liquidations, dominance | 5 | needs feeds with licences and history; see LIMITATIONS |
| 13 Validation | out-of-sample split in the browser | 2 | single split; no walk-forward, embargo, bootstrap CI, multiple-testing |
| 14 Time Machine | iid bootstrap, fan chart, histogram, sensitivity grid | 1 | baseline kept |
| 14 Time Machine | block bootstrap, convergence, gaps, slippage uncertainty, drawdown distribution | 3 | |
| 15 Forecast ledger and calibration | | 3 | F10 |
| 16 News | keyword tone, source names, dedupe by link | 2 | no event types, credibility, decay; F7 |
| 17 Portfolio risk | per-trade, daily loss, trades per day, cash, window | 1 | |
| 17 Portfolio risk | weekly loss, drawdown, sector, correlation, shock tests, emergency pause | 3 | |
| 18 AutoPilot | public engine book (server-side via Actions) | 2 | F1 to F5 |
| 18 AutoPilot | personal manual book | 1 | |
| 18 AutoPilot | personal automated book, start/pause/stop, review mode | 3 | |
| 18 Backend | Supabase auth, RLS, server balances, idempotency, audit, cron | 2 | written and stand-in tested; needs the owner's project (5) |
| 19 Post-trade reports and drift monitoring | | 3 | |
| 20 Trust Centre | limits and method pages | 2 | LIMITATIONS.md and Settings small print; no single page with live evidence |
| 21 Beginner answers | 9 of the 12 questions answered in the analysis | 2 | reliability of the method and "what if" are partial |
| 22 Motion | view transitions, reduced motion, step animations | 2 | |
| 23 Performance analytics | net, gross, costs, win rate, PF, expectancy, Sharpe, drawdown | 1 | Sortino, Calmar, exposure, streaks, turnover, benchmark missing (3) |
| 24 Tests | 337 Python, 55k generated web cases | 2 | 100k+ target and new areas missing |
| 24 Browser journeys at 8 widths | | 3 | 2.0 had screenshots at a few widths |
| 25 Baseline vs upgraded comparison | | 3 | |
| 03 Plugins | see docs/engine/PLUGINS.md | | |
