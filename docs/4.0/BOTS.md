# The top-five bot: what was studied, what was built, how it did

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

## The rules

Once a month, `scripts/five.py` ranks every name on the list by its 12-month and 6-month price change, both
skipping the latest month, and keeps the top five in equal parts. Crypto adds one rule: a coin must be above
its 200-day average.

Five versions competed on the design period only. The winner was then run once on the later test period, and
those are the numbers the site shows. The fancier versions (calmness, closeness to the high, a market-trend
veto, risk-based sizes) did worse than plain strength in the Indian design period.

## The result, after charges and before tax

| | India, Jan 2020 to Nov 2026 | Crypto, Jan 2023 to Nov 2026 |
| --- | --- | --- |
| The bot | 25.3% a year, worst fall 30% | -4.8% a year |
| Every name on the list, equally | 20.2% a year, worst fall 28% | 18.1% a year |
| Nifty 50 / Bitcoin | 11.6% a year, worst fall 30% | 38.7% a year |

**No proven edge in India.** The average monthly lead over the equal list was 0.51%, with a 90% interval from
-0.48% to +1.51%, so luck can explain it. It beat 93.4% of 500 random five-name portfolios; the bar was 95%.

**In crypto it lost to simply holding.**

**The India figures flatter every line except the index.** The list is today's large companies, looked at
backwards. Companies that shrank or failed are missing.

## What the site publishes

Indian names appear at least 31 days late; see [SEBI.md](SEBI.md). The current list is never written to the
public file. The file is rebuilt daily and the page always shows the latest result, good or bad.
