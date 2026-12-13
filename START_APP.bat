@echo off
title TaskManager - Pornire aplicatie
color 0A

echo.
echo  ============================================
echo   TaskManager - Aplicatie Mobila
echo  ============================================
echo.

cd /d "%~dp0"

:: Verifica Node.js
where node >nul 2>&1
if %errorlevel% neq 0 (
    echo  EROARE: Node.js nu este instalat!
    echo  Descarca de la: https://nodejs.org
    pause
    exit /b 1
)

:: Verifica conexiunea la Supabase
echo  Verificam conexiunea la Supabase...
powershell -Command "try { $r = Invoke-WebRequest -Uri 'https://hikfqhnlpnklxvprzcau.supabase.co/rest/v1/' -TimeoutSec 5 -ErrorAction Stop; Write-Host '  Supabase: ONLINE' } catch { Write-Host '  Supabase: OFFLINE - vei putea folosi doar modul demo' }"

echo.
echo  Se porneste serverul Metro...
echo.

:: Porneste Metro Bundler intr-o fereastra separata
start "Metro Bundler - TaskManager" cmd /k "cd /d "%~dp0" && npm run start -- --port 8097"

:: Asteapta sa porneasca serverul
echo  Asteptam pornirea serverului (10 secunde)...
timeout /t 10 /nobreak >nul

:: Deschide browserul cu aplicatia SI dashboard-ul Supabase
echo  Deschidem aplicatia si Supabase in browser...
start "" "http://localhost:8097"
timeout /t 2 /nobreak >nul
start "" "https://supabase.com/dashboard/project/hikfqhnlpnklxvprzcau"

echo.
echo  ============================================
echo   Aplicatia ruleaza la: http://localhost:8097
echo   
echo   Pentru telefon: scanati QR-ul din fereastra
echo   Metro cu aplicatia Expo Go
echo.
echo   Supabase (conturi cloud): mereu activ
echo   https://hikfqhnlpnklxvprzcau.supabase.co
echo  ============================================
echo.
echo  Apasati orice tasta pentru a inchide...
pause >nul
