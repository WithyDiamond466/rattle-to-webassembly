// wrong.mjs FILE.wasm..: random lengths, parents and numbers, with guard bytes round each array. The proof says that nothing but
// the last two arrays changes, that no call traps, and that lengths that are too short give false. This looks whether the module agrees.
import fs from "node:fs";
let seed = 5; const below = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
const need = [200, 200, 150, 50, 800, 11200, 11200];
for (const file of process.argv.slice(2)) {
  const { instance } = await WebAssembly.instantiate(fs.readFileSync(file), {}), { memory, pose_frame } = instance.exports;
  const base = memory.grow(8) * 65536, before = new Uint8Array(memory.buffer).slice(); let refused = 0, ran = 0, bad = 0;
  for (let turn = 0; turn < 400; turn++) {
    const all = new Uint8Array(memory.buffer); for (let i = base; i < all.length; i += 4) new DataView(memory.buffer).setUint32(i, below(2 ** 31 - 1) * 2 + below(2), true);
    const isShort = below(2), which = below(7); let at = base; const args = [], spans = [];
    need.forEach((n, i) => { const len = isShort && i === which ? below(n) : n + below(9); at += 4 * (1 + below(8)); args.push(at, len); spans.push([at, len * 4]); at += len * 4; });
    const parents = new Int32Array(memory.buffer, args[6], args[7]); if (below(2)) for (let i = 0; i < parents.length; i++) parents[i] = below(120) - 40;
    const was = all.slice(base); let gave;
    try { gave = pose_frame(...args, Math.random() * 9 - 4, below(3)); } catch (error) { bad++; console.log("trap", error.message); continue; }
    if (gave !== (isShort ? 0 : 1)) { bad++; console.log("gave", gave, isShort); }
    gave ? ran++ : refused++;
    const free = gave ? spans.slice(5) : []; let i = 0;
    for (const [from, n] of [...free, [base + was.length, 0]]) { for (; i < from - base; i++) if (all[base + i] !== was[i]) { bad++; break; } i = Math.max(i, from - base + n); }
  }
  console.log(file.split("/").pop(), `${ran} ran, ${refused} refused, ${bad} wrong`); process.exitCode ||= bad ? 1 : 0;
}
