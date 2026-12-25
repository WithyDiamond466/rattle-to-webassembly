#!/bin/bash
# compile.sh [--unchecked] SOURCE.rt NAME[,NAME].. OUTPUT.wasm [RWASM OPTION]..: one source file to WebAssembly, with these functions for JavaScript.
# A sum that overflows, a bad index and the like stop the program, and `message()` of js/rattle.mjs says where. With --unchecked they
# are undefined, which only a proof makes safe. The source has to be below tests/, out/ or gen/, since the sandbox shows
# nothing else, and the output below out/. Messages name the source by its path from out/, where the compiler runs.
set -euo pipefail
source "$(dirname "$0")/paths.sh"; checks=yes; [ "$1" = --unchecked ] && { checks=; shift; }
src=$(realpath --relative-to="$W/out" "$1") names=$2 out=$(realpath -m "$3"); shift 3; rm -f "$out"
# The crate gets the name of the file, unless a library has that.
c=$(basename "$src" .rt | sed "s/[^A-Za-z0-9_]/_/g; s/^[0-9]/_&/"); [[ " $libs rtlib wasmheap " == *" $c "* ]] && c=${c}_program
$W/scripts/bodies.sh "$c" "$src" "$names" ${checks:+--checks "$c"} > /dev/null
$W/scripts/rt.sh $W/out/rwasm "$@" "$out" "$c" "$names" $W/out/"$c".opt.rtm $W/out/rtlib.opt.rtm
