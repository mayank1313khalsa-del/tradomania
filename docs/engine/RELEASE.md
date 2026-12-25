# Tradomania 3.0: release report

Written 19 December 2026, on branch `tradomania-3.0`. Paper trading only: nothing in this release
can place a real order or move real money.

## In one paragraph

3.0 rebuilds the site around honest numbers. Every figure is net of costs, computed by one
calculation spec shared by Python, the browser and the backend; bad data is quarantined instead of
used; the Strategy Lab tests ten strategies walk-forward against random entries and buy and hold.
On the data available today **no strategy has positive, stable evidence after costs, so the Lab's
champion is cash and both markets are suspended**. The site says so on Home, in the Intelligence
Centre and in the Lab rather than showing picks.

## Status of each part

Statuses as the brief defines them. "Verified" means checked in a browser or against live data,
not only by unit tests. Passing tests say the software computes what it claims; they say nothing
about whether a strategy makes money.

| Part | Status | Evidence |
| --- | --- | --- |
| Shared calculation spec (net EV, break-even, expected shortfall, uncertainty) | Verified | docs/engine/CALC_SPEC.md; Python and JS give the same results on shared cases |
| Data verification and quarantine | Verified | Intelligence Centre stage 2 on the live run: 85 clean, 2 with warnings, 0 quarantined |
| Strategy Lab (10 strategies, walk-forward, purge and embargo, Holm, bootstrap, random-entry) | Verified | site/data/lab.json, run daily in Actions; champion is cash |
| Comparison A to G on the same unseen data | Verified | Tables below |
| Prediction ledger and calibration (Brier, log loss, reliability) | Implemented, Tested | Fills as predictions resolve; too few resolved yet to judge |
| Intelligence Centre, 15 stages from the engine's own record | Verified | No invented agents or progress; each stage shows its real result |
| Market analysis (11 steps, Time Machine) | Verified | Runs in a worker, 0.3 s on INDUSINDBK |
| Independent risk engine (24 hard checks, veto, emergency stop) | Implemented, Tested | Browser check in phase E |
| AutoPilot practice book | Implemented, Tested, Experimental | Runs only while a Tradomania tab is open; the page says so |
| Cloud accounts and server-checked orders (Supabase) | Requires configuration | Code and migrations ready; needs the owner's Supabase project (docs/BACKEND.md) |
| Continuous background monitoring of personal accounts | Requires configuration | Only with Supabase switched on (every-minute worker) |
| News checks | Implemented, Tested | Headlines are untrusted data, keyword tone only, never instructions |
| Design (Unslop, Hallmark), contrast WCAG AA in both themes | Verified | docs/engine/PLUGINS.md; token suite checks every pair |
| Eight sections, More menu, Beginner mode default, three languages | Verified | Browser journeys below |
| Real-money trading | Blocked | Switched off by design, and stays off |

## Comparison on the same unseen data (variants A to G)

Each variant adds one 3.0 change to the one above it. All share the same unseen period, capital,
costs and limits. Net R is the average result per trade after costs, in units of the amount risked.

**NSE stocks**: 74 symbols, unseen test period 2026-10-07 to 2026-12-18 (training from 2026-09-22), capital 100,000, buy and hold over the same period +8.34%.

| Variant | What it adds | Trades | Net R per trade | 90% interval | Paper portfolio |
| --- | --- | ---: | ---: | --- | --- |
| A | 2.0 rule (gross choice, timed entry) | 2308 | -0.217 | -0.35 to -0.09 | 42 trades, -3.99%, max drawdown 4.66% |
| B | + net-of-cost choice and friction limit | 173 | -0.211 | -0.41 to +0.08 | 34 trades, -1.46%, max drawdown 6.32% |
| C | + data checks | 173 | -0.211 | -0.41 to +0.08 | 34 trades, -1.46%, max drawdown 6.32% |
| D | + regime filter | 15 | -0.223 | -0.63 to +0.14 | 6 trades, +0.81%, max drawdown 0.68% |
| E | + breakout trigger entry and embargo | 83 | -0.059 | -0.33 to +0.15 | 7 trades, -0.35%, max drawdown 1.25% |
| F | + pooled walk-forward gate | 0 | none | none | no trades |
| G | complete 3.0 engine gates | 0 | none | none | no trades |

**Crypto**: 13 symbols, unseen test period 2026-11-29 to 2026-12-19 (training from 2026-11-19), capital 1,000, buy and hold over the same period -10.10%.

| Variant | What it adds | Trades | Net R per trade | 90% interval | Paper portfolio |
| --- | --- | ---: | ---: | --- | --- |
| A | 2.0 rule (gross choice, timed entry) | 91 | -0.265 | -0.72 to +0.03 | 7 trades, -0.05%, max drawdown 0.90% |
| B | + net-of-cost choice and friction limit | 10 | -0.793 | -1.20 to -0.75 | 2 trades, -0.20%, max drawdown 1.05% |
| C | + data checks | 10 | -0.793 | -1.20 to -0.75 | 2 trades, -0.20%, max drawdown 1.05% |
| D | + regime filter | 0 | none | none | no trades |
| E | + breakout trigger entry and embargo | 0 | none | none | no trades |
| F | + pooled walk-forward gate | 0 | none | none | no trades |
| G | complete 3.0 engine gates | 0 | none | none | no trades |

G uses the training mean in place of a full Time Machine run for every past trade; the engine runs the Time Machine live.

**What this shows.** The 2.0 rule (A) loses after costs in both markets, with the NSE interval
entirely below zero. Each 3.0 gate removes losing trades, and the full engine (F and G) takes no
trades at all, because nothing passes. Not trading is the better result here, not a strategy that
works. Variant D's small positive NSE portfolio comes from 6 trades and its interval spans zero, so
it is not evidence. Crypto has only about 30 days of intraday data, so its comparison is weak.

## Tests

- Python: 385 tests pass (`tests/`).
- Generated web cases: **102,691 cases, 1,262,148 checks, 0 failed** (`webtests/run.js`).
- Browser journeys: 13 screens (Home, Discover, Intelligence, AutoPilot, Paper Trading, Lab,
  Portfolio, Academy, a lesson, Settings, System Health, Market analysis and a full analysis run)
  at 320, 375, 390, 430, 768, 1024, 1440 and 1920 px, plus Hindi at 320 px. Checked for page
  overflow, elements past the edge, wrapped button and tab labels, missing headings, error text and
  script errors. All clean after the fixes listed in PROGRESS.md.
- The release-stamped copy, built the way the deploy builds it, boots and runs an analysis with
  no errors.

## Plugins used

| Plugin | Used? | Where and why |
| --- | --- | --- |
| 21st.dev | Checked, not used | Its components are React; the site is vanilla JS, and no project code was sent to it |
| Astryx | Reference only | Read its docs for component states; no migration, as the brief asks |
| Hairline (create) | Used | The sieve figure in the Intelligence Centre, labelled a drawing, still with reduced motion |
| Unslop | Used | A full review pass across the site |
| Hallmark | Used | Audit and polish; its fresh-context review and lint were not run (no subagents asked for, no Node) |

Details: docs/engine/PLUGINS.md.

## What needs you

1. **Approve the merge** of `tradomania-3.0` into `main`. That publishes 3.0 on the live site.
2. **Optional: Supabase**, for cloud accounts and orders checked every minute with no page open.
   Steps in docs/BACKEND.md; only the anon key goes in `site/config.js`, never the service key.
3. Nothing else is required. The engine keeps running on GitHub Actions at no cost.

## Deploy and roll back

Merging into `main` deploys: `live.yml` runs the engine, stamps the release and publishes Pages.

Backups pushed before any 3.0 change:

| Branch | What it holds |
| --- | --- |
| `backup/pre-3.0-2026-12-19` | `main` exactly as it was before 3.0 (commit `81c31b8`, the 2.0 site) |
| `backup/state-2026-12-19` | the engine's paper books before 3.0 |

Undo 3.0, keeping history (recommended):

```bash
git checkout main && git pull
```

```bash
git revert --no-edit -m 1 HEAD
```

```bash
git push origin main
```

(For a fast-forward merge, revert the 3.0 commits instead: `git revert --no-edit 81c31b8..HEAD`.)
If the revert is not possible, move `main` back (rewrites history):

```bash
git push --force-with-lease origin backup/pre-3.0-2026-12-19:main
```

Put the engine's books back only if needed (drops trades made since):

```bash
git push --force origin backup/state-2026-12-19:state
```

## Limits that stay

Free, delayed, unofficial prices from Yahoo Finance (NSE fetched about every 5 minutes in market
hours; GitHub can run late or skip). Short intraday history (about 60 NSE sessions, 30 crypto days). No SEBI registration, no
advice, no promise of profit. Full list in docs/LIMITATIONS.md.
