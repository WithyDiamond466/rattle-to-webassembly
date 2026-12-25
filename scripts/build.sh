#!/bin/bash
# build.sh: builds everything in out/ from nothing: the generator, the optimizer, the MIR interpreter, and the code that every module gets.
# Needs what scripts/setup.sh gets.
set -euo pipefail
source "$(dirname "$0")/paths.sh"; mkdir -p $W/out/variants $W/out/prove
for f in $R/rattle $W/dl/qemu/x/usr/bin/qemu-x86_64-static $W/src/base/rattle/compiler; do [ -e $f ] || { echo "missing: $f. scripts/setup.sh gets it"; exit 1; }; done
command -v node > /dev/null || { echo "missing: node, version 18 or later"; exit 1; }
# Our optimizer is the compiler's own, with one number changed: it writes out loops of up to 16 turns, not 8.
rm -rf $W/out/mir_optimizer; mkdir $W/out/mir_optimizer; cp -r $W/src/base/rattle/compiler/backend/passes/optimize/src $W/out/mir_optimizer/
turns=$W/out/mir_optimizer/src/passes/propagate/turns.rt; [ $(grep -c "^const FEW_TURNS: u64 = 8;" $turns) = 1 ]; sed -i "s/^const FEW_TURNS: u64 = 8;/const FEW_TURNS: u64 = 16;/" $turns
for tool in rwasm rinterp rdump ropt; do echo "building $tool"; $W/scripts/build-gen.sh $tool 2>&1 | { grep -v "^note" || true; }; done
echo "the allocator, the helpers and core"; $W/scripts/heap.sh & a=$!
$W/scripts/rt.sh $R/rattle mir --threads 6 --crate-name core --output $W/out/core.rtm $library $W/src/base/rattle/library/core/src/lib.rt & b=$!
wait $a; wait $b
$W/scripts/bodies.sh rtlib $W/gen/rtlib/rtlib.rt rem32,rem64,overflows,overflows_signed,compare,swap_bytes,reverse_bits,mul_high,long_divide,long_divide_signed,long_to_f32,long_to_f64,long_from_f64 > /dev/null
echo "built. Now scripts/test.sh"
