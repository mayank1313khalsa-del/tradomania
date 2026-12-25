# From preview to a paid site on your own domain

Steps marked **owner** need your identity, money or signature, so only you can do them.

## 1. Settle what may be sold (owner)

- Tradomania is built for the education route. Have a lawyer confirm it before you charge: [SEBI.md](SEBI.md).
- The engine keeps its working files, with newer Indian prices, on the repository's `state` branch, and older sessions on
  `archive`. Make the repository private, or move those files to private storage, before a paid launch. A private
  repository needs a paid GitHub plan for Pages, or the new host below.
- Get a data licence. [Yahoo says](https://help.yahoo.com/kb/finance/SLN2310.html) its finance data must not be
  redistributed, and [NSE's policy](https://www.nseindia.com/static/market-data/nse-data-policy) puts
  redistribution under separate agreements. Ask NSE Data & Analytics for a quote for old, end-of-day prices.
  Check Binance's terms for the crypto prices too. The help bot's company results and downloads come from Yahoo as
  well, so they need a licensed source too: [HELP.md](HELP.md).

- "See today's price" opens Google Finance. [NSE's hyperlinking policy](https://www.nseindia.in/static/hyperlinking-policy)
  asks for its written permission before another site links to it. Write to nsewebmaster@nse.co.in with the pages the link
  is on and its exact words. Once NSE agrees, set `todayPrice: 'nse'` in `site/config.js`.

## 2. Domain and hosting

1. **Owner:** buy the domain from any registrar.
2. **Owner:** open an account with a host. GitHub Pages is
   [not meant for running an online business](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)
   and has a soft limit of 100 GB a month. The site is plain files, so any static host works. Cloudflare Pages
   [advertises unlimited bandwidth](https://www.cloudflare.com/products/pages) and allows
   [20,000 files](https://developers.cloudflare.com/pages/platform/limits) on its free plan; this site has about 260.
   Read the host's terms on commercial use first.
3. Change the publish step in `.github/workflows/live.yml` to the new host. Its count limits matter: this workflow
   publishes every 5 minutes in market hours, and hosts can limit or charge for each deploy.
4. Add the domain in the host's dashboard, and copy the DNS records it shows into the registrar.
5. Remove `noindex` from `site/index.html` so that search engines can list the site.

## 3. Many users

- Pages, map, lessons and bot results are static files, so more visitors need no extra server work.
- Practice accounts live in each visitor's browser until cloud accounts are on. Setup and costs:
  [BACKEND.md](../BACKEND.md).
- Load has not been tested. Test cloud accounts at the size you expect before you advertise.

## 4. Payment

The Plans page has a price and a checkout link for each level in `site/config.js`, empty for now. **A link is not
a lock.** Every level is open to everyone today, and code in a browser cannot stop someone who has not paid.

Before charging, in this order:

1. Switch on cloud accounts, so that a payment belongs to a person.
2. **Owner:** open a payment account and pass its identity checks.
3. Build a server function that receives the payment provider's webhook, checks its signature on the raw body
   ([Razorpay's guide](https://razorpay.com/docs/payments/subscriptions/integration-guide)), and records the plan.
4. Serve paid data only from the server after checking that record. **Not built yet.**
5. **Owner:** publish terms, a privacy policy and a refund policy.
6. Test a payment, a failed payment, a cancellation and a refund in the provider's test mode.
7. Fill in `plans` in `site/config.js`.

## 5. Release and rollback

Releasing is a push to `main`. It runs the publish workflow, which rebuilds all data and replaces the site.
On 25 December 2026 the site got its present design: one name with no version numbers, and the night city.

| Kept from just before each release that day | Branch |
|---|---|
| The site before the present design | `backup/pre-redesign-2026-12-25` |
| The site before the three levels, the bot and the help bot | `backup/pre-4.0-2026-12-25` |
| The engine's saved books, ledger and health | `backup/state-2026-12-25` |

**To undo a release:** make `main`'s files match a backup branch in one new commit, then push. The saved books work
with every one of them, so restore `backup/state-2026-12-25` only if they are damaged. Fixing forward is usually better.

```sh
git checkout main && git pull
git rm -rq . && git checkout origin/backup/pre-redesign-2026-12-25 -- .
git commit -m "Go back to the earlier design" && git push
```
