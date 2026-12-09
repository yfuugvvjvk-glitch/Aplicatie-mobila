@echo off
title TaskManager - Pornire aplicatie
color 0A

echo.
echo  ============================================
echo   TaskManager - Aplicatie Mobila
echo  ============================================
echo.
echo  Se porneste serverul...
echo.

cd /d "%~dp0"

:: Verifica daca Node.js e instalat
where node >nul 2>&1
if %errorlevel% neq 0 (
    echo  EROARE: Node.js nu este instalat!
    echo  Descarca de la: https://nodejs.org
    pause
    exit /b 1
)

:: Porneste Metro Bundler in fundal
start "Metro Bundler" cmd /k "cd /d "%~dp0" && npm run start -- --port 8097"

:: Asteapta 8 secunde sa porneasca serverul
echo  Asteptam pornirea serverului (8 secunde)...
timeout /t 8 /nobreak >nul

:: Deschide automat browserul
echo  Deschidem aplicatia in browser...
start "" "http://localhost:8097"

echo.
echo  ============================================
echo   Aplicatia ruleaza la: http://localhost:8097
echo   Scanati QR-ul din fereastra Metro cu
echo   Expo Go pentru acces de pe telefon.
echo  ============================================
echo.
echo  Apasati orice tasta pentru a inchide acest mesaj.
echo  (Fereastra Metro trebuie sa ramana deschisa!)
pause >nul
