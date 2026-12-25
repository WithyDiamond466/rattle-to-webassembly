#!/bin/bash
# rust.sh OUTPUT.wasm: heap.rt as Rust, with the settings that a small fast module gets. RUSTC names the compiler, which needs the target wasm32-unknown-unknown.
set -euo pipefail
here=$(dirname "$(realpath "$0")"); own=$(mktemp -d); trap 'rm -r "$own"' EXIT
# The two languages differ in how a type says that it may be dropped, and in how a function gets its name for JavaScript.
sed -E 's/^#\[derive\(Drop\)\]$//; s/^pub fn /#[unsafe(no_mangle)] pub extern "C" fn /' "$here/heap.rt" > "$own/heap.rs"
"${RUSTC:-rustc}" --edition 2024 --crate-type cdylib --target wasm32-unknown-unknown -C opt-level=3 -C lto=fat -C codegen-units=1 -C panic=abort -C strip=symbols -C target-feature=+simd128 -o "$1" "$own/heap.rs"
