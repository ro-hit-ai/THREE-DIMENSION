# Optional: sets up the face-outline helper (MediaPipe Face Landmarker) in its OWN virtual environment, outside the project's.
# Downloads: the mediapipe package and its dependencies (about 130 MB of wheels, about 400 MB on disk) and the model file (3.76 MB).
# Run it yourself when you want the feature; nothing in the app runs it. Everything goes on D: (a pip cache would go to C: otherwise).
#   .\backend\scripts\setup_oval.ps1 [-Venv D:\avatar_tmp\mpvenv]
param([string]$Venv = 'D:\avatar_tmp\mpvenv')
$ErrorActionPreference = 'Stop'
$root = Split-Path (Split-Path $PSScriptRoot)
$env:TEMP = 'D:\avatar_tmp'; $env:TMP = 'D:\avatar_tmp'
python -m venv $Venv
& "$Venv\Scripts\python.exe" -m pip install --no-cache-dir mediapipe
$model = Join-Path $root 'backend\models\face_landmarker.task'
if (-not (Test-Path $model)) {
  Invoke-WebRequest 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task' -OutFile $model
}
Write-Host "Model: $model ($((Get-Item $model).Length) bytes). Its licence is NOT confirmed (see docs/FACE_OVAL.md)."
Write-Host "Add this to the git-ignored .env, then restart the backend:"
Write-Host "OVAL_PYTHON=$Venv\Scripts\python.exe"
