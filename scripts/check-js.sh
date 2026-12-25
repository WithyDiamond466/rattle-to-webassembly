#!/bin/bash
# check-js.sh: calls between JavaScript and a module, both ways, in node.
set -euo pipefail
source "$(dirname "$0")/paths.sh"; D=$W/out/js
names=$(node $W/tests/js/make.mjs $D); $W/scripts/compile.sh $D/calls.rt $names $D/calls.wasm & a=$!; $W/scripts/compile.sh $D/alone.rt alone $D/alone.wasm; wait $a
node --input-type=module -e "import fs from 'node:fs'; import { load } from '$W/js/rattle.mjs'; import { run } from '$W/tests/js/run.mjs';
const { checks, failed } = await run(fs.readFileSync('$D/calls.wasm'), load, fs.readFileSync('$D/alone.wasm')); console.log(failed.slice(0, 20).join('\n')); console.log('js: ' + checks + ' checks, ' + failed.length + ' failed'); process.exit(failed.length ? 1 : 0);"
