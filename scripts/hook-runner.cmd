@echo off
setlocal
set "ELECTRON_RUN_AS_NODE=1"
set "ELECTRON_NO_ASAR=1"
for %%C in ("%LOCALAPPDATA%\Programs\antigravity\Antigravity.exe" "%LOCALAPPDATA%\Programs\Antigravity\Antigravity.exe" "%ProgramFiles%\Antigravity\Antigravity.exe") do (
  if exist %%C (
    %%C "%~1"
    exit /b %ERRORLEVEL%
  )
)
where node >nul 2>nul
if %ERRORLEVEL%==0 (
  node "%~1"
  exit /b %ERRORLEVEL%
)
echo {}
exit /b 0
