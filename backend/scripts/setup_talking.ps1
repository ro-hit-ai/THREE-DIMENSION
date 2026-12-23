# Optional: sets up the talking photo (SadTalker) in its OWN environment, on D:. See docs/TALKING_PHOTO.md.
# It lists what it will download and asks before it starts. Needs Python 3.10 or 3.11 (py -3.10 or py -3.11).
#   .\backend\scripts\setup_talking.ps1 [-Sharpen] [-OpenVino] [-Size512] [-Cpu | -Gpu] [-Root D:\avatar_tools]
# Without -Cpu or -Gpu it looks for an NVIDIA graphics card and uses it when there is one.
param([switch]$Gpu, [switch]$Cpu, [switch]$Sharpen, [switch]$OpenVino, [switch]$Size512, [string]$Root = 'D:\avatar_tools')
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force 'D:\avatar_tmp' | Out-Null
$env:TEMP = 'D:\avatar_tmp'; $env:TMP = 'D:\avatar_tmp'  # pip unpacks large wheels in TEMP; keep that off C:
$py = $null
foreach ($v in '3.10', '3.11') { & py "-$v" -c "import sys" 2>$null; if ($LASTEXITCODE -eq 0) { $py = $v; break } }
if (-not $py) { Write-Host 'Python 3.10 or 3.11 is needed (python.org, Windows installer). Nothing was done.'; exit 1 }
$a = @("$PSScriptRoot\setup_talking.py", '--root', $Root)
if ($Gpu) { $a += '--gpu' }; if ($Cpu) { $a += '--cpu' }; if ($OpenVino) { $a += '--openvino' }; if ($Sharpen) { $a += '--sharpen' }; if ($Size512) { $a += '--size512' }
& py "-$py" @a
