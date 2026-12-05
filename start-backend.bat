@echo off
cd /d "%~dp0backend"

if not exist .env (
  copy .env.example .env >nul
  echo Criei backend\.env - preencha MONGODB_URI e JWT_SECRET e rode de novo.
  pause
  exit /b 1
)

if not exist .venv (
  echo Criando ambiente virtual...
  python -m venv .venv
  .venv\Scripts\python -m pip install --upgrade pip
  .venv\Scripts\pip install -r requirements.txt
  echo Populando catalogo inicial...
  .venv\Scripts\python -m scripts.seed
)

echo Conferindo dependencias do Python...
.venv\Scripts\pip install -q -r requirements.txt

echo API em http://localhost:8000  (docs: http://localhost:8000/docs)
.venv\Scripts\uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
pause
