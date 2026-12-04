@echo off
setlocal
if not defined FGPT_PROVIDER if not defined FGPT_URL set "FGPT_PROVIDER=openclaw"
call "%~dp0Play-Local-World.cmd" -Title Local
