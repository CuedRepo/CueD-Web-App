#!/usr/bin/env bash
# One-time setup for the cueD browser tests (Mac/Linux). Needs Python 3.10+ and Node.js 20+.
set -e
cd "$(dirname "$0")"
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
rfbrowser init
echo
echo "Setup done. Run the tests with:  ./run.sh"
