#!/bin/bash
set -euo pipefail
umask 077
cd "$(dirname "$0")"
if [ -f "$HOME/O2C-WebLab/.ready" ] && [ -r "$HOME/O2C-WebLab/tools/env.sh" ]; then
  . "$HOME/O2C-WebLab/tools/env.sh"
fi
py="${PY:-${PYTHON:-python3}}"
export PYTHONUTF8=1 PYTHONDONTWRITEBYTECODE=1
unset PYTHONOPTIMIZE
if ! command -v "$py" >/dev/null || ! command -v node >/dev/null; then
  echo "离线自测需要 Python 3 和 Node.js 24。直接使用 ../agent/app/static/O2C-Check.html 无需安装。"
  exit 1
fi
run_dir="$(mktemp -d "$PWD/checks-XXXXXXXX")"
echo "自测结果目录　$run_dir"
"$py" -I tools/check_download.py "$run_dir"
echo '1 / 5　交付页面指纹一致'
node tools/imports.cjs > "$run_dir/imports.txt"
"$py" tools/sql_check.py > "$run_dir/sql.txt"
echo '2 / 5　导入和 SQLite 只读校验通过'
node tools/business.cjs > "$run_dir/business.json"
"$py" tools/fresh.py > "$run_dir/fresh.json"
echo '3 / 5　55 个业务场景与 5,400 条新生成记录通过'
node practice/verify.cjs all | tee "$run_dir/all.txt"
grep -q 'Passed 21/21' "$run_dir/all.txt"
echo '4 / 5　开发验收通过'
node practice/verify.cjs baseline > "$run_dir/baseline.json"
"$py" -I - "$run_dir" <<'PY'
import sys,json,pathlib
d=pathlib.Path(sys.argv[1])
def get(file):
    return json.loads((d/file).read_text(encoding='utf8'))
b=get("baseline.json")
assert b['edge_cases']==len(b['passed'])==23
assert b['clear']['fp']==b['clear']['fn']==b['total_abs_error_cents']==0
assert b['invoice_all_fields_correct']==1000 and b['receipt_class_correct']==1140
assert get('business.json')['passed']==55
f=get("fresh.json")['batches']
assert sum(x['invoices']+x['receipts'] for x in f)==5400
PY
echo '5 / 5　原始 23 项和 2,140 行基准通过'
echo 'PASS　离线核心自测通过。浏览器性能、FastAPI、人工计时和企业数据验收为独立步骤。'
