#!/bin/bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/../agent"
if [ -f "$HOME/O2C-WebLab/.ready" ] && [ -r "$HOME/O2C-WebLab/tools/env.sh" ]; then
  . "$HOME/O2C-WebLab/tools/env.sh"
fi
py="${PY:-${PYTHON:-python3}}"
if ! "$py" -c 'import uvicorn,fastapi' >/dev/null 2>&1; then
  echo '未检测到本地开发依赖。可双击 ../agent/app/static/O2C-Check.html 使用同一页面。'
  exit 1
fi
export MODEL_BACKEND=mock OPENAI_API_KEY='' DATABASE_URL='sqlite:///:memory:' PYTHONDONTWRITEBYTECODE=1
echo '本机只读演示。服务启动后请访问 http://127.0.0.1:8000/reconcile 。按 Control+C 停止。'
exec "$py" -m uvicorn offline_demo:app --host 127.0.0.1 --port 8000 --loop asyncio --http h11 --ws none --no-proxy-headers
