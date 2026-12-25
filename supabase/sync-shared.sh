#!/bin/sh
# The Edge Functions run the browser's own paper engine and the help bot's own rules for open questions. Copy it here after changing any of these
# files in site/js/core (tests/test_repo.py fails while the copies differ).
set -e
cd "$(dirname "$0")/.."
for f in paper.js fin.js util.js clock.js helpai.js; do cp "site/js/core/$f" "supabase/functions/_shared/$f"; done
echo "copied paper.js fin.js util.js clock.js helpai.js to supabase/functions/_shared/"
