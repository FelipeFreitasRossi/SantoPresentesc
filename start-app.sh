#!/usr/bin/env bash
set -e
cd "$(dirname "$0")/frontend"

if [ ! -d node_modules ]; then
  echo "Instalando dependências do app (primeira vez)..."
  npm install
  npx expo install --fix
fi

echo "Abra o app Expo Go no celular e escaneie o QR code."
echo "Para abrir no navegador, aperte W. Para emulador Android, A. Para simulador iOS, I."
npx expo start
