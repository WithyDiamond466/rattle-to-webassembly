#!/bin/bash
# check-memory.sh SEED [PROGRAMS]: random programs with floats, memory and vectors, compiled twice (with nearly all calls, and at O3),
# and compared with the interpreter (on MIR that nothing optimized) and with the release compiler's native code.
set -euo pipefail
source "$(dirname "$0")/paths.sh"; D=$W/out/mem$1
node $W/tests/make-memory.mjs $D $1 ${2:-40}
names=$(node -p "[...new Set(JSON.parse(fs.readFileSync(\"$D/calls.json\")).map(c=>c.name))].join()")
faces=$(for l in $libs; do echo --interface $S/$l.rti --codegen-interface $S/$l.rtc; done)
$rt $R/rattle bodies --threads 4 --crate-name test --output $D/test.bodies --lossy-casts test $faces $library $D/lib.rt &
a=$!; $rt $R/rattle mir --crate-name test --output $D/test.rtm --lossy-casts test $faces $library $D/lib.rt & b=$!; wait $a; wait $b
one() { $rt $W/out/ropt $3 $D/$1.rtm test $names $D/test.bodies $(for l in $libs; do echo $S/$l.rtb; done) > /dev/null
  $rt $W/out/rwasm --trap $D/$1.wasm test $names $D/$1.rtm $W/out/rtlib.opt.rtm 2> $D/$1.traps || { cat $D/$1.traps; return 1; }; }
one calls x --small & a=$!; one test x "" & b=$!
split -n r/10 -d $D/calls.txt $D/part
jobs=(); for i in 0 1 2 3 4 5 6 7 8 9; do timeout 100 $rt $W/out/rinterp test $D/part0$i $D/test.rtm $W/out/core.rtm > $D/answers0$i & jobs+=($!); done
( $rt $R/rattle build --unproved --unchecked --threads 4 --crate-name main --output $D/native $library $(for l in $libs; do echo $l=$S/$l.rti; done) main=$D/main.rt,core,std > $D/build.txt 2>&1 || { cat $D/build.txt; exit 1; }
  $rt $D/native > $D/native.txt ) & c=$!
wait $a; wait $b; wait $c; for j in ${jobs[@]}; do wait $j; done; paste -d "\n" $D/answers0? | sed "/^$/d" > $D/interpreter.txt
cat $D/calls.traps $D/test.traps | sed "s/^[^:]*: this stops the program: .m[0-9_a-zA-Z:]*.: //" | cut -c1-150 | sort | uniq -c | sort -rn | head -${TRAPS:-12}
node $W/tests/node.mjs $D test; node $W/tests/node.mjs $D calls
