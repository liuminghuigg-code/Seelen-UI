@echo off
REM ---------------------------------------------------------------------------
REM One-click build of Seelen UI into a Windows installer (NSIS .exe).
REM
REM This is a thin wrapper around scripts/build-release.sh, for the people that
REM prefer double clicking a file over opening a terminal. It needs Git Bash
REM (https://git-scm.com/downloads) to be installed.
REM
REM Any argument is forwarded to the shell script, for example:
REM   build-release.cmd --msix
REM   build-release.cmd --password my-secret
REM ---------------------------------------------------------------------------
setlocal enabledelayedexpansion

set "SCRIPT_DIR=%~dp0"
set "REPO_ROOT=%SCRIPT_DIR%.."

REM Look for Git Bash. The Git install folders are checked first on purpose: the
REM `bash` on the PATH can be the WSL launcher, which hangs when WSL is not
REM installed.
set "BASH="

if exist "%ProgramFiles%\Git\bin\bash.exe" set "BASH=%ProgramFiles%\Git\bin\bash.exe"
if not defined BASH if exist "%ProgramFiles(x86)%\Git\bin\bash.exe" set "BASH=%ProgramFiles(x86)%\Git\bin\bash.exe"
if not defined BASH if exist "%ProgramW6432%\Git\bin\bash.exe" set "BASH=%ProgramW6432%\Git\bin\bash.exe"
if not defined BASH if exist "%LOCALAPPDATA%\Programs\Git\bin\bash.exe" set "BASH=%LOCALAPPDATA%\Programs\Git\bin\bash.exe"

REM Git can also be installed outside of the default folders, so its own location
REM is used as the last resort. `git.exe` lives in the `cmd` folder, and the
REM bash shell is two folders up, in `bin`.
if not defined BASH for /f "delims=" %%g in ('where git 2^>nul') do (
  if not defined BASH (
    if exist "%%g\..\..\bin\bash.exe" set "BASH=%%g\..\..\bin\bash.exe"
  )
)

if not defined BASH (
  echo.
  echo ERROR: Git Bash was not found.
  echo Install it from https://git-scm.com/downloads and run this file again,
  echo or open a terminal and run: bash scripts/build-release.sh
  echo.
  if not defined SLU_NO_PAUSE pause
  exit /b 1
)

pushd "%REPO_ROOT%"
"%BASH%" "%REPO_ROOT%\scripts\build-release.sh" %*
set "EXIT_CODE=%ERRORLEVEL%"
popd

echo.
if "%EXIT_CODE%"=="0" (
  echo Build finished successfully.
) else (
  echo Build failed with exit code %EXIT_CODE%.
)

REM Only wait for a key press when the script was started by double clicking it.
if not defined SLU_NO_PAUSE pause
exit /b %EXIT_CODE%
