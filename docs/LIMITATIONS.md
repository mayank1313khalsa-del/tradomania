# What Tradomania cannot do, and what it costs to run

Tradomania is a place to learn and practise with virtual money. It is not a broker or an adviser,
and nothing in it can place a real order. This page lists its limits plainly. The site says the
same things where they matter: next to the number, in "Show me how", and in Settings → small print.

## Market data

- **NSE prices are at least 31 days old, and unofficial.**
  - They come from Yahoo Finance's free chart service. `scripts/education.py` removes everything newer before the
    site is published ([product/SEBI.md](product/SEBI.md)).
  - Each price shows its date. An analysis of an Indian share is a case study of that day, not a plan.
  - The 5-minute bars reach back about 84 days, so about 40 sessions are left after the cut.
  - News, scans and picks for Indian shares are not published, because they would be newer than the prices.
- **Crypto prices are live from Binance's public feed in USDT.**
  - The source is the WebSocket, with a REST fallback when the WebSocket is blocked.
  - Some networks and countries block Binance. When the live feed is missing, crypto paper orders
    are refused. They are never filled on a substitute price.
  - The engine's own crypto desk uses Yahoo's USD prices, so its numbers can differ slightly from
    the live USDT ones.
- **The news desk** reads headlines for the 20 strongest candidates only. A headline is shown as
  context, never as a signal.
- **NSE holidays:**
  - 2026 is from NSE's published list.
  - For 2027 only the dates the tentative lists agree on are included, and each is marked tentative.
  - Add new years in `site/js/core/clock.js` (and `config.json` for the skills) once NSE publishes them.
- **Prices are never made up.** When data is missing, the page says so and the step is marked
  "insufficient data". The one exception is the **Demo** market, which is labelled fictional
  everywhere.

## The market analysis and the Time Machine

The analysis is a fixed, rules-based pipeline (11 steps). It is not a language model guessing, and
not a prediction. A result such as "Conditions met" means the rules' conditions are true on the data
shown. It does not mean the trade will work.

- **The ranking score is not a probability.** It orders candidates; it does not say how likely a
  trade is to win.
- **The Time Machine** replays the rest of the day 10,000 (or 100,000) times. It uses the stock's
  own 5-minute moves from the last 60 days, taken from about the same time of day (within ±10
  minutes).
- **What the replays cannot capture:**
  - The bootstrap treats each 5-minute move as independent. Real markets trend and cluster, so the
    spread of outcomes is likely understated.
  - A replayed stop counts as exactly −1R. A real stop can fill worse when the price gaps through
    it. The paper engines do model that gap; the replay summary does not.
  - Where a bar touches both the stop and the target, the stop is counted first (conservative).
- **History checks:**
  - The engine picks its best setup variant on the same 60 days it then reports on (in-sample). The
    out-of-sample and look-ahead checks in the analysis guard against the worst of this, but past
    results still flatter a rule.
  - 60 days is short. A rule that looks good over 20 to 30 past sessions can be luck.
- **Costs and break-even:**
  - Costs are estimates of a typical discount broker, checked 2026-12-18:
    - NSE intraday: brokerage ₹20 or 0.03%, whichever is lower; STT; stamp; exchange and SEBI fees; GST.
    - Crypto: 0.1% a fill.
  - Your broker's charges may differ.
  - The break-even win rate includes these costs.
- **Losses are not guaranteed to be limited.** A stop-loss is an order, not a promise. In a fast
  market or a gap it fills worse.

## Paper trading

- **Crypto and the Demo market only.** Practice trading on NSE shares is off. The NSE rules below still apply to
  accounts opened in an earlier version, which can be read but not traded.
- **Fills are simulated.**
  - Market orders fill at the quote. Crypto uses the live best bid or ask; an order larger than the
    size shown at that price pays more for the rest.
  - NSE uses the delayed last price plus an estimated slippage that grows with order size against
    typical 5-minute turnover.
  - Limit orders fill when the price reaches them. There is no queue position, so a real limit at
    the same price might not have filled.
  - Partial fills are modelled only for crypto, from the size at the top of the book.
- **When orders are checked (guest mode):**
  - Orders are checked while a Tradomania page is open: every price tick for crypto, every new NSE
    snapshot for India.
  - When you come back, the recorded 5-minute bars since your last visit are replayed to settle
    what happened. A bar that touched both your stop and your target counts as the stop.
  - Nothing runs while every page is closed. The site says so next to the account.
- **Cloud accounts (optional, [BACKEND.md](BACKEND.md)):** the server checks resting orders every
  minute even when no page is open. A move that starts and ends between two checks is caught only
  when its 5-minute bar completes.
- **Market rules:**
  - Long only. No short selling, margin, options or leverage.
  - NSE intraday positions are squared off at 3:20 PM IST.
  - DAY orders expire at the end of the session.
- **Where guest accounts live:** in your browser's storage. Clearing site data, private windows and
  switching browsers start fresh. Export a backup from Settings.
- **Separate records:** your personal paper accounts are separate from the engine's own paper book
  (Portfolio → Engine). The dashboard never mixes backtests, simulations, the engine's automated
  paper trades and your own.

## The skills and the site

- The site reimplements the skills' sizing and cost rules in JavaScript. The generated tests check
  them against the Python on 6,000 cases each run. Two known differences remain:
  - The Python skill rounds crypto prices to cents, the site to the coin's tick.
  - A max loss per trade of 0 gives "no trade" on the site, while the Python skill skips that limit.
- The site needs a modern browser: ES modules, Web Workers, `localStorage`. Without JavaScript it
  shows nothing useful.

## What has not been proven

- The site has been tested in this order:
  1. with generated tests (about 55,000 cases a run, see [TESTING.md](TESTING.md))
  2. in a real browser, on desktop and phone sizes, in dark and light themes
- It has not been through a formal accessibility audit, a security audit or a load test. Treat it as
  a well-tested learning tool, not as production trading infrastructure.
- The optional Supabase backend has been tested against an in-memory database and a local stand-in,
  but not against a real Supabase project (that needs the owner's account).
- The help bot's optional AI answers (`supabase/functions/help`) have never been run on a server. See
  [HELP.md](product/HELP.md).

## What it costs to run

| Part | Cost |
| --- | --- |
| GitHub Pages (the site) | Free for a public repository |
| GitHub Actions (the engine, every 5 minutes in NSE hours plus hourly: about 2,800 runs a month) | Free for a public repository. On a private repository every run is billed by the minute, which would go well past the free private allowance |
| Market data (Yahoo, Binance public endpoints) | Free, unofficial, rate-limited; no service guarantee |
| Cloud accounts (optional) | Supabase free plan for a small group. The Pro plan is about $25 a month and never pauses. Plus an email sender: free tiers exist. Details in [BACKEND.md](BACKEND.md) |
| A custom domain (optional) | Whatever your registrar charges; GitHub Pages serves it for free |

Figures read on 2026-12-18. Check the providers' pricing pages before relying on them.
