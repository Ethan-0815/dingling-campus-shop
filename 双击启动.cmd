@echo off
setlocal
pushd "%~dp0" || exit /b 1
title Dingling Campus Shop
where.exe node.exe >nul 2>&1
if errorlevel 1 (
  echo Offline play requires Node.js. Opening the online game...
  start "" "https://ethan-0815.github.io/dingling-campus-shop/"
  exit /b 0
)
node.exe scripts/start.mjs
if errorlevel 1 pause
popd
