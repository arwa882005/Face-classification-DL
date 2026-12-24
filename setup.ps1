$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
$env:UV_PYTHON_INSTALL_DIR="$PWD\.python"
$env:UV_CACHE_DIR="$PWD\.uvcache"
if (!(Test-Path '.venv/Scripts/python.exe')) {
    $installed = Get-ChildItem -Path '.python/cpython-3.11*/python.exe' -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($installed) { uv venv --python $installed.FullName .venv } else { uv venv --python 3.11 .venv }
    if ($LASTEXITCODE) {throw 'Python environment failed'}
}
uv pip install --python .venv/Scripts/python.exe -r requirements.lock
if ($LASTEXITCODE) {throw 'Installation failed'}
& .venv/Scripts/python.exe -m unittest -v
if ($LASTEXITCODE) {throw 'Tests failed'}
& .venv/Scripts/python.exe -c "import json; from src.organizer import configure; configure(json.load(open('arcface.json'))); print('Model loading passed')"
if ($LASTEXITCODE) {throw 'Check model compatibility'}
