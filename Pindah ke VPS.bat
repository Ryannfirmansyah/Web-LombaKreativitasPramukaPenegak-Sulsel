@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title Pindah Web Laga Nalar Lantara ke VPS
echo ============================================================
echo   PINDAHKAN / PERBARUI WEB LAGA NALAR LANTARA KE VPS
echo ============================================================
echo.
if not exist "server.js" (echo File ini harus berada di folder WebLagaNalarLantara.& pause & exit /b 1)
if not exist "deploy\vps\pasang.sh" (echo File deploy\vps\pasang.sh tidak ditemukan.& pause & exit /b 1)
where ssh >nul 2>&1 || (echo Program ssh tidak ada di Windows ini.& pause & exit /b 1)

set "IP="
set /p "IP=Alamat IP VPS              : "
if "%IP%"=="" (echo IP wajib diisi.& pause & exit /b 1)
set "DOMAIN="
set /p "DOMAIN=Domain (Enter jika belum)  : "
if "%DOMAIN%"=="" set "DOMAIN=-"
set "USR="
set /p "USR=User VPS (Enter = root)    : "
if "%USR%"=="" set "USR=root"
set "PRT="
set /p "PRT=Port SSH (Enter = 22)     : "
if "%PRT%"=="" set "PRT=22"
echo.
echo   T = perbarui kode / domain saja, data di VPS tetap  (PILIHAN NORMAL)
echo   Y = TIMPA data VPS dengan data laptop ini (hanya untuk pindah pertama kali)
choice /c YT /n /m "Pilih [Y/T]: "
if errorlevel 2 (set "BAWA=0") else (set "BAWA=1")

if "%BAWA%"=="0" goto kemas
echo.
echo PERINGATAN: data peserta, nilai, dan berkas di VPS akan diganti dengan data laptop ini.
set "KONF="
set /p "KONF=Ketik TIMPA untuk melanjutkan, atau Enter untuk batal: "
if /i not "%KONF%"=="TIMPA" (echo Dibatalkan. Data di VPS tidak diubah.& pause & exit /b 1)
curl.exe -s -o nul --max-time 3 http://127.0.0.1:3000/ >nul 2>&1
if not errorlevel 1 goto masihnyala

:kemas
set "PAKET=%TEMP%\lantara-paket.tar.gz"
if exist "%PAKET%" del /q "%PAKET%"
set "ISI=server.js package.json PANDUAN.md src public scripts deploy"
if "%BAWA%"=="1" set "ISI=%ISI% data"
echo.
echo Mengemas web...
tar -czf "%PAKET%" --exclude=data/cadangan %ISI%
if errorlevel 1 (echo Gagal mengemas.& pause & exit /b 1)

set "SSHOPT=-o StrictHostKeyChecking=accept-new -o ServerAliveInterval=30 -o ConnectTimeout=15"
echo.
echo [1/2] Mengirim ke VPS. Ketik kata sandi VPS bila diminta (tidak tampil saat diketik).
scp -P %PRT% %SSHOPT% "%PAKET%" "deploy\vps\pasang.sh" %USR%@%IP%:
if errorlevel 1 (echo Gagal mengirim. Periksa IP, user, dan kata sandi VPS.& pause & exit /b 1)

set "JALAN=bash pasang.sh %DOMAIN% lantara-paket.tar.gz"
if /i not "%USR%"=="root" set "JALAN=sudo %JALAN%"
echo.
echo [2/2] Memasang di VPS, sekitar 2-5 menit. Ketik kata sandi lagi bila diminta.
ssh -p %PRT% -t %SSHOPT% %USR%@%IP% "%JALAN%"
if errorlevel 1 (echo.& echo Pemasangan gagal. Baca pesan di atas, perbaiki, lalu jalankan lagi (aman diulang).& pause & exit /b 1)
echo.
echo Selesai. Alamat web tertera di atas.
pause
exit /b 0

:masihnyala
echo.
echo Server di laptop masih menyala.
echo Tutup dulu jendela "Jalankan Server" supaya data tersalin utuh,
echo lalu jalankan file ini lagi.
pause
exit /b 1
