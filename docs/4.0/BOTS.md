# The house bot: what was studied, what was built, how it did

Everything here is a simulation on past prices. It is not a real account, not advice, and not a promise.

## What was studied

Only ideas were taken. No code, text or branding was copied, so none of these licences apply to this repository.

| Project | Licence shown on GitHub | Idea looked at |
| --- | --- | --- |
| [TradingAgents](https://github.com/TauricResearch/TradingAgents) | Apache-2.0 | Several analysts vote, and a risk manager can say no |
| [ai-hedge-fund](https://github.com/virattt/ai-hedge-fund) | MIT | The same shape. Its README says it is educational and makes no trades |
| [freqtrade](https://github.com/freqtrade/freqtrade) | GPL-3.0 | Test on past data with fees before anything runs |
| [Qlib](https://github.com/microsoft/qlib), [LEAN](https://github.com/QuantConnect/Lean), [FinRL](https://github.com/AI4Finance-Foundation/FinRL) | MIT, Apache-2.0, MIT | Rank a whole list and hold the top few; separate design and test periods |
| [Hummingbot](https://github.com/hummingbot/hummingbot), [Jesse](https://github.com/jesse-ai/jesse), [OpenAlgo](https://github.com/marketcalls/openalgo) | Apache-2.0, MIT, AGPL-3.0 | Order plumbing. Not used: this bot places no orders |
| Univest (its own marketing and app listings) | Not open source | A short list with a clear reason for each name. Its calls come from a research analyst registration, which Tradomania does not have |

## The bot (`scripts/five.py`, version five-5.0.0)

It decides once a month. Its family holds 192 simple rules: which names to like (12-month, 6-month or 3-month
strength, calmness, closeness to the one-year high), how many to hold, and when to stay in cash. Every December
it looks at the months that had already ended, keeps the best tenth of the family, and follows their average for
the next year. Nothing in a year's result was known when that year's rules were chosen; a test changes every later
price and checks that no earlier decision moves.

Each name is bought at the next session's open. Charges are the ones in `scripts/quant.py`: STT, exchange and SEBI
fees, stamp duty, GST, a depository charge for each sale, and 0.10% each way for spread and slippage.

## The result, after charges and before tax

| | India, Dec 2016 to Oct 2026 (118 months) | Crypto, Dec 2021 to Nov 2026 (59 months) |
| --- | --- | --- |
| The bot | 21.7% a year, worst fall 28% | -10.2% a year, worst fall 53% |
| Every name on the list, equally | 17.4% a year, worst fall 30% | -9.9% a year, worst fall 69% |
| Nifty 50 / Bitcoin | 11.2% a year, worst fall 30% | 5.2% a year, worst fall 64% |

**No proven edge in India.** The average monthly lead over the equal list was 0.32%, with a 90% interval from
-0.12% to +0.82%, so luck can explain it. It beat 99% of 300 portfolios picked at random under the same rules. Its
lead over the Nifty 50, 0.80% a month (0.23% to 1.50%), is clear of zero, but the next point explains most of that.

**The India figures flatter every line except the index.** The list is today's large companies, looked at
backwards. Companies that shrank or failed are missing. A list as it stood each year would fix this and has to be
bought.

**In crypto it lost money, and lost to holding Bitcoin.**

## The version before it

five-4.0.0 held five names in equal parts by plain strength. On India from Jan 2020 to Nov 2026 it made 25.3% a year
against 20.2% for the equal list and 11.6% for the Nifty 50; in crypto from Jan 2023 it lost 4.8% a year while
Bitcoin made 38.7%. Those years had been looked at while the current version was being designed, so the walk-forward
test above is honest about each yearly choice but is not a test on years nobody had seen. Only the months from now on
are that.

## Bot Studio

Visitors describe a bot in words and test it in their browser. `site/js/core/panel.js` is the same simulator as
`scripts/panel.py`; `webtests/suites/studio.js` checks 240 random rules month for month. A bot is called good only if it
beats the equal list, does so in both halves of the years, beats 95 of 100 random portfolios, and has a lead that is
clear after counting how many bots that visitor has tried. Many simple bots there show higher figures than the house
bot. They were picked with the answer in view, which is the reason for the last check.

## What the site publishes

Indian prices are at least 31 days old everywhere; see [SEBI.md](SEBI.md). The bot's current list is never written to
the public files. They are rebuilt daily, and the page always shows the latest result, good or bad.
