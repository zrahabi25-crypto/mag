@echo off
setlocal EnableDelayedExpansion
title SARL EL HOUDA TRANS - INSTALLATION & ACTIVATION SERVEUR ERP
color 1F
echo ========================================================================
echo   SARL EL HOUDA TRANS - INSTALLATION RAPIDE DU SERVEUR ERP (PORT 8090)
echo ========================================================================
echo.
cd /d "%~dp0"
set "EL_HOUDA_PORT=8090"

rem 1) Ouverture automatique du port 8090 dans le Pare-feu Windows
echo [1/3] Configuration du Pare-feu Windows (Port %EL_HOUDA_PORT%)...
netsh advfirewall firewall show rule name="EL_HOUDA_ERP_8090" >nul 2>&1
if %errorlevel% neq 0 (
    netsh advfirewall firewall add rule name="EL_HOUDA_ERP_8090" dir=in action=allow protocol=TCP localport=%EL_HOUDA_PORT% >nul 2>&1
    if !errorlevel!==0 (
        echo       [OK] Port %EL_HOUDA_PORT% ouvert pour tous les PC et telephones du reseau.
    ) else (
        echo       [INFO] Lancez ce fichier en tant qu'Administrateur une seule fois pour ouvrir le Pare-feu automatiquement.
    )
) else (
    echo       [OK] Regle Pare-feu deja active.
)

rem 2) Creation d'un raccourci sur le Bureau
echo [2/3] Creation du raccourci Bureau "EL HOUDA TRANS ERP"...
powershell -NoProfile -Command "$ws=New-Object -ComObject WScript.Shell; $s=$ws.CreateShortcut([Environment]::GetFolderPath('Desktop')+'\EL HOUDA TRANS ERP.lnk'); $s.TargetPath='%~dp0Lancer_EL_HOUDA_ERP.bat'; $s.WorkingDirectory='%~dp0'; $s.Save()" >nul 2>&1
echo       [OK] Raccourci cree sur le Bureau.

rem 3) Lancement du serveur central
echo [3/3] Demarrage du serveur central EL HOUDA TRANS...
echo.
call "%~dp0Lancer_EL_HOUDA_ERP.bat"
