#!/bin/sh
# shot.sh page.html out.png [w,h]
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --user-data-dir=/private/tmp/claude-501/s/684999821512/scratchpad/chrome-$$ --window-size=${3:-1600,1000} --hide-scrollbars --allow-file-access-from-files --virtual-time-budget=4000 --screenshot="$2" "file://$1" >/dev/null 2>&1
