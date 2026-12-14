@echo off
setlocal
title ZBZAI - make an offline pack (installer + own brain)
cd /d "%~dp0"
echo.
echo  Run this on any PC with internet. It makes the folder ZBZAI-Offline:
echo  the ZBZAI installer, ZBZAI's own trained brain and the engine that runs it
echo  (about 3 GB). Copy that folder to the offline PC and run ZBZAI-Setup.exe
echo  from inside it: the brain is installed too and works with no internet.
echo.
set "R=https://github.com/zyeemzia/zbzai/releases/download/brains"
set "O=%~dp0ZBZAI-Offline"
mkdir "%O%\LOCAL-AI-PACK\gguf" 2>nul
echo  1/4  The ZBZAI installer ...
curl.exe -L --fail -o "%O%\ZBZAI-Setup.exe" https://zbzai.zyeemzia.com/download/ZBZAI-Setup.exe || goto fail
echo  2/4  The engine ...
curl.exe -L --fail -o "%O%\engine.zip" "%R%/zbzai-engine.zip" || goto fail
powershell -NoProfile -Command "Expand-Archive -Force '%O%\engine.zip' '%O%\LOCAL-AI-PACK\engine'" || goto fail
del "%O%\engine.zip"
if exist "%O%\LOCAL-AI-PACK\gguf\zbzai-brain_4b.gguf" (echo  3/4  The brain is already here. & goto check)
echo  3/4  The brain, part 1 of 2 (1.9 GB) ...
curl.exe -L --fail -o "%O%\brain.part1" "%R%/zbzai-brain-4b.gguf.part1" || goto fail
echo       The brain, part 2 of 2 (0.8 GB) ...
curl.exe -L --fail -o "%O%\brain.part2" "%R%/zbzai-brain-4b.gguf.part2" || goto fail
copy /b "%O%\brain.part1"+"%O%\brain.part2" "%O%\LOCAL-AI-PACK\gguf\zbzai-brain_4b.gguf" >nul || goto fail
del "%O%\brain.part1" "%O%\brain.part2"
:check
echo  4/4  Checking the brain is complete ...
powershell -NoProfile -Command "$m=(Invoke-RestMethod '%R%/zbzai-brains.json').models.'zbzai-brain:4b'.sha256; $h=(Get-FileHash '%O%\LOCAL-AI-PACK\gguf\zbzai-brain_4b.gguf' -Algorithm SHA256).Hash.ToLower(); if($h -ne $m){exit 1}" || (del "%O%\LOCAL-AI-PACK\gguf\zbzai-brain_4b.gguf" & echo  The brain did not download completely. Run this file again. & goto end)
echo.
echo  Done: %O%
echo  Copy the ZBZAI-Offline folder to the offline PC and run ZBZAI-Setup.exe in it.
goto end
:fail
echo.
echo  A download failed. Check the internet connection and run this file again.
:end
echo.
pause
