@echo off
setlocal
cd /d "%~dp0"

:: Nastavitev Windows Credential Manager (GCM) in UTF-8 konzole
git config --global credential.helper manager >nul 2>&1
chcp 65001 >nul
title ROS GDPR Obdelave - Git Pull

set "REPO_URL=https://github.com/ros-d-o-o/gdprobdelave.git"
set "DEFAULT_BRANCH=main"
set "NO_PAUSE=0"

if /i "%~1"=="--nopause" set "NO_PAUSE=1"
if /i "%~2"=="--nopause" set "NO_PAUSE=1"

:: Preberi trenutno aktivno vejo, ce .git ze obstaja
if exist ".git" (
    for /f "delims=" %%B in ('git branch --show-current 2^>nul') do (
        if not "%%B"=="" set "DEFAULT_BRANCH=%%B"
    )
)

echo ========================================================
echo   ROS GDPR Obdelave - Git Pull ^(Prenos sprememb z GitHub^)
echo   Mapa:        %~dp0
echo   Repozitorij: %REPO_URL%
echo ========================================================
echo.

if exist ".git" (
    echo Lokalno razpolozljive veje ^(branches^):
    git branch --list
    echo.
)

set "BRANCH=%DEFAULT_BRANCH%"
if not "%~1"=="" if /i not "%~1"=="--nopause" (
    set "BRANCH=%~1"
    goto :AFTER_BRANCH_PROMPT
)
if "%NO_PAUSE%"=="1" goto :AFTER_BRANCH_PROMPT
set "INPUT_BRANCH="
set /p INPUT_BRANCH="Vnesite vejo / branch za prenos (Enter za privzeto [%DEFAULT_BRANCH%]): "
if not "%INPUT_BRANCH%"=="" set "BRANCH=%INPUT_BRANCH%"
:AFTER_BRANCH_PROMPT

echo Izbrana veja: %BRANCH%
echo.

if not exist ".git" goto :INIT_CLONE

git config core.autocrlf false
git remote get-url origin >nul 2>&1
if errorlevel 1 (
    git remote add origin %REPO_URL%
) else (
    git remote set-url origin %REPO_URL%
)

git checkout %BRANCH% >nul 2>&1
if errorlevel 1 (
    git fetch origin %BRANCH%
    git checkout -B %BRANCH% origin/%BRANCH%
    goto :FINISH
)

echo Prenasanje zadnjih sprememb ^(git pull origin %BRANCH% --no-rebase^)...
echo --------------------------------------------------------
git pull origin %BRANCH% --no-rebase
echo --------------------------------------------------------
goto :FINISH

:INIT_CLONE
echo Lokalni Git repozitorij se ne obstaja - inicializacija in prvi prenos...
git init -b %BRANCH%
git config core.autocrlf false
git remote add origin %REPO_URL%
git fetch origin %BRANCH%
git checkout -B %BRANCH% origin/%BRANCH%

:FINISH
echo.
echo ========================================================
if %ERRORLEVEL% EQU 0 (
    echo   [USPEH] Repozitorij je uspesno posodobljen ^(%BRANCH%^)!
) else (
    echo   [OPOZORILO/NAPAKA] Prislo je do tezave pri prenosu.
)
echo ========================================================
echo.

if "%NO_PAUSE%"=="0" pause
endlocal
