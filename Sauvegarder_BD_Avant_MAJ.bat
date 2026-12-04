@echo off
title SARL EL HOUDA TRANS - SAUVEGARDE SECURISEE BASE DE DONNEES
cd /d "%~dp0"
if not exist "backups" mkdir "backups"
for /f "tokens=1-4 delims=/.- " %%a in ("%date%") do set DT=%%c-%%b-%%a
for /f "tokens=1-2 delims=: " %%a in ("%time%") do set TM=%%a%%b
set TM=%TM: =0%
if exist "el_houda_trans.db" (
    copy /Y "el_houda_trans.db" "backups\el_houda_trans_AVANT_MAJ_%DT%_%TM%.db" >nul
    echo =====================================================================
    echo  [OK] Copie de securite creee dans : backups\el_houda_trans_AVANT_MAJ_%DT%_%TM%.db
    echo  Votre base de donnees en service est 100%% protegee.
    echo =====================================================================
) else (
    echo [INFO] Fichier el_houda_trans.db introuvable dans ce dossier.
)
pause
