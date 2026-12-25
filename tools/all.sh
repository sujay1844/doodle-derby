#!/bin/sh
# all.sh track gens pop names... : train in parallel, one process each
t=$1; g=$2; p=$3; shift 3; for k in "$@"; do node tools/train.js $k $t $g $p | tail -1 & done; wait
