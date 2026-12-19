# How Tradomania 2.0 was tested

This is an honest report: what was checked, what the checks found, and what was not checked.
Figures are from the runs on 18–19 December 2026, on the `tradomania-2.0` branch.

## Summary

| Suite | Result |
| --- | --- |
| Generated tests for the web app (`./webtests/run.sh`) | **55,154 cases, 317,191 checks, 0 failed** (8.9 s) |
| The same with other seeds (`--seed=1000`, `--seed=2000`, and five more before the cloud suite existed) | 0 failed each time |
| Python tests: skills and engine (`python3 -m unittest discover -s tests -p "test_*.py"`) | **337 tests, all pass** |
| Browser journeys (desktop, phone size, light theme, Hindi, keyboard) | Done by hand in a real browser; 19 screenshots below |
| Real Supabase project | **Not tested** (needs the owner's account; see [BACKEND.md](BACKEND.md)) |

Both suites run on every push through `.github/workflows/tests.yml`.

## The generated tests

`webtests/run.sh` runs each suite under Node (or JavaScriptCore on a Mac). Each suite is seeded, so a
failure can be repeated exactly. `--quick` runs about 11,000 cases.

| Suite | Cases | What it checks |
| --- | --- | --- |
| Paper trading sessions | 16,330 | Random sessions of market and limit orders, partial sells, stops and targets, modify, cancel, close, DAY expiry, square-off and reset. After every step, an audit rebuilds the account from its fills and checks: cash and positions agree, nothing is negative, no order commits more cash or coins than exist, costs follow the fee schedule, and nothing fills at a price the market never reached. |
| Sizing | 6,000 | The size fits every limit (max loss, position cap, max order, cash after the buffer), and one more unit would break one of them. |
| Python and browser agree | 6,000 | 3,000 sizing cases and 3,000 cost cases computed by the Python skill (`trader-budget`) and the engine, compared with the site's JavaScript. |
| Costs | 4,000 | Every charge (brokerage, STT, stamp, exchange, SEBI, GST, crypto fee) follows its rule and rounding. |
| Time Machine | 6,760 | Replays never use future bars; the target-first, stop-first and neither shares add up; verdicts follow the stated thresholds; the history of past sessions matches a direct recount. |
| Market clock | 6,000 | NSE hours, weekends, holidays (2027 tentative flagged), the next open, and IST/UTC day boundaries for crypto. |
| Formatting | 4,000 | Signs, amounts, rupee grouping, and CSV cells that cannot start a spreadsheet formula. |
| Analysis pipeline | 120 | All 11 steps on generated markets: plans are consistent (stop below entry, target above, size within the rules) and no step reads a bar after its own time. |
| Cloud accounts | 5,944 | The server's request flow and price worker on an in-memory database (details below). |

### What the cloud suite covers

Each run covers 240 generated sessions. A session includes:
- tampered prices and fields
- repeated order keys
- two writers racing
- resets, notes and syncs

After every step the suite checks four things:
- the engine audit passes
- the version moves by exactly one, or two after a race
- the answer equals the saved copy
- every fill uses the server's own price, never the one sent

It also checks these cases:
- refusals:
  - no sign-in
  - a bad market or operation
  - oversized and malformed requests
- the rate limit, and its recovery a minute later
- four lost races, which return "busy"
- what the worker does:
  - fills from recorded 5-minute bars
  - a bar that touches both the stop and the target settles as the stop
  - running twice changes nothing
  - the 3:20 PM square-off and DAY expiry
  - idle accounts only get a snapshot
- that the server agrees with the browser's engine
- that the server's copy of the engine is byte-identical to the browser's

## Bugs the tests and the browser runs found (all fixed)

**Found by the generated tests:**
- Changing a sell order's size could commit more than the position held.
- Sizing from account cash ignored the cash buffer, and rounded differently from the Python skill.
  Sizes now match `trader-budget` exactly.
- A note in a CSV export could start a spreadsheet formula.
- Amounts that round to zero showed a minus sign ("−₹0.00").
- The server bumped the account version on a request that changed nothing.

**Found in the browser runs**, about 40 fixes in all. Among them:
- The crypto feed could start a reconnect loop from a retired socket.
- A next-session plan used an opening-range stop from the previous day.
- The replay verdict was judged before costs.
- The sell sheet left out the buying costs.
- Keyboard focus could leave the first-run setup.
- Index levels were shown in rupees.
- Chart labels were hidden behind candles.
- An expired sign-in now refreshes once, then signs out with a notice.

**Found by reading the engine:**
- A stop could fill at the stop price after a gap.
- The bar a position was opened on could close it.
- The engine's own paper book ignored costs.

## Browser journeys

These were done by hand in the Claude desktop app's browser on the local server (`site/` served on
port 8765). The cloud parts ran against the local Supabase stand-in on port 8766.

- **First visit:**
  1. The setup's 7 steps, by keyboard only. Focus stays inside it.
  2. The 1.x practice rules are carried over.
  3. The tour runs.
- **Home, dark and light themes:** the market status, the wallet, the indices (now in points) and
  the India VIX.
- **Discover:** the list, search, and an index chart.
- **Market analysis (called AI Analysis in 2.0) on Hindustan Aeronautics:**
  - The steps run one by one, with real timings.
  - Live counters show bars, sessions and replays.
  - The plan uses the carried-over rules (max loss ₹1,200, entries from 9:45).
  - The what-if sliders work.
- **Paper trading:**
  1. A crypto market buy with a stop and target, from preview to review to the fill at the live
     Binance ask.
  2. The fee is shown as a loss straight away.
  3. Positions and the equity curve update.
- **Learn:** the lesson list, and the stop-loss lesson in Hindi.
- **Portfolio:** your paper trades, and the engine's paper book, kept separate.
- **Settings:** practice rules, theme, mode and motion.
- **Phone size (375 × 812):** Home and Paper trading, with the bottom tab bar.
- **Cloud accounts against the stand-in:**
  1. Sign in by code.
  2. A market buy fills at the server's price.
  3. A limit order is filled by the worker, and the page picks it up.
  4. Sign out restores the guest account.
  5. With the server stopped, a clear network error appears.
- No errors in the browser console during the final pass.

Screenshots are in [screenshots/](screenshots/):

| | |
| --- | --- |
| ![Setup](screenshots/01-onboarding-welcome.jpg) | ![Practice money](screenshots/02-onboarding-practice-money.jpg) |
| ![Tour](screenshots/03-tour.jpg) | ![Home dark](screenshots/04-home-dark.jpg) |
| ![Home light](screenshots/05-home-light.jpg) | ![Discover](screenshots/06-discover.jpg) |
| ![Analysis pipeline](screenshots/07-analysis-pipeline.jpg) | ![Plan and what-if](screenshots/08-analysis-plan-whatif.jpg) |
| ![Order ticket](screenshots/09-paper-ticket-preview.jpg) | ![Order review](screenshots/10-paper-order-review.jpg) |
| ![After the fill](screenshots/11-paper-after-fill.jpg) | ![Learn](screenshots/12-learn.jpg) |
| ![My paper trades](screenshots/13-portfolio-mine.jpg) | ![Engine paper book](screenshots/14-portfolio-engine.jpg) |
| ![Settings](screenshots/15-settings.jpg) | ![Phone home](screenshots/16-phone-home.jpg) |
| ![Phone paper trading](screenshots/17-phone-paper.jpg) | ![Hindi lesson](screenshots/18-hindi-lesson.jpg) |
| ![Keyboard focus](screenshots/19-keyboard-focus.jpg) | |

## What was not tested

- **A real Supabase project.** Only the in-memory database and the local stand-in were used.
  `db.ts` and the two `index.ts` files were checked by reading them against Supabase's docs.
- **Browsers other than the desktop app's Chromium-based one:** Safari, Firefox and real phones
  were not tried.
- **Live NSE hours.** All browser runs were after the close or at the weekend, so India orders were
  checked against delayed snapshots and the generated tests, not a live session.
- **Audits.** There was no screen-reader pass, automated accessibility audit, security audit or
  load test.
- **Hindi and Hinglish wording** was not reviewed by a native speaker. Some chart labels drawn on
  canvas stay in English.
- **The engine after the merge.** Its new code is covered by `tests/test_engine_broker.py`, and the
  saved books on the `state` branch were checked for compatibility. Its first scheduled runs after
  the merge are the real test.
