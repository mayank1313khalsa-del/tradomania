# The help bot

A chat on every page (the Help button) and at `#/help`. It first asks what you want to call it, then does the job
inside the chat: it does not send visitors to other pages. English, Hindi and Hinglish.

## What it does in the chat

| Asked for | What comes back |
|---|---|
| A company's profit and loss, quarters or balance sheet | Chart, table and a CSV download, for the 74 companies on the site |
| Price history | Chart, year-by-year table, every month, and a CSV download, for companies, Nifty 50 and 13 coins |
| Rankings and comparisons | Highest profit, fastest growth, most debt, one company beside another |
| Sums | Trade charges and break-even, tax, position size, average price, recovery, growth |
| Practice trades | A ticket with charges and stop, then the order, the account, selling and reset. Virtual money only, crypto and demo shares only |
| Live crypto prices, news, the 3D market, lessons with their quiz, testing a bot rule in words | The thing itself, in the chat |
| Shares of one industry, or below a price | A table with the last price shown here and growth over one and five years |
| Settings, a copy of your data, wiping it, "it is not working" | Done in the chat. The site check says which part failed |
| Rules and how-to questions | One of 79 written answers, with the date they were checked |

It will not say what to buy or sell. Only SEBI-registered advisers and analysts may do that.

## How it understands

`site/js/core/help.js` reads the question with rules, on top of the ask bar's (`ask.js`). No AI is involved, nothing
is sent anywhere, and the same words always give the same answer. When it does not know, it says so and offers the
nearest things it can do. Tests: `webtests/suites/help.js`.

## Company results

`scripts/results.py` reads yearly and quarterly results from Yahoo Finance and writes `site/data/results.json`. Yahoo
gives about four years. A missing year can be added by hand from the company's own release in
`scripts/results_checked.json`, with its source. So far only Yes Bank has one: the year to March 2022, from
[its results release of 30 April 2022](https://files.tijorifinance.com/insight/india/4547/Earnings%20Release/ER-Mar22.pdf),
company only, not group. For the other companies the chat says how many years it has.

Yahoo does not allow redistribution of its data. Before a paid launch these figures and the CSV downloads need a
licensed source, like the prices ([LAUNCH.md](LAUNCH.md)).

## Open questions, answered by Claude (optional, off)

Questions the rules cannot answer can go to Claude, Anthropic's AI. Its answers are marked as written by AI. It can
ask the chat to show data the site already has, and it cannot trade, reset or change anything.

- **In the private preview on claude.ai** it uses the viewer's own Claude plan, after they allow it.
- **On your own site** it is off. It needs cloud accounts ([BACKEND.md](../BACKEND.md)) and the server function in
  `supabase/functions/help`. **That function has not been run yet**: there was no server or key to run it on.

To turn it on (**owner**, because it uses your account and money):

1. Set up cloud accounts, including the new table: `supabase db push`.
2. Create an API key at https://platform.claude.com and set a monthly spend limit there. Then:
   `supabase secrets set ANTHROPIC_API_KEY=your-key HELP_MODEL=model-id`, with an ID from the
   [models page](https://platform.claude.com/docs/en/about-claude/models/overview). Never put the key in the site's
   files.
3. `supabase functions deploy help`
4. Set `helpAi: true` in `site/config.js`, sign in on the site, and ask something odd.

| Secret | Meaning | If not set |
|---|---|---|
| `HELP_MODEL` | Which Claude model answers | The function stays off |
| `HELP_PER_PERSON` | Questions a person may ask in a day | 20 |
| `HELP_PER_DAY` | Questions everyone together may ask in a day | 300 |

**Cost, estimated from the [price list](https://platform.claude.com/docs/en/about-claude/pricing), not measured:** one
to two US cents a question with the newest Opus model, so about US$5 on a day that reaches 300. The newest Haiku
model costs a fortieth as much per word and answers less well. The newest Opus needs your Anthropic account to allow
30-day data retention. If an Opus or Sonnet model declines a question, Anthropic's server retries it on another
model, billed at that model's price.

Questions go to Anthropic and are not stored by the site. The chat tells visitors this. Put it in the privacy policy.

## Sources for the written answers

Checked on 25 December 2026. Rules change, so check them again at least every April and after each Budget. The date
shown in the chat is `CHECKED` in `site/js/content/helpkb.js`.

| Fact | Source |
|---|---|
| 87.7% of individual F&O traders lost money in FY26 | SEBI, August 2026, reported by moneylife.in and finnovate.in |
| NSE expiry on Tuesday; lots of 65 (Nifty) and 30 (Bank Nifty) | nseindia.com |
| Transaction tax from 1 April 2026 | support.zerodha.com, icicidirect.com |
| IPO retail limit ₹2 lakh, listing on T+3 | sebi.gov.in |
| SCORES: 21 days, within one year; SEBI helplines | investor.sebi.gov.in |
| Circuit limits of 10%, 15% and 20% | nseindia.com, nism.ac.in |
| Share tax 20% short term, 12.5% long term above ₹1.25 lakh; crypto 30% plus cess, 1% TDS | Income-tax rules as reported in 2026. The TDS threshold was not confirmed |
| Losses: long-term only against long-term gains, up to eight years | incometax.gov.in, "Set off/carry forward of losses" |
| A crypto loss cannot be set against anything | RSM India's summary of the Income-tax Act 2025 |
| NRIs: delivery only, F&O through an NRO account | support.zerodha.com, support.fyers.in. No RBI or SEBI text was found, and one site disagrees |
| Under 18: run by a guardian, no intraday or F&O | icicidirect.com, kotakneo.com |
| GIFT Nifty trades 23.5 hours a day since 2 November 2026 | newsonair.gov.in, angelone.in |

General knowledge that was not looked up again: pre-open session 9:00 to 9:15, T+1 settlement, cybercrime line 1930,
Tele-MANAS 14416, FIU-IND registration of exchanges, the April 2024 Bitcoin halving, the 2008 fall in the Nifty,
PPF limits, muhurat trading, and how shares move between CDSL and NSDL accounts.
