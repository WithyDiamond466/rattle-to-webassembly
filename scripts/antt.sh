#!/bin/bash
# antt.sh ARGS.. : the release's own proof checker on a folder below out/ or proofs/, in the sandbox.
# ANTT=antt-core runs the slow second kernel.
source "$(dirname "$0")/paths.sh"; Q=$W/dl/qemu/x/usr/bin/qemu-x86_64-static
exec /usr/bin/python3 -I $W/scripts/sandbox.py --proc no --ro $W/dl --ro $W/proofs --rw $W/out --cwd $W/out \
  -- $Q -cpu max -L $W/dl/libc-x86/x $W/dl/rattle-rel/x/rattle-x86_64-linux/${ANTT:-antt} "$@"
