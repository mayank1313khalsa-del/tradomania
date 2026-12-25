# Deploying Tradomania, and rolling back

## How the site is built and published

There is no build step. `site/` is the whole website:

- plain HTML, CSS and JavaScript modules
- one Web Worker for the analysis
- the engine's data files in `site/data/`

GitHub Pages serves it from the repository's Actions workflow, `.github/workflows/live.yml`.

**When the workflow runs:**

- on every push to `main`
- every 5 minutes from 8:30 AM to 4:25 PM IST, Monday to Friday
- every hour, all week (crypto and after-hours)
- on demand: **Actions → Live market page → Run workflow**

GitHub can start scheduled runs late, or skip them when it is busy. The page shows the age of every
price for this reason.

**What one run does:**

1. Installs Python 3.12 and numpy.
2. Restores the engine's paper books and alerts from the `state` branch.
3. Runs `scripts/engine.py`, the 11 desks. It writes:
   - `site/data/engine.json`
   - `site/data/market.json`
   - one 5-minute bar file per symbol in `site/data/bars/`
4. Saves the books back to the `state` branch. This is a force-push: the branch holds only the
   latest state.
5. Uploads `site/` and publishes it to Pages.

`site/data/` is not committed; each run regenerates it. Tests and test tools (`tests/`, `webtests/`)
and the backend (`supabase/`) are not part of the published site.

**The Tests workflow** (`.github/workflows/tests.yml`) runs on every push except to `state`:

- the Python tests (the skills and the engine)
- the generated tests for the web app (`webtests/run.sh`), under Node

## The 2.0 release

2.0 was developed on the `tradomania-2.0` branch. Releasing it means fast-forwarding `main` to that
branch and pushing. The push starts the workflow, which runs the engine once and publishes the new
site.

**What changes for visitors:**

- `index.html` is the app. In 3.0: Home, Discover, Intelligence (with Market analysis), AutoPilot,
  Paper Trading, Strategy Lab, Portfolio, Academy, plus Settings and System health.
  How to roll back 3.0: [engine/RELEASE.md](engine/RELEASE.md).
- The 1.x page was kept at `/legacy/` until 4.0, which removed it because it offered practice trades on NSE shares.
- Old links (`#picks`, `#book`, `#desks`, `#SYMBOL` and so on) are redirected to their 2.0 pages.
- Practice accounts are new (guest mode, in each browser). Nothing from 1.x is lost: 1.x kept no
  personal accounts.

**What changes in the engine** (from its next run):

- Closed paper trades carry estimated costs (`costs`, `net`, `R_net`), and cash is charged for them.
- A stop that the price gapped through fills at the bar's open.
- The bar a position was opened on can no longer close it.
- A position left past the flat-by time closes at that time's price.
- Bar files gain volume.

The positions saved on the `state` branch were checked and are compatible.

**After the push, check:**

1. **Actions**: the "Live market page" run for the push is green, and so is the "Tests" run.
2. The site loads, and the status pill shows NSE and crypto state.
3. Home has the engine's picks, and Discover lists stocks and coins.
4. An analysis runs end to end, and a crypto paper order fills.

GitHub Pages caches files for about 10 minutes. Right after a deploy, a browser can briefly mix old
and new files. A hard refresh (Ctrl+Shift+R, or Cmd+Shift+R) fixes it.

## Rolling back

Two backup branches were pushed before any 2.0 change:

| Branch | What it holds |
| --- | --- |
| `backup/pre-2.0-2026-12-18` | `main` exactly as it was before 2.0 (commit `7710fae`) |
| `backup/state-2026-12-18` | the engine's paper books and alerts as they were before 2.0 |

**Undo the site, keeping history (recommended).** This adds one commit that restores every file to
1.x, and the workflow republishes the old site:

```bash
git checkout main && git pull
```

```bash
git revert --no-edit 7710fae..HEAD
```

```bash
git push origin main
```

If `git revert` stops on a conflict, use the next option instead.

**Undo the site by moving `main` back.** This rewrites `main`'s history: anyone who pulled 2.0 must
reset. Use it only if the revert is not possible:

```bash
git push --force-with-lease origin backup/pre-2.0-2026-12-18:main
```

**Put the engine's books back.** This is only needed if 2.0's engine changes have to be undone too.
It replaces the `state` branch, so any trades the engine made since then are dropped from its book:

```bash
git push --force origin backup/state-2026-12-18:state
```

**Switch off cloud accounts** (if they were turned on): empty the two values in `site/config.js`,
then follow "Switch it off again" in [BACKEND.md](BACKEND.md).

Visitors' guest practice accounts live in their own browsers. A rollback does not touch them, and
1.x simply ignores them.
