#!/bin/bash
# check.sh SEED [PROGRAMS]: makes a crate of tests, compiles it to WebAssembly, and compares node, interpreter and native.
set -euo pipefail
source "$(dirname "$0")/paths.sh"; D=$W/out/check$1
node $W/tests/make.mjs $D $1 ${2:-40}
$rt $R/rattle mir --crate-name test --output $D/test.rtm --lossy-casts test --interface $S/core.rti --codegen-interface $S/core.rtc \
  $library $D/lib.rt
$rt $W/out/rwasm --trap $D/test.wasm test $(node -p "[...new Set(JSON.parse(fs.readFileSync(\"$D/calls.json\")).map(c=>c.name))].join()") $D/test.rtm $W/out/core.rtm 2> $D/traps.txt || { cat $D/traps.txt; exit 1; }
cut -c1-170 $D/traps.txt | sort | uniq -c | sort -rn | head -12
split -n r/10 -d $D/calls.txt $D/part
jobs=(); for i in 0 1 2 3 4 5 6 7 8 9; do $rt $W/out/rinterp test $D/part0$i $D/test.rtm $W/out/core.rtm > $D/answers0$i & jobs+=($!); done
( $rt $R/rattle build --unproved --unchecked --threads 4 --crate-name main --output $D/native $library \
  core=$S/core.rti os=$S/os.rti access=$S/access.rti heap=$S/heap.rti global=$S/global.rti alloc=$S/alloc.rti std=$S/std.rti main=$D/main.rt,core,std
  $rt $D/native > $D/native.txt ) & b=$!
for j in ${jobs[@]} $b; do wait $j; done; paste -d "\n" $D/answers0? | sed "/^$/d" > $D/interpreter.txt
node $W/tests/node.mjs $D
