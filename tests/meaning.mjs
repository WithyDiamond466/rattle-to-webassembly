// meaning.mjs OUT.json: small modules, and what a real engine does with them, to compare with specs/Wasm.antt.
// Each instruction that the pose modules use gets numbers near its edges. Then come blocks, loops, calls, memory and traps.
import fs from "node:fs";
const U = n => { const l = []; do { const x = n % 128; n = Math.floor(n / 128); l.push(n ? x + 128 : x); } while (n); return l; };
const I = n => { const l = []; n = BigInt(n); for (;;) { const x = Number(n & 127n); n >>= 7n; if ((n === 0n && !(x & 64)) || (n === -1n && x & 64)) { l.push(x); return l; } l.push(x + 128); } };
const i32 = n => [0x41, ...I(BigInt.asIntN(32, BigInt(n)))], i64 = n => [0x42, ...I(BigInt.asIntN(64, BigInt(n)))], f32 = b => [0x43, b & 255, b >>> 8 & 255, b >>> 16 & 255, b >>> 24];
const vec = l => [...U(l.length), ...l.flat()], section = (id, l) => [id, ...U(l.length), ...l];
// functions: [types taken, other locals [[count, type]..], code without its end]. The last one is exported, and gives an i32.
const module = (functions, globals = [[1, 5]]) => {
  const bodies = functions.map(([, locals, code]) => { const l = [...vec(locals.map(([n, t]) => [...U(n), t])), ...code, 0x0b]; return [...U(l.length), ...l]; });
  return Uint8Array.from([0, 97, 115, 109, 1, 0, 0, 0, ...section(1, vec(functions.map(([takes]) => [0x60, ...vec(takes.map(t => [t])), 1, 0x7f]))), ...section(3, vec(functions.map((_, k) => U(k)))), ...section(5, [1, 0, 1]),
    ...section(6, vec(globals.map(([m, x]) => [0x7f, m, ...i32(x), 0x0b]))), ...section(7, vec([[...vec([[102]]), 0, ...U(functions.length - 1)], [...vec([[109]]), 2, 0]])), ...section(10, vec(bodies))]);
};
const list = [];
const test = (name, functions, args = [], nan = false, globals) => {
  const bytes = module(functions, globals); let says;
  const instance = new WebAssembly.Instance(new WebAssembly.Module(bytes), {}), m = new Uint8Array(instance.exports.m.buffer);
  for (let k = 0; k < 64; k++) m[k] = (k * 37 + 11) & 255;
  try { const r = instance.exports.f(...args) >>> 0; const v = new DataView(m.buffer); says = [1, r, ...[0, 4, 8, 60].map(a => v.getUint32(a, true))]; if (nan && (r & 0x7fffffff) > 0x7f800000) says[1] = "nan"; } catch (e) { if (!(e instanceof WebAssembly.RuntimeError)) throw e; says = [0]; }
  list.push({ name, hex: Buffer.from(bytes).toString("hex"), args, says });
};
const ints = [0, 1, 2, 31, 32, 33, 65535, 65536, 0x7fffffff, 0x80000000, 0xfffffffe, 0xffffffff, 1234567];
const wide = [0n, 1n, 0xffffffffn, 0x100000000n, 0x7fffffffffffffffn, 0x8000000000000000n, 0xffffffffffffffffn, 77777777777n];
// Zeros, ones, small and large, the least normal and subnormal, halves, 2^23 and beyond, infinities, NaNs of both kinds.
const reals = [0, 0x80000000, 0x3f800000, 0xbf800000, 0x3f000000, 0xbf000000, 0x3fc00000, 0x40200000, 0xc0533333, 0x3eaaaaab, 0x3d8f5c29, 1, 0x80000001, 0x007fffff, 0x00800000, 0x7f7fffff, 0xff7fffff, 0x4b000000, 0x4b800001, 0xcb7fffff, 0x7f800000, 0xff800000, 0x7fc00000, 0xffc01234, 0x7f800001];
const two = [[0x49, "i32.lt_u"], [0x6a, "i32.add"], [0x6b, "i32.sub"], [0x6c, "i32.mul"], [0x74, "i32.shl"], [0x71, "i32.and"]];
for (const [op, name] of two) for (const a of ints) for (const b of ints) test(`${name} ${a} ${b}`, [[[], [], [...i32(a), ...i32(b), op]]]);
for (const a of wide) for (const b of wide) { test(`i64.lt_u ${a} ${b}`, [[[], [], [...i64(a), ...i64(b), 0x54]]]); test(`i64.add ${a} ${b}, low`, [[[], [], [...i64(a), ...i64(b), 0x7c, 0xa7]]]); test(`i64.add ${a} ${b}, compared`, [[[], [], [...i64(a), ...i64(b), 0x7c, ...i64(0x100000001n), 0x54]]]); }
for (const a of ints) { test(`i32.eqz ${a}`, [[[], [], [...i32(a), 0x45]]]); test(`f32.convert_i32_u ${a}`, [[[], [], [...i32(a), 0xb3, 0xbc]]]); test(`i64.extend_i32_u ${a}`, [[[], [], [...i32(a), 0xad, ...i64(0x80000000n), 0x54]]]); test(`f32.reinterpret_i32 ${a}`, [[[], [], [...i32(a), 0xbe, 0xbc]]]); }
for (const a of wide) test(`i32.wrap_i64 ${a}`, [[[], [], [...i64(a), 0xa7]]]);
for (const [op, name] of [[0x8c, "neg"], [0x8f, "trunc"], [0x91, "sqrt"]]) for (const a of reals) test(`f32.${name} ${a.toString(16)}`, [[[], [], [...f32(a), op, 0xbc]]], [], op !== 0x8c);
for (const [op, name] of [[0x92, "add"], [0x93, "sub"], [0x94, "mul"], [0x95, "div"], [0x98, "copysign"], [0x5d, "lt"]]) for (const a of reals) for (const b of reals) test(`f32.${name} ${a.toString(16)} ${b.toString(16)}`, [[[], [], [...f32(a), ...f32(b), op, ...(op === 0x5d ? [] : [0xbc])]]], [], op < 0x98 && op > 0x90);
const I32 = 0x7f, F32 = 0x7d, get = n => [0x20, ...U(n)], set = n => [0x21, ...U(n)], tee = n => [0x22, ...U(n)], br = n => [0x0c, n], br_if = n => [0x0d, n];
const block = (...c) => [2, 0x40, ...c.flat(), 0x0b], loop = (...c) => [3, 0x40, ...c.flat(), 0x0b], when = (a, b) => [4, 0x40, ...a.flat(), ...(b ? [5, ...b.flat()] : []), 0x0b];
const load = o => [0x28, 2, ...U(o)], loadf = o => [0x2a, 2, ...U(o)], store = o => [0x38, 2, ...U(o)], add = [0x6a];
// 0 + 1 + .. + (n - 1) in a loop, as the generator writes one.
const sum = [[I32], [[2, I32]], [...block(loop(get(1), get(0), [0x49, 0x45], br_if(1), get(2), get(1), add, set(2), get(1), i32(1), add, set(1), br(0))), ...get(2)]];
for (const n of [0, 1, 7]) test(`a loop, ${n} times`, [sum], [n]);
for (const n of [0, 1, 2]) test(`if and else ${n}`, [[[I32], [[1, I32]], [...get(0), ...when([i32(10), set(1)], [i32(20), set(1)]), ...get(1)]]], [n]);
for (const n of [0, 1]) test(`if without else ${n}`, [[[I32], [[1, I32]], [...get(0), ...when([i32(10), set(1)]), ...get(1)]]], [n]);
for (const n of [0, 1, 2, 3]) test(`jumps out of ${n} blocks`, [[[I32], [[1, I32]], [...block(block(block(get(0), [0x45], br_if(0), get(0), i32(1), [0x6b, 0x45], br_if(1), get(0), i32(2), [0x6b, 0x45], br_if(2), i32(100), set(1)), get(1), i32(1000), add, set(1)), get(1), i32(7), add, set(1)), ...get(1)]]], [n]);
test("a value stays below a block", [[[], [[1, I32]], [...i32(5), ...block(i32(6), set(0), br(0)), ...get(0), ...add]]]);
test("a value stays below a loop", [[[], [[1, I32]], [...i32(5), ...loop(get(0), i32(1), add, tee(0), i32(3), [0x49], br_if(0)), ...get(0), ...add]]]);
test("a return out of a loop", [[[], [[1, I32]], [...block(loop(get(0), i32(1), add, tee(0), i32(4), [0x6b, 0x45], ...[when([get(0), [0x0f]])], br(0))), 0x00]]]);
test("the arguments' order in a call", [[[I32, I32], [], [...get(0), ...get(1), 0x6b]], [[], [], [...i32(9), ...i32(50), ...i32(8), 0x10, 0, ...add]]]);
test("a callee has its own locals", [[[I32], [[1, I32]], [...get(1), ...get(0), ...add, ...tee(1)]], [[], [[1, I32]], [...i32(3), ...set(0), ...i32(4), 0x10, 0, ...i32(5), 0x10, 0, ...add, ...get(0), ...add]]]);
test("a return in a callee", [[[I32], [], [...block(block(get(0), [0x0f]))
, 0x00]], [[], [], [...i32(4), 0x10, 0, ...i32(2), ...add]]]);
test("globals", [[[], [], [...[0x23, 0], ...i32(272), 0x6b, ...[0x24, 0], ...[0x23, 0], ...[0x23, 1], ...add]]], [], false, [[1, 1048576], [0, 3]]);
for (const a of [0, 1, 3, 57, 60, 65532, 65533, 65536, 0xffffffff]) { test(`load at ${a}`, [[[I32], [], [...get(0), ...load(0)]]], [a]); test(`load at ${a} + 5`, [[[I32], [], [...get(0), ...loadf(5), 0xbc]]], [a]); test(`store at ${a}`, [[[I32], [], [...get(0), ...f32(0xc1234567), ...store(0), ...i32(1)]]], [a]); test(`store at ${a} + 3`, [[[I32], [], [...get(0), ...f32(0x7f812345), ...store(3), ...i32(2)]]], [a]); }
test("a store, then loads around it", [[[], [], [...i32(6), ...f32(0xc1234567), ...store(0), ...i32(4), ...load(0), ...i32(7), ...load(0), ...add]]]);
// Four floats: written to memory, loaded as one value, and looked at lane by lane.
const V128 = 0x7b, simd = (k, ...l) => [0xfd, ...U(k), ...l], loadv = o => simd(0, 2, ...U(o)), storev = o => simd(11, 2, ...U(o)), lane = k => [...simd(31, k), 0xbc];
for (const a of reals) for (const k of [0, 1, 2, 3]) test(`splat ${a.toString(16)}, lane ${k}`, [[[], [], [...f32(a), ...simd(19), ...lane(k)]]]);
for (const a of [0, 1, 16, 47, 48, 65519, 65520, 65521, 65536, 0xffffffff]) for (const k of [0, 1, 2, 3]) { test(`v128.load at ${a}, lane ${k}`, [[[I32], [], [...get(0), ...loadv(0), ...lane(k)]]], [a]); test(`v128.load at ${a} + 16, lane ${k}`, [[[I32], [], [...get(0), ...loadv(16), ...lane(k)]]], [a]); }
for (const a of [0, 1, 3, 48, 60, 65519, 65520, 65521, 0xffffffff]) { test(`v128.store at ${a}`, [[[I32], [], [...get(0), ...i32(20), ...loadv(1), ...storev(0), ...i32(1)]]], [a]); test(`v128.store at ${a} + 16`, [[[I32], [], [...get(0), ...i32(20), ...loadv(1), ...storev(16), ...i32(1)]]], [a]); }
for (const [op, name] of [[228, "add"], [230, "mul"]]) for (let j = 0; j < reals.length; j++) for (const d of [0, 1, 5, 12]) for (const k of [0, 1, 2, 3]) {
  const at = n => reals[n % reals.length], put = (o, x) => [...i32(o), ...f32(x), ...store(0)];
  test(`f32x4.${name}, floats ${j} and ${j + d} on, lane ${k}`, [[[], [], [...[0, 1, 2, 3].flatMap(n => [...put(4 * n, at(j + n)), ...put(16 + 4 * n, at(j + d + 3 * n))]), ...i32(0), ...loadv(0), ...i32(0), ...loadv(16), ...simd(op), ...lane(k)]]], [], true);
}
test("a local of four floats is 0", [[[], [[1, V128]], [...get(0), ...lane(3), ...i32(7), ...add]]]);
test("a local keeps four floats", [[[], [[1, I32], [1, V128]], [...i32(8), ...loadv(0), ...tee(1), ...lane(1), ...get(1), ...lane(2), ...add]]]);
test("unreachable", [[[], [], [0x00]]]);
fs.writeFileSync(process.argv[2], JSON.stringify(list)); console.log(list.length + " tests, " + list.filter(t => t.says[0] === 0).length + " of them trap");
