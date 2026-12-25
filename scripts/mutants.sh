#!/bin/bash
# mutants.sh [FROM TO]: breaks the code generator or the allocator in one place at a time, and expects the tests to notice.
# Run test.sh first, whose MIR and right answers this uses.
set -uo pipefail
source "$(dirname "$0")/paths.sh"; low=${1:-0} high=${2:-999}
js() { node --input-type=module -e "import fs from 'node:fs'; import { load } from '$W/js/rattle.mjs'; import { run } from '$W/tests/js/run.mjs';
  const { failed } = await run(fs.readFileSync('$1'), load, fs.readFileSync('$2')); console.log(failed.length + ' calls, ' + failed[0]); process.exit(failed.length ? 1 : 0);"; }
one() {
  local n=$1 file=$2 from=$3 to=$4 M=$W/out/mutant$1 result="NOT NOTICED" tests="mem1:calls mem1:test mem2:calls mem2:test mem3:calls mem3:test check1:test"
  mkdir -p $M; cp -r $W/gen/. $M/gen/; [[ $file == */* ]] || file=wasmgen/$file
  [ $n -ge 40 ] && tests="heap1:calls heap1:test heap2:calls heap2:test js:calls mem1:test mem1:calls"
  [ $n -ge 70 ] && [ $n != 99 ] && tests="long1:calls long1:test choice1:calls choice1:test js:calls heap1:calls heap1:test heap2:calls heap2:test"
  python3 -I -c "import sys; f,a,b=sys.argv[1:]; s=open(f).read(); assert s.count(a)==1,(a,s.count(a)); open(f,\"w\").write(s.replace(a,b))" $M/gen/$file "$from" "$to" || { echo "$n: no such place"; return; }
  if [ $file = wasmheap/lib.rt ]; then
    GEN=$M/gen OUT=$M/wasmheap.bodies $W/scripts/heap.sh > $M/log 2>&1 || { echo "$n: did not build"; return; }
    cp $W/out/rwasm $M/rwasm; tests="heap1:test heap2:test"
  else GEN=$M/gen OUT=$M/rwasm $W/scripts/build-gen.sh rwasm > $M/log 2>&1 || { echo "$n: did not build"; return; }; fi
  for t in $tests; do
    local D=$W/out/${t%:*} k=${t#*:} names crate=test more=$W/out/rtlib.opt.rtm rtm; rtm=$D/$k.rtm
    mkdir -p $M/t; [ ${t%:*} = check1 ] && more=$W/out/core.rtm
    if [ $t = js:calls ]; then crate=calls rtm=$W/out/calls.opt.rtm names=$(node $W/tests/js/make.mjs $M/t/js)
    else names=$(node -p "[...new Set(JSON.parse(fs.readFileSync(\"$D/calls.json\")).map(c=>c.name))].join()"); cp $D/calls.json $D/interpreter.txt $D/native.txt $M/t/; fi
    [ $file = wasmheap/lib.rt ] && { rtm=$M/t/own.rtm; $rt $W/out/ropt $rtm test $names $D/test.bodies $M/wasmheap.bodies $(for l in $libs; do echo $S/$l.rtb; done) > /dev/null; }
    $rt $M/rwasm --trap $M/t/test.wasm $crate $names $rtm $more 2> /dev/null || { result="noticed, it fails"; break; }
    if [ $t = js:calls ]; then $rt $M/rwasm --trap $M/t/alone.wasm alone alone $W/out/alone.opt.rtm $more 2> /dev/null; js $M/t/test.wasm $M/t/alone.wasm > $M/t/log 2>&1; else timeout 20 node $W/tests/node.mjs $M/t > $M/t/log 2>&1; fi || {
      result="noticed in $t: $(grep -E "Error|calls," $M/t/log | tail -1 | cut -c1-110 | grep . || echo it never ends)"; break; }
  done
  echo "$n $file ($from -> $to): $result" | tr -s "\n " " "; echo
}
list() {
# 0 and 99 change nothing, so nothing may be noticed. Else a test itself is broken, and the others say nothing.
one 0 lib.rt "self.first + self.ids.len() as u32;" "self.first + self.ids.len() as u32;"
one 99 lib.rt "self.first + self.ids.len() as u32;" "self.first + self.ids.len() as u32;"
one 1 ops.rt "(0x75, 0x87, false)" "(0x76, 0x88, false)"
one 2 ops.rt "if ty.width == 8 { 0xC0 } else { 0xC1 }" "if ty.width == 16 { 0xC0 } else { 0xC1 }"
one 3 ops.rt "if from.signed { 0xAC } else { 0xAD }" "if from.signed { 0xAD } else { 0xAC }"
one 4 ops.rt "self.graph.i32(ty.width as i32 - 1);" "self.graph.i32(31);"
one 6 function.rt "self.targets.len() - 1 - level" "self.targets.len() - 1 - level * 0"
one 7 ops.rt "BinaryOp::Lt => (0x49, 0x54)" "BinaryOp::Lt => (0x48, 0x53)"
one 8 emit.rt "self.settle(Change::Memory);
                    self.op(*op);
                    self.code.unsigned(*align" "self.op(*op);
                    self.code.unsigned(*align"
one 9 emit.rt "self.settle(Change::Slots(&slots));" ""
one 10 graph.rt "self.wrote();
        self.stored_at = self.memory;" "self.stored_at = self.memory;"
one 11 graph.rt "let home = if can_trap(op) { self.here() } else { self.home_of(args) };" "let home = if can_trap(op) { self.here() } else { 0 };"
one 12 graph.rt "        if writes {
            self.wrote();
        }" ""
one 13 ops.rt "let is_alone = self.graph.op2(if is_double { 0x62 } else { 0x5C }, I32, b, b);" "let is_alone = self.graph.op2(if is_double { 0x61 } else { 0x5B }, I32, b, b);"
one 15 vector.rt "if !self.graph.is_fresh_load(*part)
                || node.op" "if node.op"
one 16 vector.rt "BinaryOp::Shr(Mode::Strict | Mode::Wrapping) if lanes.is_signed" "BinaryOp::Shr(Mode::Strict | Mode::Wrapping) if !lanes.is_signed"
one 17 function.rt "found = self.graph.select(variant, found, test);" "found = self.graph.select(found, variant, test);"
one 18 function.rt "self.graph.restore(&before);
        let (no, no_goes_on)" "let (no, no_goes_on)"
one 19 types.rt "(1, true) => 0x2C" "(1, true) => 0x2D"
one 20 statics.rt "at + index * step" "at + index"
one 21 emit.rt "if frame.makes_calls {
            emitter.op(0x24);" "if !frame.makes_calls {
            emitter.op(0x24);"
one 22 graph.rt "constant.wrapping_add(further);" "constant;"
one 23 function.rt "self.storage = before;" "self.storage = 0;"
one 24 vector.rt "self.graph.op3(0xFD0052, V128, a, b, mask)
            }" "self.graph.op3(0xFD0052, V128, b, a, mask)
            }"
one 27 vector.rt "Some(Scalar::Int(ty)) => self.normal(ty, node.args[1])," "Some(Scalar::Int(_)) => node.args[1],"
one 28 ops.rt "return Ok(self.graph.op2(codes[5], ty, cut, step));" "return Ok(self.graph.op2(codes[5], ty, step, step));"
one 29 vector.rt "parts.push(self.lane(lanes, vector, lane));" "parts.push(self.lane(lanes, vector, lanes.count - 1 - lane));"
one 30 graph.rt "for index in home + 1..here + 1 {" "for index in home..here + 1 {"
one 25 ops.rt "return Ok(self.graph.op2(sign, ty, rest, a));" "return Ok(rest);"
one 40 wasmheap/lib.rt "base + (quarter + 1) * step" "base + quarter * step"
one 41 wasmheap/lib.rt "return (first, true);" "return (first, false);"
one 42 wasmheap/lib.rt "store(head, load(first as *mut *mut u8));" ""
one 43 wasmheap/lib.rt "let skip = addr(rest).wrapping_neg() & (align - 1);" "let skip = 0usize;"
one 44 wasmheap/lib.rt "if size < new_size { size } else { new_size }" "size"
one 45 indirect.rt "let at = self.entries.len() as u32;" "let at = self.entries.len() as u32 - 1;"
one 46 indirect.rt "self.statics.poke(address + index * 4, part);" "self.statics.poke(address, part);"
one 47 indirect.rt "self.statics.poke(address - (index + 1) * 4, entry);" "self.statics.poke(address - (methods - index) * 4, entry);"
one 48 indirect.rt "position(|it| *it == own)" "position(|it| it.0 == own.0)"
one 49 indirect.rt "self.statics.poke(address + 4, layout.align() as u32);" "self.statics.poke(address + 4, 1);"
one 50 indirect.rt "return Ok(index as u32);" "return Ok(0);"
one 51 indirect.rt "Crossing::Word(false) => self.graph.op1(0xAD" "Crossing::Word(false) => self.graph.op1(0xAC"
one 52 indirect.rt "Crossing::Narrow(8, true) => self.graph.op1(0xC0" "Crossing::Narrow(8, true) => self.graph.op1(0xC1"
one 53 indirect.rt "Crossing::Test => vec![0x45, 0x45]," "Crossing::Test => Vec::new(),"
one 54 function.rt "self.graph.select(new, old, test)" "self.graph.select(old, new, test)"
one 55 function.rt "let start = self.graph.op2(0x86, ValType::I64, start, page);" ""
one 56 emit.rt "emitter.i32(-(frame.align as i32));" "emitter.i32(-16);"
one 57 emit.rt "self.indexed(0x20, self.caller_end);" "self.indexed(0x20, self.slots[frame.slot as usize]);"
one 58 statics.rt "let entry = self.entry(copy, false) as u64;" "let entry = self.entry(copy, false) as u64 + 1;"
one 59 function.rt "self.graph.op2(0x46, ValType::I32, a, b)
            }" "self.graph.op2(0x47, ValType::I32, a, b)
            }"
one 60 vector.rt "V128, address, piece * 16)" "V128, address, 0)"
one 61 vector.rt "let by = self.graph.i64((piece * lanes.count) as i64);" "let by = self.graph.i64(0);"
one 62 ops.rt "if ty.signed { 0x55 } else { 0x56 }" "0x55"
one 63 lib.rt "Entry::ForC(position) => outer[position]," "Entry::ForC(position) => queue.first + *position,"
one 64 function.rt "let size = self.table_word(table, 0);" "let size = self.table_word(table, 4);"
one 65 lib.rt "self.first + self.ids.len() as u32;" "self.ids.len() as u32;"
one 66 indirect.rt "self.copies.insert((id.to_bits(), own), copy);" "if self.copies.is_empty() { self.copies.insert((id.to_bits(), own), copy); }"
one 70 long.rt "let carry = self.graph.op2(0x54, I32, low, a[0]);" "let carry = self.graph.op2(0x56, I32, low, a[0]);"
one 71 long.rt "if signed { high - 1 } else { high }" "high"
one 72 long.rt "let half = self.graph.op2(0x88, I64, half, one);" ""
one 73 long.rt "self.graph.select(rest, high, is_far)" "high"
one 75 long.rt "if own.signed { self.sign_of(low) }" "if !own.signed { self.sign_of(low) }"
one 76 types.rt "old.offset != leaf.offset || old.part.size() != size || size > 8" "old.offset != leaf.offset || size > 8"
one 77 function.rt "is_same = false;" "is_same = untagged.is_none();"
one 78 function.rt "let mut found = self.int(own, untagged.unwrap_or(0) as u64);" "let mut found = self.int(own, 0);"
one 79 function.rt "self.graph.select(*value, other, test)" "self.graph.select(other, *value, test)"
one 80 function.rt "self.graph.select(other, *value, test)" "*value"
one 81 lib.rt "most.max(1) + it.takes_stack as u64" "1"
one 82 emit.rt "if frame.is_checked {" "if false {"
one 83 graph.rt "if self.stored_at == self.memory {" "if true {"
one 84 graph.rt "stored.base == address && (stored.offset + stored.size <= offset || offset + size <= stored.offset)" "stored.base == address"
one 85 graph.rt "stored.base == address && (stored" "(stored"
one 86 function.rt "while offset < size {
                let left = size - offset;
                let (store, step)" "while offset + 8 < size {
                let left = size - offset;
                let (store, step)"
one 87 function.rt "Address { base: parts[1], constant: 0 }, size as u32);" "Address { base: parts[1], constant: 0 }, size as u32 / 2);"
one 88 function.rt "if self.graph.known(same) == Some(0) {" "if self.graph.known(same).is_some() {"
one 89 graph.rt "(Some(0), Some(1)) => return self.op1(0x45, ty, test)," "(Some(0), Some(1)) => return test,"
one 90 graph.rt "(Some(1), _) => self.op2(0x72, ValType::I32, no, test)," "(Some(1), _) => self.op2(0x72, ValType::I32, no, not),"
one 91 function.rt "let size = self.part(own[1])?;" "let size = self.part(own[0])?;"
# 13 and 67 can not be noticed today. 13: the library never makes that operation. 67: each function of the library that writes also compares numbers, which sets the same mark.
one 67 scan.rt "self.makes_calls = self.makes_calls || matches!(intrinsic, Intrinsic::SystemCall(_));" ""
}
eval "$(declare -f one | sed "1s/one/real/")"
one() { [ $1 -ge $low ] && [ $1 -le $high ] || return; while [ $(jobs -r | wc -l) -ge 5 ]; do sleep 0.1; done; real "$@" & }
list 2>&1 | sort -n | sed '/^$/d'; wait
