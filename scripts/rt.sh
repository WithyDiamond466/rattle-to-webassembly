#!/bin/bash
# rt.sh PROGRAM ARGS... : run one x86-64 program from this project under qemu, in the sandbox.
# Reads src/, dl/, tests/; writes only out/. The cap is in paths.sh.
source "$(dirname "$0")/paths.sh"
exec /usr/bin/python3 -I $W/scripts/sandbox.py --ro $W/dl --ro $W/src --ro $W/tests --ro $W/gen --rw $W/out --cwd $W/out \
  -- $W/dl/qemu/x/usr/bin/qemu-x86_64-static -cpu max "$@"
