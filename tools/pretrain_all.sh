#!/bin/sh
# pretrain_all.sh outdir gens : dash first, then every other track starting from the dash brain
d=$1; g=$2; names="Biscuit|Table|Professor Legs|Brenda|Noodle|Sir Wobbleton|Flo|Crabitha|Geoffrey|Pogo|Mr. Stick|Dotty"
echo "$names" | tr '|' '\n' | while read n; do echo "$n|dash|1|"; echo "$n|dash|2|"; done | tr '\n' '\0' | xargs -0 -P 8 -I{} sh -c 'IFS="|" read n t s x <<X
{}
X
nice node tools/pretrain.js "$n" $t '$g' $s '"$d"
echo "$names" | tr '|' '\n' | while read n; do for t in hills hurdles ice moon; do echo "$n|$t|1"; done; done | tr '\n' '\0' | xargs -0 -P 8 -I{} sh -c 'IFS="|" read n t s <<X
{}
X
nice node tools/pretrain.js "$n" $t '$g' $s '"$d"' '"$d"'/$(echo "$n" | tr -cd "A-Za-z0-9_")_dash_1.json'
echo done
