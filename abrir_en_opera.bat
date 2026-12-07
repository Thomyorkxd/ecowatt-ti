@echo off
REM Abre el dashboard en Opera (doble click). No necesita Live Server.
set "OPERA=%LOCALAPPDATA%\Programs\Opera\opera.exe"
if not exist "%OPERA%" set "OPERA=%ProgramFiles%\Opera\opera.exe"
if not exist "%OPERA%" set "OPERA=%ProgramFiles(x86)%\Opera\opera.exe"
if not exist "%OPERA%" (
  echo No encontre Opera. Haz clic derecho en index.html, Abrir con, Opera.
  pause
  exit /b
)
start "" "%OPERA%" "%~dp0index.html"
