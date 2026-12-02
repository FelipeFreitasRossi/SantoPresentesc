@echo off
cd /d "%~dp0frontend"

if not exist node_modules (
  echo Instalando dependencias do app - primeira vez...
  call npm install
  call npx expo install --fix
)

echo Abra o app Expo Go no celular e escaneie o QR code.
echo Para abrir no navegador, aperte W. Para emulador Android, A.
call npx expo start
pause
