@echo off
rem Dirty 20: doble clic para abrir la mesa.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\iniciar.ps1" %*
if errorlevel 1 pause
