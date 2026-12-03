#!/usr/bin/env bash
# Render start command.
#
#   ./start.sh
#
# Runs the Alembic migration, then boots the ASGI app. The preflight check turns
# a mis-set root directory (by far the most common Render failure) into a clear
# message instead of "Could not import module".
set -euo pipefail

echo "==> CODEBREAKERS API boot"
echo "==> cwd: $(pwd)"

if [ ! -f "app/main.py" ] && [ ! -f "backend/app/main.py" ]; then
  echo "FATAL: app/main.py not found."
  echo "       Set the Render service 'Root Directory' to 'backend' (or clear it"
  echo "       and let start.sh cd into backend/ automatically)."
  exit 1
fi

# Allow the service to run from the repository root as well as from backend/.
if [ ! -f "app/main.py" ] && [ -f "backend/app/main.py" ]; then
  cd backend
  echo "==> switched to $(pwd)"
fi

echo "==> alembic upgrade head"
alembic upgrade head

echo "==> uvicorn app.main:app on port ${PORT:-8001}"
exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8001}"
