#!/bin/bash
# Run from any working directory with Node, Python and Playwright for the browser steps.
set -euo pipefail
cd "$(dirname "$0")/.."
d="${1:-results}"
mkdir -p "$d"
py="${PYTHON:-python3}"
unset PYTHONOPTIMIZE URL_BASE PAGE
export PYTHONDONTWRITEBYTECODE=1
"$py" -I tools/check_download.py "$d"
node tools/imports.cjs > "$d/imports.txt"
"$py" tools/sql_check.py > "$d/sql.txt"
node tools/business.cjs > "$d/business.json"
"$py" tools/fresh.py > "$d/fresh.json"
node tools/timing.cjs > "$d/timing.txt"
node practice/verify.cjs all >"$d/all.txt"
node practice/verify.cjs baseline > "$d/baseline.json"
node tools/browser.cjs full "$d/all-batches"
"$py" tools/b-negative.py "$d/all-batches"
"$py" tools/service.py "$d/service" "$d/all-batches"
node practice/scale.cjs
node tools/browser.cjs speed "$d/speed"
PAGE="$d/O2C-Check.html" node tools/browser.cjs clean "$d/reopened"
echo 'PASS regression, UI, API, speed, fresh launch'
