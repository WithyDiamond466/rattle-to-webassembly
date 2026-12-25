#!/bin/bash
# one-module.sh [--all]: the claim of docs/ONE-MODULE.md, after build.sh. It makes the two modules with pose-proved.sh if they are
# not there, compares them with the bytes in the proofs, has the unchanged compiler prove everything from nothing, and asks the checker about broken modules. Two minutes.
# --all takes every broken module and not each twelfth, and breaks the sources and the proofs too: about half an hour, and 21 GB of memory
# (PARTS=2 takes less and longer).
set -euo pipefail
source "$(dirname "$0")/paths.sh"; B=$W/out/broken; mkdir -p $B; every=12; [ "${1:-}" = --all ] && every=1
[ -f $W/out/variants/rattle-proved-plain.wasm ] && [ -f $W/out/variants/rattle-proved-simd.wasm ] || $W/scripts/pose-proved.sh
for k in plain:PlainModule simd:VectorModule; do
  $W/scripts/module-antt.py $W/out/variants/rattle-proved-${k%:*}.wasm | tail -1 | cmp - <(tail -1 $W/proofs/pose/specs/${k#*:}.antt)
  echo "the proof is about the bytes of out/variants/rattle-proved-${k%:*}.wasm"
done
$W/scripts/prove.sh $W/proofs/pose --no-cache > $B/prove.txt 2>&1 || true; grep -E "Proved|error|axiom" $B/prove.txt; grep -q 'Proved `pose`' $B/prove.txt
$W/scripts/dev-project.py; $W/scripts/dev.sh specs/ModulesSame.antt | tail -1
for k in plain:pose simd:vector_pose; do
  node $W/tests/broken.mjs $W/out/variants/rattle-proved-${k%:*}.wasm $B/${k%:*}.json
  $W/scripts/refuses.py ${k#*:} $B/${k%:*}.json $every
done
node $W/tests/meaning.mjs $B/meaning.json
$W/scripts/meaning.py $B/meaning.json $every
if [ $every = 1 ]; then
  node $W/tests/random.mjs $W/out/variants/rattle-proved-plain.wasm $B/random-plain.json 1 & r=$!; node $W/tests/random.mjs $W/out/variants/rattle-proved-simd.wasm $B/random-simd.json 2; wait $r
  $W/scripts/refuses.py pose $B/random-plain.json; $W/scripts/refuses.py vector_pose $B/random-simd.json
  $W/scripts/wrong-proofs.py
fi
echo "both modules: proved"
