@echo off
setlocal
cd /d "%~dp0"
call setup-separation.cmd || goto failed
echo Downloading and verifying the optional PaSST OpenMIC model (326 MiB).
"models\studio-env\Scripts\python.exe" tools\setup_stems.py --instruments || goto failed
echo OpenMIC ready. Open a new studio tab to use instrument detection.
exit /b 0
:failed
echo Unable to install instrument detection. The mixer can still run without it.
pause
exit /b 1
