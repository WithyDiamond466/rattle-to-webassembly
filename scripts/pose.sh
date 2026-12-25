#!/bin/bash
# pose.sh: the pose maths, plain and SIMD, from source to out/variants/rattle-{plain,simd}.wasm, compared with the bits of a Rust version (tests/pose/data/rust.bin).
# The checked ones check each slice's bounds, as Rust does.
set -euo pipefail
source "$(dirname "$0")/paths.sh"
one() { local k=$1 src=$2 c; c=${k/-/_}; cat $src $W/tests/pose/entry.rt > $W/out/pose_$c.rt
  $W/scripts/bodies.sh pose_$c $W/out/pose_$c.rt pose_frame > /dev/null
  for v in "" --select; do local o=$W/out/variants/rattle-$k${v/--/-}.wasm; rm -f "$o"
    $W/scripts/rt.sh $W/out/rwasm --trap $v $o pose_$c pose_frame $W/out/pose_$c.opt.rtm $W/out/rtlib.opt.rtm; node $W/tests/pose/run.mjs $o; done; }
jobs=(); for k in plain:pose/pose simd:pose_simd/pose_simd plain-checked:pose/pose_checked simd-checked:pose_simd/pose_simd_checked; do one ${k%:*} $W/tests/${k#*:}.rt & jobs+=($!); done
for j in ${jobs[@]}; do wait $j; done
