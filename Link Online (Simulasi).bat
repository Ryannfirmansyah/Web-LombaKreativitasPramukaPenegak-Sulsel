@echo off
title Laga Nalar Lantara - Link Online (Simulasi)
cd /d "%~dp0"
powershell -NoProfile -Command "try{Invoke-WebRequest http://localhost:3000/api/info -UseBasicParsing -TimeoutSec 3 | Out-Null}catch{exit 1}"
if errorlevel 1 (
  echo Server belum jalan, menyalakan "Jalankan Server.bat" dulu...
  start "" "Jalankan Server.bat"
  timeout /t 6 >nul
)
echo.
echo  Tunggu beberapa detik sampai muncul alamat:
echo     https://xxxx-xxxx.trycloudflare.com
echo  Bagikan alamat itu ke peserta simulasi. JANGAN tutup jendela ini selama simulasi.
echo  Alamat berubah setiap kali file ini dijalankan ulang.
echo.
tools\cloudflared.exe tunnel --no-autoupdate --edge-ip-version 4 --protocol http2 --url http://localhost:3000
pause