#!/bin/bash
# check-examples.sh: makes the pages of examples/ with page.sh, and checks what the programs do.
set -euo pipefail
source "$(dirname "$0")/paths.sh"; D=$W/out/examples; mkdir -p $D
jobs=(); for f in $W/examples/*.rt; do $W/scripts/page.sh $f $D/$(basename $f .rt).html & jobs+=($!); done
cp $W/examples/words.rt $D/; $rt $R/rattle build --unproved --threads 4 --crate-name main --output $D/native $library $(for l in $libs; do echo $l=$S/$l.rti; done) main=$D/words.rt,core,std > $D/build.txt 2>&1 || { cat $D/build.txt; exit 1; }
$rt $D/native > $D/native.txt; for j in ${jobs[@]}; do wait $j; done
node $W/tests/examples.mjs $D $D/native.txt
