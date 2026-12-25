// inputs.mjs FOLDER: how data/ was made: the inputs as input.bin, from a fixed seed, and as rust.bin the answer for t 0.37 of a Rust version of the
// same function. That version is not in this repository, so the second file can't be made again from here.
import fs from "node:fs"; const dir = process.argv[2], N = 50, E = 14;
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const parent = Int32Array.from({ length: N }, (_, i) => (i === 0 ? -1 : Math.max(0, i - 1 - Math.floor(rnd() * 3))));
const quats = () => { const o = new Float32Array(N * 4); for (let i = 0; i < N; i++) { const q = [rnd() - .5, rnd() - .5, rnd() - .5, rnd() + .5], l = Math.hypot(...q); o.set(q.map((v) => v / l), i * 4); } return o; };
const a = quats(), b = quats(), p = Float32Array.from({ length: N * 3 }, () => rnd() * .2), inv = Float32Array.from({ length: N * 16 }, (_, i) => (i % 16 === 15 ? 1 : i % 4 === 3 ? 0 : rnd()));
fs.writeFileSync(`${dir}/input.bin`, Buffer.concat([a, b, p, parent, inv].map((x) => Buffer.from(x.buffer))));
const { instance: { exports: r } } = await WebAssembly.instantiate(fs.readFileSync(`${dir}/rust-scalar.wasm`), {});
const put = (at, from) => new from.constructor(r.memory.buffer, at, from.length).set(from);
put(r.a(), a); put(r.b(), b); put(r.p(), p); put(r.parent(), parent); put(r.inv(), inv); r.frame(.37, 4);
const out = new Float32Array(r.memory.buffer, r.out(), E * N * 16).slice(); fs.writeFileSync(`${dir}/rust.bin`, Buffer.from(out.buffer));
console.log("Rust sum", out.reduce((s, v) => s + Math.abs(v), 0).toFixed(2), "words", out.length);
