@echo off
rem Runs the cueD browser tests in a visible browser against the live site.
rem   run.bat            everything that's safe to run (guest + saved sessions)
rem   run.bat signin     sign in by hand once and save the sessions
rem   run.bat signout    sign-out tests (ends the saved session; sign in again after)
rem   run.bat fast       same as the default, hidden browser, no pauses
rem Anything after the mode is passed to Robot, e.g.  run.bat all --variable STUDIO_USER:"Vins Dance Co" --variable STUDIO_PASS:secret
setlocal
cd /d "%~dp0"
if exist .venv\Scripts\activate.bat call .venv\Scripts\activate.bat
set MODE=%~1
set EXTRA=%2 %3 %4 %5 %6 %7 %8 %9
if /i "%MODE%"=="signin"  ( python -m robot --outputdir results --include manual %EXTRA% suites\00_sign_in.robot & goto :open )
if /i "%MODE%"=="signout" ( python -m robot --outputdir results --include signout %EXTRA% suites & goto :open )
if /i "%MODE%"=="fast"    ( python -m robot --outputdir results --exclude manual --exclude signout --variable HEADLESS:True --variable SLOWMO:0ms %EXTRA% suites & goto :open )
if /i "%MODE%"=="all"     ( python -m robot --outputdir results --exclude manual --exclude signout %EXTRA% suites & goto :open )
python -m robot --outputdir results --exclude manual --exclude signout %* suites
:open
if exist results\report.html start "" results\report.html
