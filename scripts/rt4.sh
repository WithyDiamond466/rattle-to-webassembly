#!/bin/bash
# rt4.sh: like rt.sh, for a long job in the background: at most 4 cores and 18 GB, so that other work fits beside it.
CORES=4; MEMORY=18G; source "$(dirname "$0")/paths.sh"
exec /usr/bin/python3 -I $W/scripts/sandbox.py --ro $W/dl --ro $W/src --ro $W/gen --ro $W/out/mir_optimizer --rw $W/out/optproof --cwd $W/out/optproof \
  -- $W/dl/qemu/x/usr/bin/qemu-x86_64-static -cpu max "$@"
