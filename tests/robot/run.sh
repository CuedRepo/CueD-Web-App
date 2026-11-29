#!/usr/bin/env bash
# Runs the cueD browser tests in a visible browser against the live site.
#   ./run.sh            everything that's safe to run (guest + saved sessions)
#   ./run.sh signin     sign in by hand once and save the sessions
#   ./run.sh signout    sign-out tests (ends the saved session; sign in again after)
#   ./run.sh fast       same as the default, hidden browser, no pauses
# Anything after the mode is passed to Robot, e.g. ./run.sh all --variable STUDIO_USER:"Vins Dance Co" --variable STUDIO_PASS:secret
cd "$(dirname "$0")"
[ -f .venv/bin/activate ] && source .venv/bin/activate
mode="$1"
case "$mode" in
  signin)  shift; python -m robot --outputdir results --include manual "$@" suites/00_sign_in.robot ;;
  signout) shift; python -m robot --outputdir results --include signout "$@" suites ;;
  fast)    shift; python -m robot --outputdir results --exclude manual --exclude signout --variable HEADLESS:True --variable SLOWMO:0ms "$@" suites ;;
  all)     shift; python -m robot --outputdir results --exclude manual --exclude signout "$@" suites ;;
  *)       python -m robot --outputdir results --exclude manual --exclude signout "$@" suites ;;
esac
status=$?
[ -f results/report.html ] && (open results/report.html 2>/dev/null || xdg-open results/report.html 2>/dev/null) &
exit $status
