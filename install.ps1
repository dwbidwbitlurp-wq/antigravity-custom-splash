$ErrorActionPreference = 'Stop'

$WithPreset = ($env:AGY_WITH_PRESET -eq '1') -or ($args -contains '--with-preset')
$RepoUrl = 'https://github.com/dwbidwbitlurp-wq/antigravity-custom-splash/archive/refs/heads/main.zip'
$TmpRoot = Join-Path $env:TEMP ("agy-custom-splash-" + [Guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Path $TmpRoot -Force | Out-Null

try {
  $ZipPath = Join-Path $TmpRoot 'plugin.zip'
  Write-Host 'Downloading Custom Splash plugin...' -ForegroundColor Cyan
  Invoke-WebRequest -Uri $RepoUrl -OutFile $ZipPath -UseBasicParsing
  Expand-Archive -Path $ZipPath -DestinationPath $TmpRoot -Force

  $Extracted = Get-ChildItem -Path $TmpRoot -Directory | Select-Object -First 1
  if (-not $Extracted) { throw 'Failed to locate extracted plugin directory.' }

  $InstallJs = Join-Path $Extracted.FullName 'scripts\install.js'
  $InstallArgs = @($InstallJs)
  if ($WithPreset) { $InstallArgs += '--with-preset' }

  $NodeCmd = Get-Command node -ErrorAction SilentlyContinue
  if ($NodeCmd) {
    & $NodeCmd.Source @InstallArgs
  } else {
    $Candidates = @(
      (Join-Path $env:LOCALAPPDATA 'Programs\antigravity\Antigravity.exe'),
      (Join-Path $env:LOCALAPPDATA 'Programs\Antigravity\Antigravity.exe'),
      (Join-Path $env:ProgramFiles 'Antigravity\Antigravity.exe')
    )
    $AgyExe = $Candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
    if (-not $AgyExe) { throw 'Neither Node.js nor Antigravity.exe found.' }
    $env:ELECTRON_RUN_AS_NODE = '1'
    $env:ELECTRON_NO_ASAR = '1'
    & $AgyExe @InstallArgs
  }
} finally {
  Remove-Item -Path $TmpRoot -Recurse -Force -ErrorAction SilentlyContinue
}
