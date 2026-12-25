#!/bin/sh
# pretrain_all.sh outdir : dash first, then every other track starting from the dash brain.
# Rookies, regulars and champions get different amounts of schooling, so there is always someone to beat.
export d=$1; roster="Pogo|8 Dotty|8 Mr._Stick|10 Sir_Wobbleton|12 Noodle|25 Brenda|25 Biscuit|30 Flo|30 Crabitha|70 Table|70 Geoffrey|70 Professor_Legs|70"
run() { xargs -P 5 -n 1 sh -c 'IFS="|"; set -- $1; n=$(echo "$2" | tr _ " "); nice node tools/pretrain.js "$n" $1 $3 1 "$d" $([ $1 = dash ] || echo "$d/$(echo "$n" | tr -cd "A-Za-z0-9")_dash_1.json")' _; }
for r in $roster; do echo "dash|$r"; done | run
for t in hills hurdles ice moon; do for r in $roster; do echo "$t|$r"; done; done | run
echo done
