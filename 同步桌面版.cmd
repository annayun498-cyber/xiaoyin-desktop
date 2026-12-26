@echo off
setlocal
powershell.exe -NoLogo -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0sync-desktop.ps1" %*
set "result=%errorlevel%"
if "%~1"=="" pause
exit /b %result%
