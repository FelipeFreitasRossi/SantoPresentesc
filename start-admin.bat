@echo off
cd /d "%~dp0admin"

if not exist node_modules (
  echo Instalando dependencias do painel - primeira vez...
  call npm install
)
if not exist .env copy .env.example .env >nul

echo.
echo Painel administrativo: http://localhost:5173
echo (o backend precisa estar rodando em outra janela)
echo.
call npm run dev -- --open
pause
