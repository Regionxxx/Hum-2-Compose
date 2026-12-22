@echo off
setlocal
cd /d "%~dp0"
call setup-separation.cmd || goto humming
"models\studio-env\Scripts\python.exe" tools\studio_server.py --download --open || goto failed
exit /b 0
:humming
echo Starting the humming studio without separation.
if not exist ".venv\Scripts\python.exe" (
  py -3.12 -m venv --without-pip .venv || goto failed
)
".venv\Scripts\python.exe" -c "import numpy, scipy, onnxruntime" 2>nul
if errorlevel 1 (
  py -3.12 -m pip --python .venv install --only-binary=:all: numpy==2.3.5 scipy==1.15.3 onnxruntime==1.22.1 || goto failed
)
".venv\Scripts\python.exe" tools\studio_server.py --download --open || goto failed
exit /b 0
:failed
echo Startup failed. Check Python 3.12, network and port 8765.
pause
exit /b 1
