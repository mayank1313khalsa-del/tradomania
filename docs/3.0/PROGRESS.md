# Tradomania 3.0: progress

The persistent checklist for the 3.0 work, kept in the repo so the work can resume after any
interruption. Branch `tradomania-3.0`. Nothing is merged to `main` (the live site) until the tests
and browser checks pass and the owner says go.

Status words: **done** (built and tested), **partial**, **todo**, **blocked** (needs something from
outside), **experimental** (built, kept apart from the live engine until it has evidence).

## Phase A: audit, backup, baseline, plugins

- [x] Backup branches pushed: `backup/pre-3.0-2026-12-19`, `backup/state-2026-12-19`
- [x] Baseline: 337 Python tests pass; 55,154 generated web cases pass
- [x] Audit and classification: docs/3.0/AUDIT.md
- [x] Plugin discovery: docs/3.0/PLUGINS.md

## Phase B: money maths and data integrity

- [ ] One calculation spec (docs/3.0/CALC_SPEC.md), mirrored in `scripts/quant.py` and `site/js/core/quant.js`
- [ ] Net expected value after fees, spread, slippage, stop gaps and timed exits; break-even, ES, return on capital, uncertainty
- [ ] Engine: entries gated on net, out-of-sample evidence; no in-sample winner reporting
- [ ] Engine: completed candles only; executed rule = tested rule
- [ ] Engine broker: same execution model as personal paper trading
- [ ] Data quality layer with quarantine (Python engine and browser)
- [ ] News removed from the ranking (context and a hard-event veto only)

## Phase C: validation and forecast measurement

- [ ] Append-only forecast ledger with a hash chain, outcomes appended later
- [ ] Brier score, log loss, calibration error, reliability bins, by market and strategy
- [ ] Walk-forward selection with an embargo, block-bootstrap intervals

## Phase D: strategy research, regimes, Time Machine

- [ ] Strategy library with versions and explicit rules
- [ ] Regime classifier using only data available at the decision
- [ ] Strategy Lab research run (walk-forward, costs, baselines)
- [ ] Time Machine: block bootstrap, convergence check, gap and slippage

## Phase E: AutoPilot and backend

- [ ] Personal automated practice book (browser), start / pause / stop / emergency pause, review mode
- [ ] Independent portfolio risk engine with veto
- [ ] Post-trade reports
- [ ] Backend status shown honestly; Supabase stays owner-setup

## Phase F: design, Intelligence Centre, beginner flow

- [ ] Design tokens and themes
- [ ] Eight sections, More menu on phones, System Health / Trust Centre
- [ ] Intelligence Centre network with real steps; Hairline figure
- [ ] Beginner answers on every analysis

## Phase G: Unslop and Hallmark reviews

- [ ] Unslop pass
- [ ] Hallmark critique

## Phase H: tests and browser journeys

- [ ] 100,000+ generated cases
- [ ] Browser journeys at 320, 375, 390, 430, 768, 1024, 1440, 1920 px

## Phase I: baseline vs upgraded comparison

- [ ] Same unseen periods, capital, costs and limits; ablation A to G with uncertainty

## Phase J: deployment, docs, rollback

- [ ] Deploy and rollback steps, costs, API requirements, final report

## Log

- 19 Dec 2026: phase A done.
