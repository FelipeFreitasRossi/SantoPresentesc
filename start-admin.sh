#!/usr/bin/env bash
set -e
cd "$(dirname "$0")/admin"

if [ ! -d node_modules ]; then
  echo "Instalando dependências do painel (primeira vez)..."
  npm install
fi
[ -f .env ] || cp .env.example .env

echo "Painel administrativo: http://localhost:5173 (o backend precisa estar rodando)"
npm run dev -- --open
