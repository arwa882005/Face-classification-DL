# One-time setup for the photo library app. Needs Python 3.11 and an internet connection.
Set-Location $PSScriptRoot
if (-not (Test-Path .venv)) { py -3.11 -m venv .venv }
$python = '.\.venv\Scripts\python.exe'
if (-not (Test-Path $python)) { Write-Host 'Python 3.11 was not found. Install it from python.org, then run this again.'; exit 1 }
foreach ($step in @('-m pip install -r requirements.lock', '-m pip install -r requirements-app.txt', 'prepare_models.py')) {
    & $python $step.Split(' ')
    if ($LASTEXITCODE -ne 0) { Write-Host "This step failed: python $step"; exit 1 }
}
Write-Host 'Ready. Double-click start.bat to open the app.'
