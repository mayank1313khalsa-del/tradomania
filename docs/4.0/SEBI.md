# SEBI rules that shape the product

Read from SEBI's own documents in December 2026. This is a reading by a non-lawyer. Get a securities lawyer
to confirm it before charging anyone.

| Rule | What it says | What it means here |
| --- | --- | --- |
| Press release 27/2024 (4 Nov 2024) | Virtual or paper trading offered to the public on listed companies' price data is treated as breaking the securities laws | Practice trading on NSE shares is off. Practice uses crypto and a made-up demo market |
| Circular of 8 May 2026, in force from 1 July 2026 | Price data for education must be at least 30 days old. An education-only person should not use newer prices to name securities in a way that suggests a future price, advice or a recommendation | `scripts/education.py` removes every newer Indian price before the site is published, and stops the publish if one is left. The 3D market, top five, analysis and Bot Studio all use what remains |
| Press release 48/2026 (17 Aug 2026) | Live price data may not be shared, apart from narrow market uses | No live NSE prices |
| Algo circular (4 Feb 2025) | Algo providers must be empanelled with an exchange and work through a broker. Black-box algos also need research analyst registration | No bot here sends orders |

Not read in full: SEBI's master circulars for research analysts and investment advisers. Their fee caps,
qualification and deposit rules need checking there before any registration.

## Two ways to earn

Version 4.0 takes the first.

1. **Education.** Sell lessons, tools and tests on data at least 30 days old. No tips and no promises of profit.
2. **Research.** Sell stock picks. This needs SEBI research analyst registration first.
