// random.mjs FILE.wasm OUT.json SEED: 130 modules with one to three random byte changes anywhere in the file, for the checker to refuse.
// A change sets a byte at random, turns one of its bits round, copies a byte from elsewhere, or swaps two neighbours. Only modules
// that an engine takes are kept. Each runs on the test's input, as in broken.mjs, whose format OUT.json has. The claim is about
// `pose_frame` alone, so the memory may have another name or first size: the arrays go to fixed addresses in whatever memory there is.
import fs from "node:fs";
import { execFileSync } from "node:child_process";
const [, own, file, to, seed] = process.argv;

if (file === "--run") {
  const input = fs.readFileSync(new URL("./pose/data/input.bin", import.meta.url));
  const its = new WebAssembly.Instance(new WebAssembly.Module(Buffer.from(to, "hex")), {}).exports, PAGES = 40;
  const memory = Object.values(its).find((it) => it instanceof WebAssembly.Memory), { pose_frame } = its;
  if (memory.buffer.byteLength < PAGES * 65536) memory.grow(PAGES - memory.buffer.byteLength / 65536);
  let at = 20 * 65536 + 64, from = 0, says = ""; const args = [];
  for (const n of [200, 200, 150, 50, 800]) { new Uint8Array(memory.buffer, at, n * 4).set(input.subarray(from, from + n * 4)); args.push(at, n); at += n * 4 + 64; from += n * 4; }
  args.push(at, 11200, at + 11200 * 4 + 64, 11200);
  const add = (r) => { let h = 0; const m = new Uint32Array(memory.buffer, 0, PAGES * 16384); for (let i = 0; i < m.length; i++) if (m[i]) h = (Math.imul(h ^ m[i], 0x01000193) + i) | 0; says += `${r},${h};`; };
  add(pose_frame(...args, .37, 2)); add(pose_frame(...args, -3.2, 1));
  for (const k of [1, 3, 5, 7, 9, 11, 13]) { const less = [...args]; less[k]--; add(pose_frame(...less, .5, 1)); }
  console.log(says); process.exit();
}

let s = +seed; const below = (n) => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return Math.floor(s / 2 ** 32 * n); };
const hex = (b) => Buffer.from(b).toString("hex"), real = [...fs.readFileSync(file)], list = [["the module itself", hex(real)]], seen = new Set([hex(real)]);
while (list.length < 131) {
  const b = [...real], what = [];
  for (let k = 1 + below(3); k--;) {
    const p = 8 + below(b.length - 9), way = below(4); what.push(`${["another byte", "another bit", "a copied byte", "two bytes swapped"][way]} at ${p}`);
    if (way === 0) b[p] = below(256); else if (way === 1) b[p] ^= 1 << below(7); else if (way === 2) b[p] = b[8 + below(b.length - 9)]; else [b[p], b[p + 1]] = [b[p + 1], b[p]];
  }
  if (seen.has(hex(b)) || !WebAssembly.validate(Uint8Array.from(b))) continue;
  seen.add(hex(b)); list.push([what.join(", "), hex(b)]);
}
const run = (code) => { try { return execFileSync(process.execPath, [own, "--run", code], { timeout: 5000, stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch (e) { return e.code === "ETIMEDOUT" ? "never ends" : "trap"; } };
const out = list.map(([name, code]) => ({ name, hex: code, says: run(code) })), n = (f) => out.slice(1).filter((m) => f(m.says)).length;
fs.writeFileSync(to, JSON.stringify(out));
console.log(`130 modules with random damage: ${n((x) => x === out[0].says)} the same answers, ${n((x) => /;/.test(x) && x !== out[0].says)} other answers, ${n((x) => !/;/.test(x))} trap or never end`);
