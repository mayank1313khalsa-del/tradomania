#!/bin/sh
# Generated tests for the browser code: Python computes the cross-check cases, then the
# JavaScript suites run under Node if it is installed, else macOS's JavaScriptCore.
set -e
cd "$(dirname "$0")/.."
python3 -I webtests/gen_fixtures.py
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc
if command -v node >/dev/null 2>&1; then node webtests/run.js "$@"
elif [ -x "$JSC" ]; then "$JSC" -m webtests/run.js -- "$@"
else echo "Needs Node 18+ or macOS JavaScriptCore" >&2; exit 2; fi
