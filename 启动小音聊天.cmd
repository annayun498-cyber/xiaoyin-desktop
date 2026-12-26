@echo off
setlocal
node "%~dp0chat-server.mjs" --open
if errorlevel 1 pause
