#!/usr/bin/env bash
set -e
cd "$(dirname "$0")/backend"

if [ ! -f .env ]; then
  cp .env.example .env
  echo "Criei backend/.env — preencha MONGODB_URI e JWT_SECRET e rode de novo."
  exit 1
fi

PY=$(command -v python3 || command -v python)
if [ ! -d .venv ]; then
  echo "Criando ambiente virtual..."
  "$PY" -m venv .venv
  ./.venv/bin/pip install --upgrade pip
  ./.venv/bin/pip install -r requirements.txt
  echo "Populando catálogo inicial..."
  ./.venv/bin/python -m scripts.seed
fi

echo "Conferindo dependências do Python..."
./.venv/bin/pip install -q -r requirements.txt

echo "API em http://localhost:8000  (docs: http://localhost:8000/docs)"
./.venv/bin/uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
