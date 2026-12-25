// run.mjs FILE.wasm [T]: runs pose_frame on the input in data/ and compares its numbers with data/rust.bin, the answer of a Rust version that is not in this repository.
import fs from "node:fs";
const here = new URL("./data/", import.meta.url).pathname;
const N = 50, E = 14;
const input = fs.readFileSync(here + "input.bin"), rust = new Float32Array(new Uint8Array(fs.readFileSync(here + "rust.bin")).buffer);
const { instance } = await WebAssembly.instantiate(fs.readFileSync(process.argv[2]), {}), { memory, pose_frame } = instance.exports;
let at = memory.grow(4) * 65536; const args = []; let from = 0;
for (const n of [200, 200, 150, 50, 800]) { new Uint8Array(memory.buffer, at, n * 4).set(input.subarray(from, from + n * 4)); args.push(at, n); at += n * 4; from += n * 4; }
args.push(at, E * N * 16); at += E * N * 64; const out = new Float32Array(memory.buffer, at, E * N * 16);
pose_frame(...args, at, E * N * 16, .37, 4);
const bits = new Uint32Array(out.buffer, out.byteOffset, out.length), want = new Uint32Array(rust.buffer);
let same = 0, most = 0, far = 0; for (let i = 0; i < out.length; i++) { if (bits[i] === want[i]) same++; const d = Math.abs(bits[i] - want[i]); if (d > most) most = d; far = Math.max(far, Math.abs(out[i] - rust[i])); }
console.log(process.argv[2].split("/").pop(), same + " of " + out.length + " the same bits, at most " + most + " steps and " + far + " apart, sum " + out.reduce((s, v) => s + Math.abs(v), 0).toFixed(2));
process.exit(same === out.length ? 0 : 1);
