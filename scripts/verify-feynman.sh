#!/usr/bin/env bash
# End-to-end Feynman flow against a running API (default http://127.0.0.1:8000).
# With FEYNMAN_MOCK_GRADE=1 and no OPENROUTER_API_KEY, grading is mocked in-process.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
API="${API_BASE:-http://127.0.0.1:8000}"
BACKEND="$ROOT/backend"

if [[ ! -x "$BACKEND/.venv/bin/python" ]]; then
  echo "Run ./scripts/setup-python.sh first" >&2
  exit 1
fi

export FEYNMAN_MOCK_GRADE="${FEYNMAN_MOCK_GRADE:-1}"
cd "$BACKEND"

echo "==> In-process verify (mock grading when no API key)"
.venv/bin/python "$ROOT/scripts/verify_feynman.py"

if ! curl -sf "$API/api/health" >/dev/null 2>&1; then
  echo "==> API not running at $API — start with:"
  echo "    cd backend && .venv/bin/uvicorn main:app --host 127.0.0.1 --port 8000"
  exit 0
fi

echo "==> HTTP verify against $API"
.venv/bin/python "$ROOT/scripts/verify_feynman.py" --http "$API"

echo "==> OK"
