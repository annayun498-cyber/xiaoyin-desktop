@echo off
setlocal
node "%~dp0dev-preview.mjs" %*
if errorlevel 1 (
  pause
  exit /b 1
)
