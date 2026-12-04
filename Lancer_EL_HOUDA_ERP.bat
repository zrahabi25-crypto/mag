@echo off
setlocal EnableDelayedExpansion
title SARL EL HOUDA TRANS - SERVEUR ERP
color 1F
echo ========================================================================
echo   SARL EL HOUDA TRANS - APPLICATION ERP FENETRE UNIQUE (LAN / VPN)
echo ========================================================================
echo.
set "EL_HOUDA_PORT=8090"
set "PY_CMD="

rem 1) Tester py -3 (Python Launcher Windows)
py -3 -c "import sys; print(sys.version)" >nul 2>&1
if %errorlevel%==0 (
    set "PY_CMD=py -3"
    goto :FOUND_PY
)

rem 2) Tester python dans PATH (en ignorant le faux raccourci Microsoft Store)
python -c "import sys; print(sys.version)" >nul 2>&1
if %errorlevel%==0 (
    set "PY_CMD=python"
    goto :FOUND_PY
)

rem 3) Chercher dans les dossiers standards de Windows
for %%D in ("%LOCALAPPDATA%\Programs\Python\Python3*" "C:\Python3*" "C:\Program Files\Python3*") do (
    if exist "%%~D\python.exe" (
        "%%~D\python.exe" -c "import sys" >nul 2>&1
        if !errorlevel!==0 (
            set "PY_CMD=%%~D\python.exe"
            goto :FOUND_PY
        )
    )
)

echo [ERREUR] Python 3 n'est pas installe sur cet ordinateur.
echo.
echo Pour lancer l'application :
echo   1. Telechargez Python 3 (gratuit) : https://www.python.org/downloads/
echo   2. Lors de l'installation, COCHEZ la case : [X] Add Python to PATH
echo   3. Relancez ensuite ce fichier Lancer_EL_HOUDA_ERP.bat
echo.
set /p OPEN_DL=Voulez-vous ouvrir la page de telechargement de Python maintenant ? (O/N) : 
if /I "%OPEN_DL%"=="O" start https://www.python.org/downloads/
echo.
pause
exit /b 1

:FOUND_PY
echo Python detecte : %PY_CMD%
echo Demarrage du serveur central EL HOUDA TRANS...
echo Ne fermez pas cette fenetre noire pendant que vous utilisez l'application.
echo.
cd /d "%~dp0"
%PY_CMD% "server.py"
echo.
echo Le serveur s'est arrete. Appuyez sur une touche pour fermer cette fenetre.
pause
