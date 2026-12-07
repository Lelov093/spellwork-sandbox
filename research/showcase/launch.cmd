@echo off
setlocal
"%~dp0runtime\node.exe" "%~dp0game\showcase\portable-launch.mjs" %*
if errorlevel 1 pause
