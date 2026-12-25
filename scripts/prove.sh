#!/bin/bash
# prove.sh PACKAGE [ARGS]..: the release's own `cargo-rattle prove` on a package, in the sandbox. The package is copied to out/prove/.
set -euo pipefail
source "$(dirname "$0")/paths.sh"; p=$(realpath "$1"); n=$(basename "$p"); shift; D=$W/out/prove/$n; mkdir -p $D
for f in src proofs specs; do rm -rf "$W/out/prove/$n/$f"; [ -e $p/$f ] && cp -r $p/$f $D/; done; cp $p/Rattle.json $D/
R=$W/dl/rattle-rel/x/rattle-x86_64-linux
exec /usr/bin/python3 -I $W/scripts/sandbox.py --ro $W/dl --ro $W/scripts --rw $W/out --cwd $D --env RATTLE_COMPILER=$R/rattle --env NO_COLOR=1 --env HOME=$W/out/prove \
  -- /usr/bin/python3 -B $W/scripts/cargo_rattle_qemu.py $W/dl/qemu/x/usr/bin/qemu-x86_64-static $R prove "$@"
