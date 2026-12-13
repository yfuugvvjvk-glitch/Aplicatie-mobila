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
powershell -NoProfile -Command "try { $r = Invoke-WebRequest -UseBasicParsing -Uri 'https://hikfqhnlpnklxvprzcau.supabase.co/rest/v1/' -TimeoutSec 5 -ErrorAction Stop; Write-Host '  Supabase: ONLINE' } catch { if ($_.Exception.Response) { Write-Host '  Supabase: ONLINE (endpointul raspunde)' } else { Write-Host '  Supabase: OFFLINE - vei putea folosi doar modul demo' } }"

echo.
echo  Se porneste serverul Metro...
echo.

:: Porneste Expo pentru web intr-o fereastra separata; QR-ul ramane disponibil pentru telefon
start "Expo - TaskManager" /D "%~dp0" cmd /k "npm run web -- --port 8097"

:: Asteapta raspunsul serverului web, inclusiv timpul initial de bundling
echo  Asteptam pornirea aplicatiei web...
powershell -NoProfile -Command "$deadline = (Get-Date).AddSeconds(90); do { try { $response = Invoke-WebRequest -UseBasicParsing -Uri 'http://localhost:8097' -TimeoutSec 3 -ErrorAction Stop; if ($response.StatusCode -eq 200) { exit 0 } } catch { }; Start-Sleep -Seconds 2 } while ((Get-Date) -lt $deadline); exit 1"
if %errorlevel% neq 0 (
    echo  EROARE: Serverul web nu a raspuns in 90 de secunde.
    echo  Verifica fereastra Expo si portul 8097, apoi incearca din nou.
    pause
    exit /b 1
)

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
echo   Supabase (conturi cloud): depinde de disponibilitatea serviciului
echo   https://hikfqhnlpnklxvprzcau.supabase.co
echo  ============================================
echo.
echo  Apasati orice tasta pentru a inchide...
pause >nul
