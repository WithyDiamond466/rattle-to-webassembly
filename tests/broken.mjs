// broken.mjs FILE.wasm OUT.json: modules that differ from FILE in one place each, for the checker to refuse.
// Every instruction gets one or two changes that keep the module's types right where that is possible: another operation,
// another local of the same type, another number, an offset 4 further, a jump to another block, a test turned round.
// Each module also runs once on the test's input, which tells the changes that do something from those that don't.
import fs from "node:fs";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
const here = new URL("./pose/data/", import.meta.url).pathname;

if (!isMainThread) {
  // Runs a module as run.mjs does, but with a canary around the arrays, and gives a hash of the whole memory and the answer.
  const input = fs.readFileSync(here + "input.bin");
  parentPort.on("message", ({ id, bytes }) => {
    let says;
    try {
      const module = new WebAssembly.Module(bytes);
      try {
        const { memory, pose_frame } = new WebAssembly.Instance(module, {}).exports;
        let at = memory.grow(4) * 65536 + 64; const args = []; let from = 0;
        for (const n of [200, 200, 150, 50, 800]) { new Uint8Array(memory.buffer, at, n * 4).set(input.subarray(from, from + n * 4)); args.push(at, n); at += n * 4 + 64; from += n * 4; }
        args.push(at, 11200, at + 11200 * 4 + 64, 11200);
        let sum = 0;
        const add = r => { let h = 0; const m = new Uint32Array(memory.buffer); for (let i = 0; i < m.length; i++) if (m[i]) h = (Math.imul(h ^ m[i], 0x01000193) + i) | 0; sum = `${sum},${r},${h}`; };
        add(pose_frame(...args, .37, 2)); add(pose_frame(...args, -3.2, 1));
        for (const k of [1, 3, 5, 7, 9, 11, 13]) { const less = [...args]; less[k]--; add(pose_frame(...less, .5, 1)); }
        says = sum;
      } catch (e) { says = "trap: " + e.message; }
    } catch (e) { says = "invalid"; }
    parentPort.postMessage({ id, says });
  });
} else {
  const b = fs.readFileSync(process.argv[2]); let p = 8;
  const u = () => { let r = 0, s = 1, x; do { x = b[p++]; r += (x & 127) * s; s *= 128; } while (x & 128); return r; };
  const i = () => { let r = 0n, s = 0n, x; do { x = b[p++]; r |= BigInt(x & 127) << s; s += 7n; } while (x & 128); return x & 64 ? r - (1n << s) : r; };
  const U = n => { const l = []; do { const x = n % 128; n = Math.floor(n / 128); l.push(n ? x + 128 : x); } while (n); return l; };
  const I = n => { const l = []; for (;;) { const x = Number(n & 127n); n >>= 7n; if ((n === 0n && !(x & 64)) || (n === -1n && x & 64)) { l.push(x); return l; } l.push(x + 128); } };
  const sections = [], functions = [];
  while (p < b.length) {
    const id = b[p++], end = u() + p;
    if (id !== 10) { sections.push({ id, bytes: [...b.subarray(p, end)] }); p = end; continue; }
    for (let f = u(); f--;) {
      const stop = u() + p, start = p, types = []; for (let g = u(); g--;) { const n = u(); for (let k = 0; k < n; k++) types.push(b[p]); p++; }
      const head = [...b.subarray(start, p)], code = [];
      while (p < stop) {
        const op = b[p++];
        if (op >= 2 && op <= 4) { p++; code.push({ op, tail: [0x40] }); }
        else if (op === 0x0c || op === 0x0d || op === 0x10 || (op >= 0x20 && op <= 0x24)) code.push({ op, n: u() });
        else if (op === 0x41 || op === 0x42) code.push({ op, k: i() });
        else if (op === 0x43) { code.push({ op, f: b.readUInt32LE(p) }); p += 4; }
        else if (op === 0x28 || op === 0x2a || op === 0x38) code.push({ op, align: u(), n: u() });
        else if (op === 0xfd) { const v = u(); code.push(v === 0 || v === 11 ? { op, v, align: u(), n: u() } : v === 31 ? { op, v, lane: b[p++] } : { op, v }); }
        else code.push({ op });
      }
      functions.push({ head, code, types });
    }
    sections.push({ id: 10 });
  }
  const one = c => c.v !== undefined ? [c.op, ...U(c.v), ...(c.align !== undefined ? [...U(c.align), ...U(c.n)] : c.lane !== undefined ? [c.lane] : [])] : c.tail ? [c.op, ...c.tail] : c.k !== undefined ? [c.op, ...I(c.k)] : c.f !== undefined ? [c.op, c.f & 255, c.f >>> 8 & 255, c.f >>> 16 & 255, c.f >>> 24] : c.align !== undefined ? [c.op, ...U(c.align), ...U(c.n)] : c.n !== undefined ? [c.op, ...U(c.n)] : [c.op];
  const body = f => { const l = [...f.head, ...f.code.flatMap(one)]; return [...U(l.length), ...l]; };
  const join = (sections, functions) => Uint8Array.from([0, 97, 115, 109, 1, 0, 0, 0, ...sections.flatMap(s => { const l = s.id === 10 ? [...U(functions.length), ...functions.flatMap(body)] : s.bytes; return [s.id, ...U(l.length), ...l]; })]);
  const same = join(sections, functions); if (Buffer.compare(Buffer.from(same), b)) throw new Error("the parts don't give the file again");
  const params = [[...Array(14).fill(0x7e), 0x7d, 0x7f], [...Array(14).fill(0x7f), 0x7d, 0x7f]];
  const all = functions.map((f, k) => [...params[k], ...f.types]);
  const list = [{ name: "the module itself", bytes: same }];
  const put = (name, k, at, ...code) => { const f = { ...functions[k], code: [...functions[k].code.slice(0, at), ...code, ...functions[k].code.slice(at + 1)] }; list.push({ name: `function ${k}, instruction ${at}: ${name}`, bytes: join(sections, functions.map((g, j) => j === k ? f : g)) }); };
  // The next local of the same type, going round.
  const other = (k, n) => { const t = all[k]; let m = n; do m = (m + 1) % t.length; while (t[m] !== t[n]); return m; };
  const instead = { 0x92: [0x93, 0x94], 0x93: [0x92, 0x95], 0x94: [0x92, 0x95], 0x95: [0x94], 0x98: [0x92, 0x93], 0x6a: [0x6b, 0x74], 0x6b: [0x6a], 0x6c: [0x6a], 0x74: [0x6c], 0x71: [0x6a], 0x49: [0x6b], 0x8c: [0x8f, 0x91], 0x8f: [0x8c, 0x91], 0x91: [0x8c, 0x8f], 0xb3: [0xbe], 0xbe: [0xb3] };
  functions.forEach((f, k) => f.code.forEach((c, at) => {
    for (const op of instead[c.op] ?? []) put(`operation ${c.op.toString(16)} becomes ${op.toString(16)}`, k, at, { op });
    if (c.op === 0x45) put("a test turned round", k, at);
    if (c.op === 0x22) put(`no longer kept in local ${c.n}`, k, at);
    if (c.op >= 0x20 && c.op <= 0x22) { const n = other(k, c.n); if (n !== c.n) put(`local ${c.n} becomes ${n}`, k, at, { ...c, n }); }
    if (c.op === 0x41 || c.op === 0x42) { put(`${c.k} becomes ${c.k + 1n}`, k, at, { ...c, k: c.k + 1n }); if (c.k > 0n) put(`${c.k} becomes ${c.k - 1n}`, k, at, { ...c, k: c.k - 1n }); }
    if (c.op === 0x43) put("the next float", k, at, { ...c, f: c.f + 1 });
    if (c.align !== undefined) { put(`offset ${c.n} becomes ${c.n + 4}`, k, at, { ...c, n: c.n + 4 }); if (c.n) put(`offset ${c.n} becomes ${c.n - 1}`, k, at, { ...c, n: c.n - 1 }); }
    if (c.op === 0x0c || c.op === 0x0d) { put(`jump ${c.n} becomes ${c.n + 1}`, k, at, { ...c, n: c.n + 1 }); if (c.n) put(`jump ${c.n} becomes ${c.n - 1}`, k, at, { ...c, n: c.n - 1 }); }
    if (c.op === 0x24) put("another global", k, at, { ...c, n: 1 });
    if (c.op === 0x23) put("another global", k, at, { ...c, n: 1 });
    if (c.op === 0x0f) put("no return", k, at);
    if (c.v === 228) put("four sums become products", k, at, { ...c, v: 230 });
    if (c.v === 230) put("four products become sums", k, at, { ...c, v: 228 });
    if (c.lane !== undefined) for (const d of [1, 3]) put(`lane ${c.lane} becomes ${(c.lane + d) % 4}`, k, at, { ...c, lane: (c.lane + d) % 4 });
    if (c.v === 0 || c.v === 11) put(`offset ${c.n} becomes ${c.n + 16}`, k, at, { ...c, n: c.n + 16 });
    if (c.op === 0x05) { let d = 0, s = at; do { s--; const o = f.code[s].op; if (o === 0x0b) d++; else if (o >= 2 && o <= 4) d--; } while (d >= 0); let e = at; d = 0; do { e++; const o = f.code[e].op; if (o === 0x0b) d--; else if (o >= 2 && o <= 4) d++; } while (d >= 0);
      const code = [...f.code.slice(0, s + 1), ...f.code.slice(at + 1, e), { op: 5 }, ...f.code.slice(s + 1, at), ...f.code.slice(e)]; list.push({ name: `function ${k}, instruction ${s}: the two sides of an if changed over`, bytes: join(sections, functions.map((g, j) => j === k ? { ...f, code } : g)) }); }
  }));
  // Two stores in a row change places: each store with what comes before it back to the last one.
  const f0 = functions[0], stores = f0.code.flatMap((c, at) => c.op === 0x38 || c.v === 11 ? [at] : []);
  for (let s = 1; s + 1 < stores.length; s++) { const [x, y, z] = [stores[s - 1] + 1, stores[s] + 1, stores[s + 1] + 1]; if (z - y > 6 || y - x > 6) continue; list.push({ name: `function 0, instruction ${x}: two stores change places`, bytes: join(sections, [{ ...f0, code: [...f0.code.slice(0, x), ...f0.code.slice(y, z), ...f0.code.slice(x, y), ...f0.code.slice(z)] }, functions[1]]) }); }
  // The parts around the code.
  const part = (name, id, change) => { const l = sections.map(s => s.id === id ? { id, bytes: change([...s.bytes]) } : s); list.push({ name, bytes: join(l, functions) }); };
  const swap = (at, x) => l => { l[at] = x; return l; };
  part("the export is the inner function", 7, swap(13, 0));
  part("the export has another name", 7, swap(2, 113));
  part("the stack pointer starts elsewhere", 6, l => { l[3] ^= 1; return l; });
  part("the stack pointer is exported", 7, l => { l[l.length - 1] = 0; return l; });
  part("no second global", 6, l => { l[0] = 2; return l.slice(0, 1 + 2 * 8); });
  const out = [], workers = []; let next = 0, left = list.length;
  const finish = () => { if (--left) return; for (const w of workers) w.worker.terminate(); fs.writeFileSync(process.argv[3], JSON.stringify(list.map((m, id) => ({ name: m.name, says: out[id], hex: Buffer.from(m.bytes).toString("hex") })))); const own = out[0]; const c = {}; for (const s of out) { const k = s === own ? "the same answers" : s === "invalid" ? "not valid" : s.startsWith("trap") || s === "never ends" ? s.slice(0, 5) === "trap:" ? "a trap" : s : "other answers"; c[k] = (c[k] ?? 0) + 1; } console.log(list.length + " modules: " + Object.entries(c).map(([k, n]) => `${n} ${k}`).join(", ")); };
  const start = w => { w.worker = new Worker(new URL(import.meta.url)); w.worker.on("message", m => { clearTimeout(w.timer); out[m.id] = m.says; feed(w); finish(); }); };
  const feed = w => { if (next >= list.length) return; const id = next++; w.worker.postMessage({ id, bytes: list[id].bytes }); w.timer = setTimeout(() => { w.worker.terminate(); out[id] = "never ends"; start(w); feed(w); finish(); }, 4000); };
  for (let k = 0; k < 5; k++) { const w = {}; workers.push(w); start(w); feed(w); }
}
