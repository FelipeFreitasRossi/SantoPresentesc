@echo off
cd /d "%~dp0frontend"
echo Loja em http://localhost:5500
start "" http://localhost:5500
python -m http.server 5500
