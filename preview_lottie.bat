@echo off
rem ============================================================
rem  IGNITION - Lottie export preview
rem  Opens tools\lottie-preview\index.html directly in your default
rem  browser (plain file:// - no server needed). Click "Pick export
rem  folder..." and select your exported {name}-lottie\ folder
rem  directly - no manual copying required. Real fonts and emblem
rem  image load straight from that folder's fonts\/images\.
rem
rem  You can also just double-click tools\lottie-preview\index.html
rem  yourself - this .bat is only here for convenience.
rem ============================================================

cd /d "%~dp0"
start "" "tools\lottie-preview\index.html"
