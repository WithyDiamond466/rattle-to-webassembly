#!/bin/bash
# pose-proved.sh [--again]: proves proofs/pose with the unchanged compiler, has the verdict write the MIR that it verified, and makes
# out/variants/rattle-proved-{plain,simd}.wasm from that MIR. Then compares their numbers with tests/pose/data/rust.bin, a Rust version's.
# --again starts the proof from nothing and keeps nothing (1 minute more).
set -euo pipefail
source "$(dirname "$0")/paths.sh"; D=$W/out/prove/pose
rm -f $W/out/pose.verified
$W/scripts/prove.sh $W/proofs/pose ${1:+--no-cache} 2>&1 | grep -v "^note"; [ ${PIPESTATUS[0]} = 0 ]
/usr/bin/python3 -I $W/scripts/sandbox.py --ro $W/dl --ro $W/scripts --rw $W/out --cwd $D -- /usr/bin/python3 -B $W/scripts/verdict-mir.py $W/dl/qemu/x/usr/bin/qemu-x86_64-static $W/out/pose.verified
P=$D/target/prove/crates/pose/pose
one() { local k=$1 c=entry_$1
  sed "s/KIND/$k/" $W/tests/pose/entry_proved.rt > $W/out/$c.rt
  $rt $R/rattle bodies --threads 4 --crate-name $c --output $W/out/$c.bodies $(for l in $libs; do echo --interface $S/$l.rti --codegen-interface $S/$l.rtc; done) \
    --interface $P.rti --codegen-interface $P.rtc $library $W/out/$c.rt
  $rt $W/out/ropt --verified $W/out/pose.verified $W/out/$c.opt.rtm $c pose_frame $W/out/$c.bodies
  $rt $W/out/rwasm $W/out/variants/rattle-proved-$k.wasm $c pose_frame $W/out/$c.opt.rtm $W/out/rtlib.opt.rtm
  node $W/tests/pose/run.mjs $W/out/variants/rattle-proved-$k.wasm; ls -l $W/out/variants/rattle-proved-$k.wasm; }
one plain > $W/out/proved-plain.log 2>&1 & a=$!; one simd > $W/out/proved-simd.log 2>&1 & b=$!; wait $a || bad=1; wait $b || bad=1
cat $W/out/proved-plain.log $W/out/proved-simd.log; [ -z "${bad:-}" ]
node $W/tests/pose/wrong.mjs $W/out/variants/rattle-proved-plain.wasm $W/out/variants/rattle-proved-simd.wasm
