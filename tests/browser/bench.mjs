// bench.mjs KIND ROUNDS FILE.wasm..: the pose maths of each module, and as flat JavaScript, in turns, in WebKit or Chromium.
// Each has a warm-up of 700 ms. JSC_useJIT=0 gives Safari's slow mode. PLAYWRIGHT and CHROMIUM as for ../bench/bench.mjs.
import fs from "node:fs";
const pw = await import(process.env.PLAYWRIGHT ?? "playwright-core");
const { chromium, webkit, firefox } = pw.default ?? pw, [kind, rounds, ...files] = process.argv.slice(2), b64 = (f) => fs.readFileSync(f).toString("base64");
const browser = kind === "chromium" ? await chromium.launch({ executablePath: process.env.CHROMIUM, args: ["--no-sandbox"] }) : await (kind === "webkit" ? webkit : firefox).launch();
const page = await browser.newPage();
const r = await page.evaluate(async ([files, rounds, flip]) => {
  const N = 50, E = 14, SOLVES = 4; let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const parent = Int32Array.from({ length: N }, (_, i) => (i === 0 ? -1 : Math.max(0, i - 1 - Math.floor(rnd() * 3))));
  const quats = () => { const o = new Float32Array(N * 4); for (let i = 0; i < N; i++) { const q = [rnd() - .5, rnd() - .5, rnd() - .5, rnd() + .5], l = Math.hypot(...q); o.set(q.map((v) => v / l), i * 4); } return o; };
  const a = quats(), b = quats(), p = Float32Array.from({ length: N * 3 }, () => rnd() * .2), inv = Float32Array.from({ length: N * 16 }, (_, i) => (i % 16 === 15 ? 1 : i % 4 === 3 ? 0 : rnd()));
  const views = {}; const run = {}, ms = {}, all = {}, sums = {}, failed = {};
  // The same function as flat JavaScript.
  const fa = a, fb = b, fp = p, fi = inv, fpar = parent, w = new Float32Array(E * N * 16), outB = new Float32Array(E * N * 16), l = new Float32Array(16);
  function mul(o, oi, a, ai, b, bi) {
    for (let c = 0; c < 16; c += 4) { const x = b[bi + c], y = b[bi + c + 1], z = b[bi + c + 2], v = b[bi + c + 3];
      o[oi + c] = a[ai] * x + a[ai + 4] * y + a[ai + 8] * z + a[ai + 12] * v; o[oi + c + 1] = a[ai + 1] * x + a[ai + 5] * y + a[ai + 9] * z + a[ai + 13] * v; o[oi + c + 2] = a[ai + 2] * x + a[ai + 6] * y + a[ai + 10] * z + a[ai + 14] * v; o[oi + c + 3] = a[ai + 3] * x + a[ai + 7] * y + a[ai + 11] * z + a[ai + 15] * v; }
  }
  run["flat JavaScript"] = function flat(t) {
    for (let e = 0; e < E; e++) { const k = (t + e * .07) % 1;
      for (let s = 0; s < SOLVES; s++) for (let i = 0; i < N; i++) { const j = i * 4, g = fa[j] * fb[j] + fa[j + 1] * fb[j + 1] + fa[j + 2] * fb[j + 2] + fa[j + 3] * fb[j + 3] < 0 ? -k : k;
        let x = fa[j] * (1 - k) + fb[j] * g, y = fa[j + 1] * (1 - k) + fb[j + 1] * g, z = fa[j + 2] * (1 - k) + fb[j + 2] * g, v = fa[j + 3] * (1 - k) + fb[j + 3] * g; const n = 1 / Math.sqrt(x * x + y * y + z * z + v * v); x *= n; y *= n; z *= n; v *= n;
        const x2 = x + x, y2 = y + y, z2 = z + z; l[0] = 1 - y * y2 - z * z2; l[1] = x * y2 + v * z2; l[2] = x * z2 - v * y2; l[4] = x * y2 - v * z2; l[5] = 1 - x * x2 - z * z2; l[6] = y * z2 + v * x2; l[8] = x * z2 + v * y2; l[9] = y * z2 - v * x2; l[10] = 1 - x * x2 - y * y2; l[12] = fp[i * 3]; l[13] = fp[i * 3 + 1]; l[14] = fp[i * 3 + 2]; l[15] = 1;
        const at = (e * N + i) * 16; if (fpar[i] < 0) w.set(l, at); else mul(w, at, w, (e * N + fpar[i]) * 16, l, 0); }
      for (let i = 0; i < N; i++) { const at = (e * N + i) * 16; mul(outB, at, w, at, fi, i * 16); } }
    return outB;
  };
  for (const [name, code] of Object.entries(files)) {
    try {
      const { instance } = await WebAssembly.instantiate(Uint8Array.from(atob(code), (c) => c.charCodeAt(0)), {}), x = instance.exports, { memory, pose_frame } = x;
      if (!pose_frame) {
        const f = (at, from) => new from.constructor(memory.buffer, at, from.length).set(from); f(x.a(), a); f(x.b(), b); f(x.p(), p); f(x.inv(), inv); f(x.parent(), parent);
        const out = new Float32Array(memory.buffer, x.out(), E * N * 16); views[name] = new Float32Array(memory.buffer, x.a(), 200); run[name] = (t) => { x.frame(t % 1, SOLVES); return out; }; continue;
      }
      let at = memory.grow(4) * 65536;
      const put = (n, from) => { const here = at; at += n * 4; if (from) new from.constructor(memory.buffer, here, n).set(from); return [here, n]; };
      const args = [...put(200, a), ...put(200, b), ...put(150, p), ...put(50, parent), ...put(800, inv), ...put(E * N * 16)], o = put(E * N * 16), out = new Float32Array(memory.buffer, o[0], o[1]);
      views[name] = new Float32Array(memory.buffer, args[0], 200); run[name] = (t) => { pose_frame(...args, ...o, t % 1, SOLVES); return out; };
    } catch (error) { failed[name] = String(error).slice(0, 160); }
  }
  views["flat JavaScript"] = a; const still = a.slice(), plain = { ...run };
  // FLIP=1: half the bones get the other sign, by chance, before each frame, so that no engine can learn the branch.
  if (flip) for (const [name, way] of Object.entries(plain)) { const view = views[name]; run[name] = (t) => { let r = Math.random() * 2 ** 32, h = Math.random() * 2 ** 32; for (let i = 0; i < 50; i++) { if ((i < 32 ? r >>> i : h >>> i - 32) & 1) { const j = i * 4; view[j] = -view[j]; view[j + 1] = -view[j + 1]; view[j + 2] = -view[j + 2]; view[j + 3] = -view[j + 3]; } } return way(t); }; }
  for (const [name, way] of Object.entries(run)) { all[name] = []; const from = performance.now(); let n = 0; while (performance.now() - from < 700) way(n++ * .01); }
  // In turns, so that none gets the better moment.
  for (let r = 0; r < rounds; r++) for (const [name, way] of Object.entries(run)) { const from = performance.now(); let took = 0, m = 0; while (took < 200) { for (let i = 0; i < 20; i++) way(m++ * .01); took = performance.now() - from; } all[name].push(took / m); }
  const bits = {};
  for (const [name, way] of Object.entries(plain)) { views[name].set(still); const out = way(.37); sums[name] = out.reduce((s, v) => s + Math.abs(v), 0).toFixed(2); bits[name] = [...new Uint32Array(out.buffer, out.byteOffset, out.length)]; }
  const first = Object.keys(files)[0], same = {};
  for (const name in bits) same[name] = bits[name].filter((v, i) => v === bits[first]?.[i]).length;
  return { all, sums, same, failed };
}, [Object.fromEntries(files.map((f) => [f.replace(/.*\/|\.wasm/g, ""), b64(f)])), +rounds, process.env.FLIP === "1"]);
console.log(kind, browser.version(), process.env.JSC_useJIT === "0" ? "slow mode" : "");
for (const [name, list] of Object.entries(r.all)) { const s = [...list].sort((x, y) => x - y); console.log(`  ${name.padEnd(20)} best ${s[0].toFixed(4)}  middle ${s[s.length >> 1].toFixed(4)} ms   sum ${r.sums[name]}   ${r.same[name]} numbers the same`); }
for (const [name, why] of Object.entries(r.failed)) console.log(`  ${name.padEnd(20)} ${why}`);
await browser.close();
