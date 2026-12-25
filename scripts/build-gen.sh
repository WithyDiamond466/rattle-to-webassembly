#!/bin/bash
# build-gen.sh NAME [OPTION]...: compiles gen/NAME (rwasm, rinterp or ropt) with the release compiler, unproved.
# The compiler crates that it uses, and those below them, come from their BUILD.bazel files.
set -euo pipefail
source "$(dirname "$0")/paths.sh"; B=$W/src/base/rattle
G=${GEN:-$W/gen}; name=$1; shift
cd $B
crate_dep_prefix="^ *(deps = \\[)?\"//"
source <(sed -n "/^name() {/,/^# Fails if Cargo/p" bootstrap/steps.sh | sed "\$d")
case $name in
  rwasm) uses="compiler/base compiler/mir compiler/encoding compiler/limits compiler/backend/abi/layout"
    own=(rtm=$G/rtm/lib.rt,core,std,base,encoding,mir wasmgen=$G/wasmgen/lib.rt,core,std,base,mir,limits,layout rwasm=$G/rwasm/main.rt,core,std,base,mir,rtm,wasmgen) ;;
  rinterp) uses="compiler/interpreter compiler/encoding"
    own=(rtm=$G/rtm/lib.rt,core,std,base,encoding,mir rinterp=$G/rinterp/main.rt,core,std,base,limits,mir,rtm,interpreter) ;;
  rdump) uses="compiler/mir compiler/encoding"
    own=(rtm=$G/rtm/lib.rt,core,std,base,encoding,mir rdump=$G/rdump/main.rt,core,std,base,mir,rtm) ;;
  ropt) uses="compiler/backend/passes/optimize:mir_optimizer compiler/backend/codegen"
    own=(rtm=$G/rtm/lib.rt,core,std,base,encoding,mir ropt=$G/ropt/main.rt,core,std,base,limits,mir,encoding,mir_library,mir_optimizer,profile,pool,rtm,codegen,object) ;;
esac
lib=(); for l in core os access heap global alloc std; do lib+=($l=$S/$l.rti); done
declare -A seen; crates=()
for u in $uses; do for c in $(crates $u); do
  n=$(name $c); [[ $c == library/* || -n ${seen[$n]:-} ]] && continue; seen[$n]=1
  file=$B/$(root $c); [ $n = table_listings ] && file=$G/table_listings/lib.rt; [[ $n = mir_optimizer && -z ${ORIGINAL:-} ]] && file=$W/out/mir_optimizer/src/lib.rt
  crates+=("$n=$file$(for d in $(dependencies $c); do printf ,%s $(name $d); done)")
done; done
$W/scripts/rt.sh $R/rattle build --unproved --threads 8 --crate-name $name --output ${OUT:-$W/out/$name} \
  $library "$@" "${lib[@]}" "${crates[@]}" "${own[@]}"
