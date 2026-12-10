@echo off
setlocal
cd /d "%~dp0"
start "" /wait "%~dp0World Desktop.exe" --benchmark
exit /b %errorlevel%
