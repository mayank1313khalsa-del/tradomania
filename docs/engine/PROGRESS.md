# Tradomania 3.0: progress

The persistent checklist for the 3.0 work, kept in the repo so the work can resume after any
interruption. Branch `tradomania-3.0`. Nothing is merged to `main` (the live site) until the tests
and browser checks pass and the owner says go.

Status words: **done** (built and tested), **partial**, **todo**, **blocked** (needs something from
outside), **experimental** (built, kept apart from the live engine until it has evidence).

## Phase A: audit, backup, baseline, plugins

- [x] Backup branches pushed: `backup/pre-3.0-2026-12-19`, `backup/state-2026-12-19`
- [x] Baseline: 337 Python tests pass; 55,154 generated web cases pass
- [x] Audit and classification: docs/engine/AUDIT.md
- [x] Plugin discovery: docs/engine/PLUGINS.md

## Phase B: money maths and data integrity

- [x] One calculation spec (docs/engine/CALC_SPEC.md), mirrored in `scripts/quant.py` and `site/js/core/quant.js`; 11,000+ generated cases agree (webtests/suites/quant.js)
- [x] Net expected value after fees, spread, slippage, stop gaps and timed exits; break-even, ES, return on capital, uncertainty
- [x] Engine: entries gated on net, out-of-sample evidence; no in-sample winner reporting
- [x] Engine: completed candles only; executed rule = tested rule
- [x] Engine broker: 3.0 fills (spread, slippage, gaps) for new positions; 2.0 positions close under 2.0 rules
- [x] Data quality layer with quarantine (`scripts/dataqc.py`; the browser keeps its own integrity checks)
- [x] News removed from the ranking (context and a hard-event veto only)

## Phase C: validation and forecast measurement

- [x] Append-only forecast ledger with a hash chain, outcomes appended later (`scripts/ledger.py`, state branch, daily copy on the archive branch)
- [x] Brier score, log loss, calibration error, reliability bins, by market
- [x] Walk-forward selection with an embargo (pooled across each market's symbols), block-bootstrap intervals

## Phase D: strategy research, regimes, Time Machine

- [x] Strategy library with versions and explicit rules (10 strategies, `scripts/research.py`)
- [x] Regime classifier using only data available at the decision (`engine.regime_at`, `research.regime`)
- [x] Strategy Lab research run (walk-forward, costs, Holm adjustment, random-entry and buy-and-hold baselines); runs daily in Actions
- [x] Time Machine: block bootstrap, convergence check, gap and slippage (engine and browser)

## Phase E: AutoPilot and backend

- [x] Personal automated practice book (browser), start / pause / stop / emergency stop, review mode
      (site/js/core/autopilot.js, site/js/pages/autopilot.js; runs only while a tab is open)
- [x] Independent portfolio risk engine with veto (site/js/core/risk.js, 24 hard checks, no off switch)
- [x] Post-trade reports and a drift check that pauses AutoPilot
- [x] Backend status shown honestly (System Health page, phase F); Supabase stays owner-setup

## Phase F: design, Intelligence Centre, beginner flow

- [x] Design tokens and themes (2.0's tokens already carry the brief's palette: navy, graphite,
      emerald, cyan, violet, amber, red; in 3.0 every text colour was raised to WCAG AA, 4.5:1,
      on all four surfaces of both themes: the faint grey in both, and emerald, cyan, red and
      amber in the light theme had been between 3.1 and 4.7)
- [x] Eight sections, More menu on phones, System Health / Trust Centre
- [x] Intelligence Centre network with real steps; Hairline figure (docs/engine/PLUGINS.md)
- [x] Beginner answers on every analysis (each of the 11 steps has a plain explanation, and the summary is in plain words)

## Phase G: Unslop and Hallmark reviews

- [x] Unslop pass (docs/engine/PLUGINS.md)
- [x] Hallmark critique and polish (docs/engine/PLUGINS.md)

## Phase H: tests and browser journeys

- [x] 100,000+ generated cases (102,691 cases, 1,262,148 checks, 0 failed)
- [x] Browser journeys at 320, 375, 390, 430, 768, 1024, 1440, 1920 px (13 screens each; Hindi at 320)
- [x] Release-stamped copy served locally: boots, Hairline figure draws, analysis worker loads stamped, no errors

## Phase I: baseline vs upgraded comparison

- [x] Same unseen periods, capital, costs and limits; ablation A to G (in lab.json; write-up in phase J)

## Phase J: deployment, docs, rollback

- [x] Deploy and rollback steps, costs, API requirements, final report (docs/engine/RELEASE.md)
- [ ] Merge into main (waiting for the owner's approval)

## Log

- 19 Dec 2026: phase A done.
- 19 Dec 2026: phases B, C, D done. Engine 3.0 runs on live data. Finding: the NSE breakout rule
  averages -0.075R a trade after costs over 1,629 out-of-sample trades (pooled choice), and no
  strategy in the Lab passes after costs. The engine therefore opens no automated trades, and
  the Lab's champion is cash. 379 Python tests, 66,614 generated web cases pass.
- 19 Dec 2026: phase E done. AutoPilot practice book and its risk engine; 87,516 generated web
  cases and 750,293 checks pass. Browser check: setup, start, emergency stop with an acknowledged
  clear, and an automatic practice order (local wiring test, then deleted) placed with its stop
  and target, loss at the stop after costs 4.9997 of a 5 USDT limit.
- 19 Dec 2026: phase F pages landed. New menu (More on phones), Intelligence Centre with fifteen
  stages from the engine's record, Strategy Lab, System Health and Trust page, Home rebuilt for 3.0
  data (an honest "no opportunity right now" when nothing passes), Hairline figure. Release URLs
  are now stamped per deploy, and a boot watchdog offers a reload instead of a stuck loading
  screen. Checked in the browser on desktop and at 375 px.
- 19 Dec 2026: phase G. Unslop removed the generated look from the chrome (washes, gradient
  buttons with glows, the sparkle logo, pulsing dots, uppercase labels, emoji icons). Hallmark's
  audit then fixed repeated page labels, boxes inside boxes, dot-joined lists, three inks below
  WCAG AA, colours written outside the tokens, and layout animation. Every change and every line
  of copy that changed is listed in docs/engine/PLUGINS.md.
- 19 Dec 2026: phase H. Two new generated suites (number formats, design tokens) found a "-0"
  display and a 12:60 AM clock edge, both fixed. Browser journeys over 13 screens at eight widths
  found the phone tab label "Paper Trading" and three buttons wrapping, a crowded tablet header and
  a chart resize loop; fixed (short "Paper" label on the phone bar, shorter button copy, the header
  status shows from 1024 px, chart resizes wait a frame). Every width then came back clean.
- 19 Dec 2026: phase J. Release report with every part's status, the A to G comparison and the
  3.0 rollback (docs/engine/RELEASE.md); README, DEPLOY, LIMITATIONS and TESTING updated.
