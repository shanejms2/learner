#!/usr/bin/env bash
# Bootstrap backend Python env with uv (no sudo; installs uv to ~/.local/bin if missing).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export PATH="${HOME}/.local/bin:${PATH}"
if ! command -v uv >/dev/null 2>&1; then
  echo "Installing uv to ~/.local/bin …"
  curl -LsSf https://astral.sh/uv/install.sh | sh
  export PATH="${HOME}/.local/bin:${PATH}"
fi
cd "${ROOT}/backend"
uv venv
uv pip install -r requirements.txt
echo "Done. Activate: source ${ROOT}/backend/.venv/bin/activate"
echo "Run API (SQLite default): cd ${ROOT}/backend && .venv/bin/uvicorn main:app --reload --host 127.0.0.1 --port 8000"
