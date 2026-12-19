# Cloud accounts (optional backend)

Tradomania works without any backend. In **guest mode** (the default) every visitor's practice
accounts, lessons and settings live in their own browser, and open paper orders are checked while a
Tradomania page is open. When they come back, the recorded 5-minute bars since their last visit are
replayed to settle what would have happened.

With **cloud accounts** switched on, a visitor can sign in with their email. Their India and crypto
practice accounts then live on a server:

- The same accounts appear on every device they sign in on.
- Every order is checked by the server, at prices the server fetched itself.
- Resting orders are checked **every minute even when no page is open**: limit orders, stop-losses
  and targets, DAY expiry, and the 3:20 PM IST intraday square-off.

Demo practice, lessons and settings stay in the browser.

This guide switches it on. Everything below is done by the site owner, in their own Supabase account.
Nothing in this repository can create the account or set secrets for you.

## What it is made of

| Part | File | What it does |
| --- | --- | --- |
| Tables | `supabase/migrations/20261218000000_paper.sql` | `paper_accounts` (one JSON document per user and market, with a version number), `paper_audit` (every request and every worker change), `quotes` (latest server prices). Row-level security lets a signed-in visitor **read only their own rows**. No browser can insert, update or delete anything. |
| Order function | `supabase/functions/paper` | One request per action (place, cancel, modify, close, protect, reset, note, sync). Its steps are listed below the table. |
| Price worker | `supabase/functions/prices` | Called every minute by `pg_cron`. Its steps are listed below the table. |
| Schedule | `supabase/cron.sql` | The every-minute job, with its secret in Supabase Vault, and a daily audit clean-up (one year kept). |
| Shared code | `supabase/functions/_shared` | `handler.js` (pure request logic), `service.js` (request flow and worker, written against a small storage adapter), `quotes.js` (price fetching), `db.ts` (the adapter for Supabase), and copies of the browser's engine (`paper.js`, `fin.js`, `util.js`, `clock.js`). |
| Browser | `site/js/core/backend.js` | Sign-in (Supabase Auth REST API: an emailed code, or the link in the same email), the Settings card, and checking every 30 seconds for the worker's fills while a page is open. |

**What the order function does with each request:**

1. Checks the visitor's sign-in.
2. Fetches its own prices: Binance's public market-data host for crypto, and the site's published NSE snapshot for India.
3. Runs the browser's own paper engine.
4. Saves the account with a compare-and-swap on its version, so two devices never overwrite each other.
5. Answers with the saved copy.

Two more safeguards apply to every request:

- A repeated order key places nothing.
- Every request is audited. The audit log is also the rate limit: 60 requests a minute per user by default.

**What the price worker does on each run:**

1. Fetches prices for every account with resting orders, or with an NSE intraday position.
2. Replays the completed 5-minute bars since its last check, so a price that touched an order between two runs is not missed.
3. Applies the current quote.
4. Expires DAY orders.
5. Squares off NSE intraday positions after 3:20 PM IST.

The server runs **the same engine file as the browser**. `supabase/sync-shared.sh` copies it, and a
test fails if the copies ever differ.

## Before you start

1. **A Supabase account and project.** The free plan is enough for a small group (see costs below).
   Pick the **Mumbai (ap-south-1)** region if most visitors are in India.
2. **The Supabase CLI** to deploy the two functions: <https://supabase.com/docs/guides/cli>.
   The SQL steps can also be pasted into the dashboard's SQL editor.
3. **An email sender for real visitors.** Supabase's built-in email service is for testing only.
   Its documented limits, read on 2026-12-18:
   - **2 emails an hour**
   - delivery only to the addresses of your own project team

   Before inviting anyone else, connect a custom SMTP sender. Resend, Brevo, Postmark and others have
   free tiers. Set it up under **Authentication → Emails → SMTP Settings**.

## Steps

### 1. Create the tables

Open **SQL editor** in the dashboard, paste `supabase/migrations/20261218000000_paper.sql` and run it.
Or, with the CLI, run `supabase link --project-ref YOUR-PROJECT-REF`, then `supabase db push`.

### 2. Deploy the two functions

From the repository root:

```bash
supabase login
```

```bash
supabase link --project-ref YOUR-PROJECT-REF
```

```bash
supabase functions deploy paper
```

```bash
supabase functions deploy prices --no-verify-jwt
```

`prices` is called by the schedule with a shared secret, not a user's sign-in. `supabase/config.toml`
already sets `verify_jwt = false` for it.

### 3. Set the functions' secrets

```bash
supabase secrets set SITE_URL=https://mayank1313khalsa-del.github.io/tradomania ALLOWED_ORIGINS=https://mayank1313khalsa-del.github.io WORKER_SECRET=a-long-random-string-you-make-up
```

| Secret | Meaning |
| --- | --- |
| `SITE_URL` | Where the site is published. The functions read NSE prices and 5-minute bars from `SITE_URL/data/`. |
| `ALLOWED_ORIGINS` | Comma-separated page origins allowed to call the order function from a browser. |
| `WORKER_SECRET` | Any long random string. The schedule sends it, and `prices` refuses calls without it. |
| `MAX_REQUESTS_PER_MINUTE` | Optional, default 60. |

`SUPABASE_URL` and the service key are provided to Edge Functions by Supabase itself. `db.ts` accepts
either the older `SUPABASE_SERVICE_ROLE_KEY` or the newer `SUPABASE_SECRET_KEYS`. The service key
never leaves the server: **never put it in `site/config.js`**.

### 4. Schedule the price worker

1. Open `supabase/cron.sql`.
2. Replace `YOUR-PROJECT-REF` and `YOUR-WORKER-SECRET`. The secret must be the same value as `WORKER_SECRET` above.
3. Run it in the SQL editor.

If `create extension` is refused, switch on **pg_cron** and **pg_net** under **Database →
Extensions**, then run the file again.

To check it: **Integrations → Cron** (or `select * from cron.job_run_details order by start_time desc
limit 5;`) shows each run. **Edge Functions → prices → Logs** shows a line per run, for example
`{"india":{"accounts":0},"crypto":{"accounts":2,"changed":1,...}}`.

### 5. Set up sign-in

1. **Authentication → URL Configuration**:
   - Set **Site URL** to `https://mayank1313khalsa-del.github.io/tradomania/`.
   - Add the same address to **Redirect URLs**.

   The link in the sign-in email brings the visitor back there.
2. **Authentication → Emails → Templates**: in both **Magic Link** and **Confirm signup**, add the
   one-time code, for example `<p>Your Tradomania code: <b>{{ .Token }}</b></p>`. Visitors can then
   type the code into Settings, or click the link on the same device. Supabase's default templates
   contain only the link.
3. Connect custom SMTP (see "Before you start") before inviting anyone outside your team.

### 6. Turn it on in the site

1. Open `site/config.js`.
2. Paste in the **Project URL** and the public **anon** key (or the newer publishable key) from
   **Project Settings → API**.
3. Commit to `main`. The Pages workflow publishes it.

The anon key is designed to be public: row-level security decides what it can read.

```js
window.TRADOMANIA_CONFIG = {
  supabaseUrl: 'https://YOUR-PROJECT-REF.supabase.co',
  supabaseAnonKey: 'eyJ... (the anon / publishable key)',
  functionsRegion: ''            // optional, see below
};
```

### 7. Check it works

1. Open the site, go to **Settings → Cloud account**, sign in with your email, and type the code.
2. In **Paper Trading → Crypto**:
   - Place a small market buy. It should fill at the server's price.
   - Place a limit buy a little below the price, and leave it.
3. In the dashboard, open **Table editor → paper_audit**. You should see `open` and `place` rows.
   When the price reaches your limit, a `settle` row from the worker appears, and the page shows the
   fill within about 30 seconds.

## If crypto orders say there is no price

Binance refuses some cloud regions. The functions use Binance's market-data-only host
(`data-api.binance.vision`), which is generally reachable from cloud servers. If the order function's
logs still show `Binance HTTP 451` or `403`, pin the functions to Mumbai:

- In `site/config.js`, set `functionsRegion: 'ap-south-1'`. The page then calls with
  `?forceFunctionRegion=ap-south-1`.
- In `supabase/cron.sql`, add `'x-region', 'ap-south-1'` to the job's headers and run it again.
  Unschedule the old job first.

## Switch it off again

1. Empty `supabaseUrl` and `supabaseAnonKey` in `site/config.js` and commit. Visitors go back to
   their guest accounts. Cloud accounts stay in Supabase, untouched.
2. Stop the worker: `select cron.unschedule('tradomania-prices');`.
3. To delete everything, drop the three tables, or delete the project.

## What it costs to run

Figures from Supabase's pricing and docs pages, read on 2026-12-18. Check
<https://supabase.com/pricing> for current numbers.

- **Free plan, $0:**
  - 500,000 Edge Function calls a month.
  - The worker alone uses about 43,200 of them (one a minute).
  - Each action a signed-in visitor takes is one more call.
  - While a page is open, it reads the tables every 30 seconds: version numbers only, plus a full
    account only when it changed. Those reads are database requests, not function calls.

  Free projects **are paused after a week of too little activity**. A paused project stops the
  worker and sign-in until you restore it from the dashboard.
- **Pro plan:** about **$25 a month**, which includes $10 of compute credit. Pro projects are not paused.
- **Email:** custom SMTP providers have free tiers that cover a small group.
- **GitHub Pages and Actions** (the site and the engine) stay free for a public repository.

## Security model, in short

- The browser holds only the project URL and the anon key. Row-level security limits it to
  **reading** the signed-in visitor's own rows.
- All writes go through the order function and the worker, which use the service key server-side.
  A browser can ask for an order. It cannot set a price, a fill, a balance or a cash amount:
  - The order function keeps only the order fields the engine reads (`cleanReq`).
  - It fills only at quotes it fetched itself.
- Cloud accounts start fresh at the visitor's starting amount, within fixed bounds. Balances are
  never copied up from a browser.
- Every request and every worker change is in `paper_audit`, with the account version before and
  after.
- Real-money trading does not exist anywhere in this code. No broker is connected and no broker key
  is read.

## What has and has not been tested

- **Tested here:** the order function's request flow and the worker. They ran against an in-memory
  database in `webtests/suites/cloud.js`, about 5,900 generated cases per run. The cases cover:
  - tampered prices
  - repeated order keys
  - lost races between two writers
  - rate limits and bad requests
  - fills from recorded bars, and stop-before-target bars
  - the 3:20 PM square-off and DAY expiry
  - agreement with the browser engine
- **Tested here, through a stand-in:** the browser side (sign-in by code, orders, the worker's fills
  showing up, sign-out, offline errors). It ran in a real browser against
  `webtests/mock/supabase_stand_in.py`, a local stand-in that runs the same request code.
- **Not tested:** a real Supabase project. Creating one needs the owner's account. The Supabase
  adapter in `supabase/functions/_shared/db.ts` and the two `index.ts` files have only been checked
  by reading them against Supabase's documentation. Run step 7 above after setting it up, and treat
  the first days as a trial.

To try the browser side on your own machine without Supabase:

```bash
python3 -I webtests/mock/supabase_stand_in.py 8790
```

Then serve `site/` with a `config.js` whose `supabaseUrl` is `http://127.0.0.1:8790` and whose anon
key is any text. The stand-in's sign-in code is always `123456`. Run the worker by hand:

```bash
curl -X POST -H 'x-worker-secret: local' http://127.0.0.1:8790/functions/v1/prices
```
