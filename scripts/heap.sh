#!/bin/bash
# heap.sh: writes out/wasmheap.bodies, the allocator that every program with a heap gets.
set -euo pipefail
source "$(dirname "$0")/paths.sh"; G=${GEN:-$W/gen}
$W/scripts/rt.sh $R/rattle bodies --threads 4 --crate-name wasmheap --output ${OUT:-$W/out/wasmheap.bodies} $(for l in core os access heap global alloc std; do echo --interface $S/$l.rti --codegen-interface $S/$l.rtc; done) \
  --library-crates core,os,access,heap,global,alloc,std,wasmheap $G/wasmheap/lib.rt
