#!/bin/bash
# bodies.sh CRATE SOURCE.rt NAME[,NAME].. [OPTION]..: checks a crate, optimizes it, and writes out/CRATE.opt.rtm (and out/CRATE.bodies).
set -euo pipefail
source "$(dirname "$0")/paths.sh"; c=$1 src=$2 names=$3; shift 3
$W/scripts/rt.sh $R/rattle bodies --threads 4 --crate-name $c --output $W/out/$c.bodies --lossy-casts $c $(for l in $libs; do echo --interface $S/$l.rti --codegen-interface $S/$l.rtc; done) \
  $library "$@" $src
$W/scripts/rt.sh $W/out/ropt $W/out/$c.opt.rtm $c $names $W/out/$c.bodies $W/out/wasmheap.bodies $(for l in $libs; do echo $S/$l.rtb; done)
