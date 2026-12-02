#!/usr/bin/env bash
cd "$(dirname "$0")/frontend"
PY=$(command -v python3 || command -v python)
echo "Loja em http://localhost:5500"
"$PY" -m http.server 5500
