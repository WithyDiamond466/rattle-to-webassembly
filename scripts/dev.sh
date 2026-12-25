#!/bin/bash
# dev.sh FILE [ANTT ARGS]: checks one of the pose package's proof files by itself, without the compiler around it.
# The files have the names that they have for the compiler: specs/Wasm.antt is Rattle.pose.specs.Wasm, and so on.
set -euo pipefail
source "$(dirname "$0")/paths.sh"; D=$W/out/dev; P=$W/proofs/pose
[ -e $D/antt-project.json ] || $W/scripts/dev-project.py
rsync -a --delete $P/specs/ $D/src/pose/specs/ --exclude Lib.antt; cmp -s $P/specs/Lib.antt $D/src/pose/specs.antt || cp $P/specs/Lib.antt $D/src/pose/specs.antt
f=$1; shift
exec $W/scripts/antt.sh ${CMD:-check} ${HOLES:-} -j ${J:-4} dev/src/pose/$f "$@"
