@echo off
cd /d "%~dp0"
node browser-preview.mjs
if errorlevel 1 pause
