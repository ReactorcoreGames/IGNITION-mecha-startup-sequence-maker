@echo off
rem ============================================================
rem  IGNITION - HTML export preview
rem  Browsers block ES module imports (<script type="module">)
rem  under file:// - that's why double-clicking export.html
rem  directly shows a black screen. This serves your exported
rem  {name}-html\ folder over a real localhost URL using a
rem  bundled static file server (Mongoose server.exe, GPLv2,
rem  ~110KB) so the browser loads it correctly.
rem
rem  Pick your {name}-html\ folder in the dialog that pops up
rem  and your browser opens to the preview automatically. The
rem  preview server runs minimized in the taskbar (it stays out
rem  of your way on purpose) - close it from there when you're
rem  done to stop it. Fully standalone: works even with IGNITION
rem  closed.
rem ============================================================

cd /d "%~dp0"
powershell -NoProfile -WindowStyle Minimized -ExecutionPolicy Bypass -File "tools\html-preview\pick-and-serve.ps1"
