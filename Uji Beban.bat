@echo off
chcp 65001 >nul
title Laga Nalar Lantara - Uji Beban
cd /d "%~dp0"
echo Menjalankan simulasi 600 peserta serentak di server terpisah (data asli tidak tersentuh)...
node --disable-warning=ExperimentalWarning scripts\uji-beban.js --peserta 600 --menit 2 --port 3901
pause
