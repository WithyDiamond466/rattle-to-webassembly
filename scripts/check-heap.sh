#!/bin/bash
# [KIND=long] check-heap.sh SEED [PROGRAMS]: with CHECKS=1, all programs have their checks, which none should fail. Else as check-memory.sh, for random programs with a heap, `dyn`, function pointers and closures.
# The interpreter runs the program with our allocator, and the native program has the release's own.
set -euo pipefail
[ -n "${CHECKS:-}" ] && UNCHECKED=
source "$(dirname "$0")/paths.sh"; kind=${KIND:-heap}; D=$W/out/$kind$1${CHECKS:+c}
node $W/tests/make-$kind.mjs $D $1 ${2:-24}
names=$(node -p "[...new Set(JSON.parse(fs.readFileSync(\"$D/calls.json\")).map(c=>c.name))].join()")
( $rt $R/rattle build --unproved ${UNCHECKED---unchecked} --threads 4 --crate-name main --output $D/native $library $(for l in $libs; do echo $l=$S/$l.rti; done) main=$D/main.rt,core,std > $D/build.txt 2>&1 || { head -60 $D/build.txt; exit 1; }
  $rt $D/native > $D/native.txt ) & c=$!
$rt $R/rattle bodies --threads 4 --crate-name test --output $D/test.bodies --lossy-casts test ${CHECKS:+--checks test} $(for l in $libs; do echo --interface $S/$l.rti --codegen-interface $S/$l.rtc; done) $library $D/lib.rt > $D/bodies.txt 2>&1 || { wait $c; exit 1; }
one() { $rt $W/out/ropt $3 $D/$1.rtm test $names $D/test.bodies $W/out/wasmheap.bodies $(for l in $libs; do echo $S/$l.rtb; done) > /dev/null
  $rt $W/out/rwasm --trap $D/$1.wasm test $names $D/$1.rtm $W/out/rtlib.opt.rtm 2> $D/$1.traps || { cat $D/$1.traps; return 1; }; }
one calls x --small & a=$!; one test x "--plain $D/plain.rtm" & b=$!; wait $a; wait $b
split -n r/10 -d $D/calls.txt $D/part
jobs=(); for i in 0 1 2 3 4 5 6 7 8 9; do timeout 100 $rt $W/out/rinterp --statics test $D/part0$i $D/plain.rtm > $D/answers0$i & jobs+=($!); done
wait $c; for j in ${jobs[@]}; do wait $j; done; paste -d "\n" $D/answers0? | sed "/^$/d" > $D/interpreter.txt
cat $D/calls.traps $D/test.traps | sed "s/^[^:]*: this stops the program: .m[0-9_a-zA-Z:]*.: //" | cut -c1-150 | sort | uniq -c | sort -rn | head -${TRAPS:-12}
node $W/tests/node.mjs $D test; node $W/tests/node.mjs $D calls
