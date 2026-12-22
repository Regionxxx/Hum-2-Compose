@echo off
setlocal
cd /d "%~dp0"
if not exist "models\studio-env\Scripts\python.exe" (
  py -3.12 -m venv --without-pip models\studio-env || goto failed
)
set "PY=models\studio-env\Scripts\python.exe"
"%PY%" -c "import torch,torchaudio,demucs,numpy,scipy,onnxruntime,yaml" 2>nul
if errorlevel 1 (
  py -3.12 -m pip --python models\studio-env install setuptools==75.8.0 wheel==0.45.1 || goto failed
  py -3.12 -m pip --python models\studio-env install --no-build-isolation numpy==1.26.4 scipy==1.15.3 onnxruntime==1.22.1 torch==2.5.1 torchaudio==2.5.1 demucs==4.0.1 openunmix==1.3.0 PyYAML==6.0.5 || goto failed
)
"%PY%" tools\setup_stems.py || goto failed
exit /b 0
:failed
echo Separation setup failed. Check Python 3.12, the network and free disk space.
exit /b 1
