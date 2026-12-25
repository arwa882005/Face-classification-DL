@echo off
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Run setup_app.ps1 first. See README.md.
  pause
  exit /b 1
)
echo FaceOrganizer: http://127.0.0.1:8765
echo Keep this window open. Close it to stop the app.
".venv\Scripts\python.exe" -m app.server %*
if errorlevel 1 pause
