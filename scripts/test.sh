#!/bin/bash
# test.sh [--all]: the tests, about a minute: whole numbers, floats and memory, heap programs, 128-bit integers, enums, calls between JavaScript and Rattle, the examples, and the
# pose maths against a Rust version's numbers. With --all, about 10 minutes: also the proofs, a twelfth of the
# broken modules that `one-module.sh --all` tries, and the broken generators.
set -uo pipefail
source "$(dirname "$0")/paths.sh"; L=$W/out/test-logs; mkdir -p $L; bad=0
part() { local n=$1; shift; "$@" > $L/$n.txt 2>&1; local code=$?
  if [ $code = 0 ]; then echo "ok      $n: $(grep -E "calls,|checks,|same bits|: proved|Proved|noticed" $L/$n.txt | tail -1 | cut -c1-120 | sed "s/^ *//")"; else echo "FAILED  $n, see $L/$n.txt"; return 1; fi; }
a() { local e=0; part numbers $W/scripts/check.sh 1 || e=1; part memory-1 $W/scripts/check-memory.sh 1 || e=1; part memory-2 $W/scripts/check-memory.sh 2 || e=1; part memory-3 $W/scripts/check-memory.sh 3 || e=1; return $e; }
b() { local e=0; part heap-1 $W/scripts/check-heap.sh 1 || e=1; part heap-2 $W/scripts/check-heap.sh 2 || e=1; part heap-checked env CHECKS=1 $W/scripts/check-heap.sh 3 || e=1; part javascript $W/scripts/check-js.sh || e=1; part pose $W/scripts/pose.sh || e=1; return $e; }
c() { local e=0; part long env KIND=long $W/scripts/check-heap.sh 1 || e=1; part choice env KIND=choice $W/scripts/check-heap.sh 1 || e=1; part long-checked env KIND=long CHECKS=1 $W/scripts/check-heap.sh 1 || e=1; part examples $W/scripts/check-examples.sh || e=1; return $e; }
a & x=$!; b & y=$!; c & z=$!; wait $x || bad=1; wait $y || bad=1; wait $z || bad=1
if [ "${1:-}" = --all ] && [ $bad = 0 ]; then
  part proof-writer $W/scripts/writer-proved.sh || bad=1
  part proof-pose $W/scripts/pose-proved.sh || bad=1
  part proof-modules $W/scripts/one-module.sh || bad=1
  $W/scripts/mutants.sh > $L/mutants.txt 2>&1
  # 13 and 67 can not be noticed, see mutants.sh. 0 and 99 are not broken.
  slipped=$(grep -E "NOT NOTICED|no such place|did not build" $L/mutants.txt | grep -vE "^(0|13|67|99) "); slipped+=$(grep -E "^(0|99) .*: noticed" $L/mutants.txt); echo "broken generators: $(grep -c ": noticed" $L/mutants.txt) of 76 noticed, 2 known not to be"
  [ -z "$slipped" ] || { echo "$slipped"; bad=1; }
fi
[ $bad = 0 ] && echo "all as it should be" || echo "SOMETHING FAILED"; exit $bad
