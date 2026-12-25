// Checks calls between JavaScript and out/js/calls.wasm, and out/js/alone.wasm, in any JavaScript engine. Gives how many checks there were, and what failed.
export async function run(bytes, load, alone) {
  const TYPES = ["u8", "i8", "u16", "i16", "u32", "i32", "u64", "i64", "usize", "isize", "f32", "f64", "bool"], WASM = { u64: "i64", i64: "i64", f32: "f32", f64: "f64" };
  const bits = (t) => t === "usize" || t === "isize" ? 32 : +t.slice(1), isBig = (t) => t === "u64" || t === "i64", isSigned = (t) => t[0] === "i";
  // What Rattle sees when JavaScript gives this, and what JavaScript sees when Rattle gives this.
  const inward = (t, v) => t === "bool" ? !!(Number(v) | 0) : t === "f32" ? Math.fround(v) : t === "f64" ? v : isSigned(t) ? BigInt.asIntN(bits(t), BigInt(v)) : BigInt.asUintN(bits(t), BigInt(v));
  const outward = (t, v) => t === "bool" ? Number(v) : t[0] === "f" ? v : isBig(t) ? BigInt.asIntN(64, v) : bits(t) === 32 ? Number(BigInt.asIntN(32, v)) : Number(v);
  const bump = (t, v) => t === "bool" ? !v : t === "f32" ? Math.fround(v + 1) : t === "f64" ? v + 1 : inward(t, v + 1n);
  const failed = []; let checks = 0; const same = (what, got, wanted) => { checks++; if (!Object.is(got, wanted)) failed.push(`${what}: ${String(got)} and not ${String(wanted)}`); };
  let seen, given; const log = [], env = {};
  for (const t of TYPES) env[`js_${t}`] = (x) => { seen = x; return given; };
  env.js_mixed = (...all) => { seen = all; return 2.25; }; env.js_log = (x) => log.push(x);
  let it; env.js_text = (at, size) => log.push(new TextDecoder().decode(it.bytes(at, size).slice())); env.js_again = (n) => n ? it.exports.deep(n - 1) : 0;
  it = await load(bytes, env); const e = it.exports;
  const values = (t) => t === "bool" ? [0, 1, 2, 256, -1] : t[0] === "f" ? [0, -1.5, 3e9, 0.1, -0, Infinity] : isBig(t) ? [0n, 1n, -1n, 1n << 63n, 0xFFFFFFFFFFn] : [0, 1, -1, 127, 128, 255, 256, 300, 32768, 65535, 65536, 0x7FFFFFFF, 0x80000000, 0xFFFFFFFF];
  for (const t of TYPES) for (const a of values(t)) for (const b of values(t)) {
    given = b; const x = inward(t, a), y = outward(t, bump(t, inward(t, b)));
    seen = undefined; same(`import_${t}(${a}) with ${b}`, e[`import_${t}`](a), y); same(`js_${t} got`, seen, outward(t, x));
    const w = WASM[t] ?? "i32", f = it.pass(env[`js_${t}`], [w], w);
    seen = undefined; same(`passed_${t}(${a}) with ${b}`, e[`passed_${t}`](f, a), y); same(`the passed function got`, seen, outward(t, x));
  }
  // A type of 64 bits has room for what a narrow one must not hold.
  for (const t of TYPES) if (t !== "bool") for (const a of values(t)) { given = a; const x = Number(inward(t, a)); same(`whole_${t} with ${a}`, e[`whole_${t}`](a), x); same(`whole_own_${t}(${a})`, e[`whole_own_${t}`](a), x); }
  for (const t of TYPES) for (const a of values(t)) {
    const x = inward(t, a); same(`both_${t}(${a})`, e[`both_${t}`](a), outward(t, bump(t, bump(t, x))));
    same(`own_${t}(${a})`, e.functions.get(e[`own_pointer_${t}`]())(a), outward(t, bump(t, x)));
  }
  same("mixed", e.mixed(9), 2.25); same("mixed's arguments", String([seen[0], seen[1], seen[2], new Uint32Array(e.memory.buffer, seen[3], 1)[0], seen[4], seen[5]]), "9,0.5,-9,41,1,-5");
  e.hello(12); same("text", log.join("|"), "hello 12 times|12");
  // Each level has its own 40 numbers on the stack while JavaScript calls the next one.
  same("deep", e.deep(50), 40 * 50 * 51 / 2);
  const items = [5, -3, 9, 0, 7, 7, -100, 42], at = e.room(items.length * 4); new Int32Array(e.memory.buffer, at, items.length).set(items);
  e.sort_by(at, items.length, it.pass((a, b) => a > b, ["i32", "i32"], "i32")); same("sorted by JavaScript", String([...new Int32Array(e.memory.buffer, at, items.length)]), String([...items].sort((a, b) => b - a)));
  const got = []; e.each(4, it.pass((i) => got.push(i * i), ["i32"])); same("each", String(got), "0,1,4,9");
  const print = console.log, printed = []; console.log = (x) => printed.push(x); try { e.prints(3); } finally { console.log = print; } same("printed", String(printed), "line 0 äß,line 1 äß,line 2 äß");
  for (const n of [0, 1, 10, 100, 3000]) {
    let seed = n, h = 0; const map = new Map(), names = new Set();
    for (let i = 0; i < n; i++) {
      seed = Math.imul(seed, 1664525) + 1013904223 >>> 0; const key = (seed >>> 8) % (n + 1), old = map.get(key);
      if (seed >>> 30 === 0) { h = Math.imul(h, 31) + (old ?? 7) >>> 0; map.delete(key); } else { if (old !== undefined) h = Math.imul(h, 31) + old >>> 0; map.set(key, i); }
      if (!names.has(key >> 1)) { names.add(key >> 1); h = h + 1 >>> 0; }
    }
    for (const [key, value] of map) h = h + ((key ^ value) >>> 0) >>> 0;
    same(`hashed(${n})`, e.hashed(n) >>> 0, h + map.size >>> 0);
  }
  same("a RandomState has keys of its own", e.keyed() !== e.keyed(), true);
  const many = e.room(5_000_000); same("much memory", it.bytes(many, 5_000_000).every((b) => b === 0), true);
  same("only 4 GiB", e.refuses() <= 3, true);
  let error; try { e.each(1, 0); } catch (it) { error = it; } same("a null function stops", error instanceof WebAssembly.RuntimeError, true);
  same("fails(1)", e.fails(1), 5);
  console.error = () => {};
  for (const f of [() => e.fails(3), () => e.wrong(at, 4)]) { error = undefined; try { f(); } catch (it) { error = it; } same("a panic stops", error instanceof WebAssembly.RuntimeError, true); log.push(it.message()); }
  const says = String(log.slice(2)); same("what they say", [/calls\.rt:\d+:\d+:\nindex out of bounds: the len is 3 but the index is 9\n/, /calls\.rt:\d+:\d+:\nnot a number: ParseIntError \{ kind: InvalidDigit \}\n/].every((it) => it.test(says)), true);
  // The stack is full of other numbers now, and an array of zeros still starts as that.
  const cleared = (n) => { const a = Array(61).fill(0), b = Array(31).fill(0), c = Array(8).fill(0); a[n % 61] = 1; b[n % 31] = 2; c[n % 8] = 4; let t = 0; for (let i = 0; i < 61; i++) t = (t * 3 + a[(i * 7 + n) % 61] + b[(i + n) % 31] + c[(i * 3 + n) % 8]) % 1000003; return t; };
  for (let n = 0; n < 40; n++) { e.dives(20 + n); same(`cleared(${n})`, e.cleared(n), cleared(n)); }
  // A full stack stops the program before anything else in memory changes.
  for (const f of [(e) => e.dives(20000), (e) => e.keeps(5)]) {
    it = await load(bytes, env); const own = it.exports, statics = () => String(new Uint8Array(own.memory.buffer, 1 << 20, 4096)), before = statics();
    same("dives(200)", own.dives(200), 200 * 201 / 2); error = undefined;
    try { f(own); } catch (it) { error = it; }
    same("a full stack stops", error instanceof WebAssembly.RuntimeError, true); same("what it says", /the stack is full/.test(it.message()), true);
    same("kept", own.kept(), 42); same("the statics", statics() === before, true);
  }
  // Without a check, a stack that is too deep would go on at the other end of memory, once the program has all that there is.
  it = await load(bytes, env); try { for (const pages of [32768, 16384, 8192, 4096, 2048, 1024, 512, 256, 128, 64, 32, 16, 8, 4, 2, 1]) if (it.exports.memory.buffer.byteLength / 65536 + pages <= 65536) it.exports.memory.grow(pages); } catch {}
  error = undefined; try { it.exports.dives(3000); } catch (it) { error = it; } same("a full stack stops with all memory taken", error instanceof WebAssembly.RuntimeError, true);
  it = await load(alone, env); error = undefined; try { it.exports.alone(5); } catch (it) { error = it; }
  same("a full stack stops a program that calls nothing", error instanceof WebAssembly.RuntimeError, true); same("what that says", /the stack is full/.test(it.message()), true);
  return { checks, failed };
}
