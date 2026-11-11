@echo off
chcp 65001 >nul
title Laga Nalar Lantara - Server CBT
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js belum terpasang. Unduh versi LTS 22 atau lebih baru di https://nodejs.org lalu jalankan lagi.
  pause
  exit /b 1
)
if "%PORT%"=="" set PORT=3000
echo.
echo  Jangan tutup jendela ini selama ujian berlangsung.
echo  Matikan mode tidur/sleep laptop dan sambungkan charger.
echo.
node --disable-warning=ExperimentalWarning server.js
echo.
echo Server berhenti.
pause
