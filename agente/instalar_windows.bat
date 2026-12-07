@echo off
REM Ejecutar como administrador. Instala psutil y deja el agente corriendo al encender el PC.
cd /d "%~dp0"
pip install psutil
for /f "delims=" %%i in ('where pythonw') do set PYW=%%i
schtasks /Create /TN "EcoWattAgente" /TR "\"%PYW%\" \"%~dp0agente.py\"" /SC ONSTART /RU SYSTEM /F
schtasks /Run /TN "EcoWattAgente"
echo Agente instalado.
pause
