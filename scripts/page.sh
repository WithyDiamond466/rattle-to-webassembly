#!/bin/bash
# page.sh PROGRAM.rt [PAGE.html]: makes one file that runs the program in any browser, without a server: out/pages/PROGRAM.html, or PAGE.html.
#
# If a file PROGRAM.html lies beside the source, that is the page. Its scripts have `program`, a function that loads the module:
#   const it = await program(env, print);     // as `load` of js/rattle.mjs, which says what these and `it` are
# Else the page runs `main` and shows what it prints. JavaScript can call `main` and each `pub fn` that starts a line.
set -euo pipefail
source "$(dirname "$0")/paths.sh"
[ $# -ge 1 ] && [ -f "$1" ] || { echo "page.sh PROGRAM.rt [PAGE.html]" >&2; exit 2; }
name=$(basename "$1" .rt); page=${1%.rt}.html; D=$W/out/pages; to=${2:-$D/$name.html}; mkdir -p "$D"
[ "$(realpath -m "$to")" != "$(realpath -m "$page")" ] || { echo "$to is the page to start from, so give the new one another name" >&2; exit 2; }
names=$(sed -nE 's/^(pub )?fn (main)\(.*/\2/p; t; s/^pub (unsafe )?(extern "C" )?fn ([a-z_0-9A-Z]+)\(.*/\3/p' "$1" | paste -sd,)
[ -n "$names" ] || { echo "$1 has neither a main nor a pub fn, so a page can't call it" >&2; exit 2; }
# The sandbox shows the compiler this folder, and not the one that the source is in.
cp "$1" "$D/$name.rt"
$W/scripts/compile.sh "$D/$name.rt" "$names" "$D/$name.wasm"
[ -f "$page" ] || { [[ ,$names, == *,main,* ]] || { echo "$1 has no main, so it needs a page: $page" >&2; exit 2; }; page=$W/js/page.html; }
node "$W/js/page.mjs" "$page" "$D/$name.wasm" "$to" "$name"
echo "$to: $(($(stat -c %s "$D/$name.wasm") / 1024)) KB of WebAssembly, for JavaScript to call: ${names//,/, }"
