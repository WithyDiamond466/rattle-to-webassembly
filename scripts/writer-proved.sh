#!/bin/bash
# writer-proved.sh [--no-cache]: proves gen/wasmgen/writer.rt, the generator's own file, with the contracts in it, the
# definitions of proofs/writer/specs and the answers of proofs/writer/proofs. Then breaks it in seven places, one at a time,
# each of which the prover has to refuse. A bit over a minute.
set -uo pipefail
source "$(dirname "$0")/paths.sh"; O=$W/out/writer-proof; mkdir -p $O; fail=0
one() {  # one NAME WANTED [FROM TO]
  local n=$1 wanted=$2 P=$O/writer-$1; mkdir -p $P/src
  cp -r $W/proofs/writer/. $P/; cp $W/gen/wasmgen/writer.rt $P/src/writer.rt
  if [ $# -gt 3 ]; then python3 -I -c "import sys; f,a,b=sys.argv[1:]; s=open(f).read(); assert s.count(a)==1,(a,s.count(a)); open(f,'w').write(s.replace(a,b))" $P/src/writer.rt "$3" "$4" || { echo "$n: no such place"; return 1; }; fi
  $W/scripts/prove.sh $P ${CACHE:-} > $O/$n.txt 2>&1; local code=$?
  if [ $wanted = proved ]; then [ $code = 0 ] && grep -q '^ *Proved `writer`' $O/$n.txt && { echo "the generator's writer.rt: proved"; return 0; }
  # A refusal counts if a proof no longer fits, and not if only a name is gone.
  else [ $code != 0 ] && grep -q "theorem of .writer. failed" $O/$n.txt && grep -qE "types differ|types first differ|but this has type|the goal does not follow|goals that" $O/$n.txt \
    && ! grep -qE "has no (field )?." $O/$n.txt && { echo "broken: $3 -> $4: refused" | tr -s "\n " " "; echo; return 0; }; fi
  echo "$n: NOT AS IT SHOULD BE, see $O/$n.txt"; return 1
}
CACHE=${1:-}; jobs=()
go() { while [ $(jobs -r | wc -l) -ge 4 ]; do sleep 0.2; done; one "$@" & jobs+=($!); }
go whole proved; CACHE=
go b1 refused "number >>= 7;" "number >>= 8;"
go b2 refused "(number & 0x7F) as u8 | 0x80" "(number & 0x7F) as u8"
go b3 refused "while number >= 0x80" "while number > 0x80"
go b4 refused "let next = number >> 7;" "let next = number >> 6;"
go b5 refused "self.byte(low | 0x80);" "self.byte(low);"
go b6 refused "self.unsigned(bytes.len() as u64);" "self.unsigned(bytes.len() as u64 + 1);"
go b7 refused "        self.byte(id);
        self.sized(bytes);" "        self.sized(bytes);
        self.byte(id);"
for j in ${jobs[@]}; do wait $j || fail=1; done
exit $fail
