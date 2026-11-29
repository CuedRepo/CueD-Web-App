@echo off
rem One-time setup for the cueD browser tests (Windows). Needs Python 3.10+ and Node.js 20+.
cd /d "%~dp0"
python -m venv .venv || goto :fail
call .venv\Scripts\activate.bat
python -m pip install --upgrade pip
pip install -r requirements.txt || goto :fail
rfbrowser init || goto :fail
echo.
echo Setup done. Run the tests with:  run.bat
goto :eof
:fail
echo.
echo Setup stopped with an error. Check that Python and Node.js are installed (see README.md).
exit /b 1
