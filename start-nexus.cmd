@echo off
cd /d "%~dp0frontend"
"C:\Users\ACER\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" node_modules\vite\bin\vite.js --host 127.0.0.1 --open
pause
