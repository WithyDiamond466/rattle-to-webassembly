// make-memory.mjs FOLDER SEED PROGRAMS: random programs with floats, arrays, structs, enums, references, slices, statics and vectors.
// Writes lib.rt, main.rt (the same with a native main), calls.txt and calls.json, as make.mjs does. Seeds above 100 leave out the fixed part, which has every operation once. Every result is a u64 made of all bits.
// A program never makes a NaN or leaves an array, since that is undefined, but where one does the interpreter says so.
import fs from "node:fs";
const [dir, seedArg = "1", programs = "40"] = process.argv.slice(2);
let seed = (BigInt(seedArg) + 77n) * 0x9E3779B97F4A7C15n & (1n << 64n) - 1n || 1n;
const next = () => { seed ^= seed << 13n & (1n << 64n) - 1n; seed ^= seed >> 7n; seed ^= seed << 17n & (1n << 64n) - 1n; return seed; };
const below = (n) => Number(next() % BigInt(n)), pick = (list) => list[below(list.length)];
const INTS = ["u8", "i8", "u16", "i16", "u32", "i32", "u64", "i64"], FLOATS = ["f32", "f64"], SCALARS = [...INTS, ...FLOATS, "bool"];
const width = (t) => +t.slice(1), signed = (t) => t[0] === "i", isInt = (t) => INTS.includes(t), isFloat = (t) => FLOATS.includes(t);
const number = (t) => { const w = width(t), s = t[0] === "i", v = pick([0n, 1n, 3n, 100n, (1n << BigInt(w - 1)) - 1n, next() & (1n << BigInt(w - 1)) - 1n]); return s && below(2) ? `(-${v}${t})` : `${v}${t}`; };
const literal = (t) => t === "bool" ? pick(["true", "false"]) : isFloat(t) ? pick(["0.0", "1.0", "0.5", "(-2.25)", "3.0e3", "(-1.0e-3)", "7.75", "0.1"]).replace(/([\d.e-]+)/, `$1${t}`).replace(/^\((-[^)]*)\)$/, "($1)") : number(t);

// Types: scalars, arrays, structs and enums, and vectors of 16 bytes.
const LANES = { i8x16: ["i8", 16], u16x8: ["u16", 8], i64x2: ["i64", 2], u64x2: ["u64", 2] };
const VECTORS = { f32x4: ["f32", 4], f64x2: ["f64", 2], i32x4: ["i32", 4], u32x4: ["u32", 4], i16x8: ["i16", 8], u8x16: ["u8", 16] };
const structs = [], enums = [];
const isArray = (t) => typeof t === "object" && t.of, name = (t) => typeof t === "string" ? t : t.of ? `[${name(t.of)}; ${t.len}]` : t.name;
const small = () => below(4) ? pick(SCALARS) : below(3) ? { of: pick(SCALARS), len: 1 + below(5) } : pick(Object.keys(VECTORS));
for (let i = 0; i < 5; i++) {
  const fields = Array.from({ length: 1 + below(5) }, () => structs.length && below(4) === 0 ? pick(structs) : small());
  structs.push({ name: `S${i}`, fields });
}
for (let i = 0; i < 4; i++) enums.push({ name: `E${i}`, variants: Array.from({ length: 2 + below(3) }, () => Array.from({ length: below(3) }, () => below(5) ? pick(SCALARS) : pick(structs))) });
// These say which variant they are in bits that their fields never use.
enums.push({ name: "E4", variants: [["bool"], [], []] }); enums.push({ name: "E5", variants: [[], [enums[4]], [], []] });
const ALL = () => { const k = below(10); return k < 4 ? pick(SCALARS) : k < 6 ? { of: below(4) ? pick(SCALARS) : pick(structs), len: pick([2, 3, 4, 7, 16, 40]) } : k < 8 ? pick(structs) : k < 9 ? pick(enums) : pick(Object.keys(VECTORS)); };

const source = [], calls = [], made = [];
source.push("use std::simd::prelude::*;", "use std::simd::StdFloat;", `use std::simd::{${Object.keys({ ...VECTORS, ...LANES }).join(", ")}};`, "use std::simd::{Select};");
for (const s of structs) source.push(`#[derive(Clone, Copy)]\npub struct ${s.name} {\n${s.fields.map((f, i) => `    f${i}: ${name(f)},`).join("\n")}\n}`);
for (const e of enums) source.push(`#[derive(Clone, Copy)]\npub enum ${e.name} {\n${e.variants.map((v, i) => `    V${i}${v.length ? `(${v.map(name).join(", ")})` : ""},`).join("\n")}\n}`);

// `mix` puts every bit of a value into the sum.
const scalarBits = (t, e) => t === "bool" ? `(${e}) as u64` : t === "f32" ? `(${e}).to_bits() as u64` : t === "f64" ? `(${e}).to_bits()` : `(${e}) as u64`;
const mix = (t, e, depth = 0) => {
  if (VECTORS[t] || LANES[t]) { const [lane, n] = VECTORS[t] ?? LANES[t]; return `{ let l = ${e}.to_array(); ${Array.from({ length: n }, (_, i) => `h = h.wrapping_mul(31).wrapping_add(${scalarBits(lane, `l[${i}]`)});`).join(" ")} }`; }
  if (typeof t === "string") return `h = h.wrapping_mul(31).wrapping_add(${scalarBits(t, e)});`;
  if (t.of) return `{ let mut i${depth} = 0usize; while i${depth} < ${t.len} { ${mix(t.of, `${e}[i${depth}]`, depth + 1)} i${depth} += 1; } }`;
  return `h = mix_${t.name}(h, &${e});`;
};
for (const s of structs) source.push(`fn mix_${s.name}(start: u64, it: &${s.name}) -> u64 {\n    let mut h = start;\n${s.fields.map((f, i) => "    " + mix(f, `it.f${i}`)).join("\n")}\n    h\n}`);
for (const e of enums) source.push(`fn mix_${e.name}(start: u64, it: &${e.name}) -> u64 {\n    let mut h = start;\n    match it {\n${e.variants.map((v, i) => `        ${e.name}::V${i}${v.length ? `(${v.map((_, j) => `x${j}`).join(", ")})` : ""} => { h = h.wrapping_mul(31).wrapping_add(${i}); ${v.map((t, j) => mix(t, typeof t === "string" ? `(*x${j})` : `*x${j}`)).join(" ")} }`).join("\n")}\n    }\n    h\n}`);
const table = { of: pick(["u16", "i32", "f32", "u8"]), len: 16 };
source.push(`static TABLE: ${name(table)} = [${Array.from({ length: 16 }, () => literal(table.of)).join(", ")}];`);
// Slices and references that other functions change.
for (const t of ["f32", "i32", "u8", "f64"]) {
  const step = isFloat(t) ? "s[i] * 0.5 + by" : "s[i].wrapping_mul(3).wrapping_add(by)";
  source.push(`fn change_${t}(s: &mut [${t}], by: ${t}) -> usize {\n    let mut i = 0usize;\n    while i < s.len() {\n        s[i] = ${step};\n        i += 1;\n    }\n    i\n}`);
  source.push(`fn shift_${t}(s: &mut [${t}], by: usize) {\n    let n = s.len();\n    let mut i = 0usize;\n    while i < n {\n        let j = (i + by) % n;\n        let old = s[i];\n        s[i] = s[j];\n        s[j] = old;\n        i += 1;\n    }\n}`);
}

/// Every place of a scalar type that a value has, as an expression that can be set.
const places = (t, e, out = []) => {
  if (typeof t === "string") out.push({ t, e }); else if (t.of) { places(t.of, `${e}[INDEX${t.len}]`, out); } else if (t.fields) t.fields.forEach((f, i) => places(f, `${e}.f${i}`, out));
  return out;
};
const maker = (params) => {
  const vars = [...params]; let id = 0;
  const filled = (e, depth) => e.replace(/INDEX(\d+)/g, (_, n) => depth <= 0 || below(2) ? String(below(+n)) : `((${expression("u32", depth - 1)}) % ${n}) as usize`);
  const reads = (t, depth) => vars.flatMap((v) => places(v.t, v.n)).filter((p) => p.t === t).map((p) => p.e);
  const value = (t, depth) => {
    const own = vars.filter((v) => name(v.t) === name(t)); if (own.length && below(3) === 0) return pick(own).n;
    if (VECTORS[t]) return vector(t, depth);
    if (typeof t === "string") return expression(t, depth);
    if (t.of) return typeof t.of === "string" && !VECTORS[t.of] && below(2) || t.len > 8 ? `[${value(t.of, depth - 1)}; ${t.len}]` : `[${Array.from({ length: t.len }, () => value(t.of, depth - 1)).join(", ")}]`;
    if (t.fields) return `${t.name} { ${t.fields.map((f, i) => `f${i}: ${value(f, depth - 1)}`).join(", ")} }`;
    const i = below(t.variants.length), v = t.variants[i]; return `${t.name}::V${i}${v.length ? `(${v.map((f) => value(f, depth - 1)).join(", ")})` : ""}`;
  };
  const vector = (t, depth) => {
    const [lane, n] = VECTORS[t], own = reads(t, depth), v = () => vector(t, depth - 1);
    if (depth <= 0) return own.length && below(3) ? filled(pick(own), depth) : below(2) ? `${t}::splat(${expression(lane, 0)})` : `${t}::from_array([${Array.from({ length: n }, () => literal(lane)).join(", ")}])`;
    const cmp = () => `(${v()}).${pick(["simd_lt", "simd_le", "simd_eq", "simd_ne", "simd_gt", "simd_ge"])}(${v()})`;
    switch (below(9)) {
      case 0: case 1: return `(${v()} ${pick(lane === "u8" ? ["+", "-"] : ["+", "-", "*"])} ${v()})`;
      case 2: return `${cmp()}.select(${v()}, ${v()})`;
      case 3: return isFloat(lane) ? `(${v()}).${pick(["simd_min", "simd_max"])}(${v()})` : `(${v()} ${pick(["&", "|", "^"])} ${v()})`;
      case 4: return isFloat(lane) ? `(${v()}).abs()${pick(["", ".sqrt()", ".floor()", ".trunc()", ".ceil()"])}` : `(${v()} ${pick(["<<", ">>"])} ${t}::splat(${below(width(lane))}))`;
      case 5: return `(${v()}).interleave(${v()}).${below(2)}`;
      case 6: return `(${v()}).reverse()`;
      case 7: return `${t}::from_array([${Array.from({ length: n }, () => expression(lane, depth - 1)).join(", ")}])`;
      default: return own.length ? filled(pick(own), depth) : v();
    }
  };
  const expression = (t, depth) => {
    const own = reads(t, depth); if (own.length && below(3) === 0) return filled(pick(own), depth);
    if (depth <= 0) return literal(t);
    const sub = (u = t) => expression(u, depth - 1);
    if (t === "bool") { const u = pick([...INTS, ...FLOATS]); return below(4) ? `((${sub(u)}) ${pick(["==", "!=", "<", "<=", ">", ">="])} (${sub(u)}))` : below(2) ? `(${sub()} ${pick(["&", "|", "^"])} ${sub()})` : `(!${sub()})`; }
    if (isFloat(t)) switch (below(11)) {
      case 0: case 1: case 2: return `(${sub()} ${pick(["+", "-", "*"])} ${sub()})`;
      case 3: return `(${sub()} / ((${sub()}).abs() + 1.0))`;
      case 4: return `(${sub()}).abs()${pick(["", ".sqrt()", ".floor()", ".ceil()", ".trunc()"])}`;
      case 5: return `(${sub()}).${pick(["min", "max"])}(${sub()})`;
      case 6: { const u = pick(INTS); return `((${sub(u)}) as ${t})`; }
      case 7: return `((${sub(t === "f32" ? "f64" : "f32")}) as ${t})`;
      case 8: return `(-${sub()})`;
      case 9: return `(${sub()} % ${pick(["1.0", "0.75", "3.0"])})`;
      default: { const v = pick(t === "f32" ? ["f32x4"] : ["f64x2"]); return below(2) ? `(${vector(v, depth - 1)}).reduce_sum()` : `(${vector(v, depth - 1)}).to_array()[${below(VECTORS[v][1])}]`; }
    }
    switch (below(10)) {
      case 0: case 1: return `(${sub()}).${pick(["wrapping_add", "wrapping_sub", "wrapping_mul"])}(${sub()})`;
      case 2: return `(${sub()} ${pick(["&", "|", "^"])} ${sub()})`;
      case 3: return `(${sub()}).${pick(["wrapping_shl", "wrapping_shr"])}(${sub("u32")})`;
      case 4: { const u = pick(FLOATS); return `((${sub(u)}) as ${t})`; }
      case 5: { const u = pick(INTS); return `((${sub(u)}) as ${t})`; }
      case 6: return `(if ${sub("bool")} { ${sub()} } else { ${sub()} })`;
      case 7: return table.of === t ? `TABLE[((${sub("u32")}) % 16) as usize]` : `(${sub()}).${pick(["min", "max"])}(${sub()})`;
      case 8: { const v = Object.keys(VECTORS).find((v) => VECTORS[v][0] === t); return v ? `(${vector(v, depth - 1)}).to_array()[${below(VECTORS[v][1])}]` : `(${sub()}).wrapping_neg()`; }
      default: return `(${sub()}).${pick(["count_ones", "leading_zeros", "trailing_zeros"])}() as ${t}`;
    }
  };
  return { vars, value, expression, filled, fresh: (p) => `${p}${id++}` };
};

// Every operation on every kind of vector, and a few things that random programs seldom do.
const EDGES = [0n, (1n << 64n) - 1n, 0x8000000080008080n, 0x7FFFFFFF7FFF7F7Fn, 0x0123456789ABCDEFn, 1n, next(), next()];
const fixed = (n, params, body, argLists) => { if (+seedArg > 100) return; source.push(`pub fn ${n}(${params.map((t, i) => `a${i}: ${t}`).join(", ")}) -> u64 {\n    let mut h = 1u64;\n    ${body}\n    h\n}`); for (const args of argLists) calls.push({ name: n, params, result: "u64", args: args.map(String) }); };
const pairs = EDGES.flatMap((a, i) => [EDGES[i], EDGES[(i + 1) % 8], EDGES[(i + 3) % 8]].map((b) => [a, b]));
for (const [v, [lane, n]] of Object.entries({ ...VECTORS, ...LANES })) {
  const w = width(lane), own = isFloat(lane) ? (i) => `((x.rotate_left(${i * 13}) as i16) as ${lane}) / 16.0` : (i) => `x.rotate_left(${(i * w) % 64 + (i * w >= 64 ? 5 : 0)}) as ${lane}`;
  source.push(`fn make_${v}(x: u64) -> ${v} {\n    ${v}::from_array([${Array.from({ length: n }, (_, i) => own(i)).join(", ")}])\n}`);
  const two = (id, e, t = v) => fixed(`${v}_${id}`, ["u64", "u64"], `let (a, b) = (make_${v}(a0), make_${v}(a1)); let r = ${e}; ${mix(t, "r")}`, pairs);
  for (const [id, op] of [["add", "+"], ["sub", "-"], ["mul", "*"]]) two(id, `a ${op} b`);
  for (const id of ["min", "max"]) two(id, `a.simd_${id}(b)`);
  for (const id of ["eq", "ne", "lt", "le", "gt", "ge"]) two(id, `a.simd_${id}(b).select(a, b)`);
  two("mask", "a.simd_lt(b).to_bitmask()", "u64"); two("any", "(a.simd_lt(b).any() as u64) + 2 * (a.simd_le(b).all() as u64)", "u64");
  two("not_mask", "(!a.simd_lt(b)).select(a, b)"); two("splat", `a + ${v}::splat(b.to_array()[${n - 1}])`);
  two("reverse", "a.reverse()"); two("weave0", "a.interleave(b).0"); two("weave1", "a.interleave(b).1"); two("unweave", "a.deinterleave(b).1");
  fixed(`${v}_lane`, ["u64", "u32"], `let a = make_${v}(a0); let r = a[(a1 % ${n}) as usize]; ${mix(lane, "r")} let mut b = a; b[(a1 % ${n}) as usize] = a[0]; ${mix(v, "b")}`, EDGES.map((a, i) => [a, i]));
  if (isFloat(lane)) { two("div", `a / (b.abs() + ${v}::splat(1.0))`); two("neg", "-a"); for (const id of ["sqrt", "floor", "ceil", "trunc", "round"]) two(id, `a.abs().${id}()`); two("sum", "a.reduce_sum()", lane); two("nan", "(a / b).is_nan().select(a, b)"); }
  else {
    if (signed(lane)) { two("neg", "-a"); two("abs", "a.abs()"); }
    for (const id of ["and:&", "or:|", "xor:^"]) two(id.split(":")[0], `a ${id.split(":")[1]} b`); two("not", "!a");
    if (w < 32) for (const id of ["saturating_add", "saturating_sub"]) two(id, `a.${id}(b)`);
    for (const by of [0, 1, w - 1]) { two(`shl${by}`, `a << ${v}::splat(${by})`); two(`shr${by}`, `a >> ${v}::splat(${by})`); }
    two("sum", "a.reduce_sum()", lane);
  }
}
for (const [v, to] of [["i32x4", "f32"], ["u32x4", "f32"], ["f32x4", "i32"], ["f32x4", "u32"], ["i32x4", "u32"], ["i16x8", "u16"], ["u64x2", "i64"]]) fixed(`${v}_as_${to}`, ["u64"], `let r = make_${v}(a0).cast::<${to}>(); ${mix(Object.keys({ ...VECTORS, ...LANES }).find((x) => x.startsWith(to + "x")), "r")}`, EDGES.map((a) => [a]));
fixed("look_up", ["u64", "u64"], `let r = make_u8x16(a0).swizzle_dyn(make_u8x16(a1)); ${mix("u8x16", "r")}`, pairs);
const f32bits = (v) => new Uint32Array(new Float32Array([v]).buffer)[0], f64bits = (v) => new BigUint64Array(new Float64Array([v]).buffer)[0];
const FLOAT_EDGES = [0, -0, 1, -1, -3, 2.5, -2.5, 0.1, -7e5, 1e30, -1e30, 1e-40, -1e-45, 3.4e38, 5e9, -5e9, 1e19, 255.5, -129];
for (const [t, bits] of [["f32", f32bits], ["f64", f64bits]]) {
  const one = FLOAT_EDGES.map((v) => [bits(v)]), both = FLOAT_EDGES.flatMap((a) => FLOAT_EDGES.filter((b) => Math.fround(b)).map((b) => [bits(a), bits(b)]));
  fixed(`${t}_rem_one`, [t], mix(t, "(a0 % 1.0)"), one); fixed(`${t}_rem`, [t, t], mix(t, "(a0 % a1)"), both); fixed(`${t}_div`, [t, t], mix(t, "(a0 / a1)"), both);
  for (const op of ["add:a0 + a1", "sub:a0 - a1", "mul:a0 * a1", "min:a0.min(a1)", "max:a0.max(a1)", "copysign:a0.copysign(a1)"]) fixed(`${t}_${op.split(":")[0]}`, [t, t], mix(t, `(${op.split(":")[1]})`), both);
  for (const op of ["lt:<", "le:<=", "gt:>", "ge:>=", "eq:==", "ne:!="]) fixed(`${t}_${op.split(":")[0]}`, [t, t], mix("bool", `a0 ${op.split(":")[1]} a1`), both);
  for (const op of ["floor", "ceil", "trunc", "round", "round_ties_even", "abs"]) fixed(`${t}_${op}`, [t], mix(t, `a0.${op}()`), one);
  fixed(`${t}_sqrt`, [t], mix(t, "a0.abs().sqrt()"), one); fixed(`${t}_neg`, [t], mix(t, "(-a0)"), one);
  for (const u of INTS) { fixed(`${t}_as_${u}`, [t], mix(u, `a0 as ${u}`), one); fixed(`${u}_as_${t}`, [u], mix(t, `(a0 as ${t})`), EDGES.map((v) => [v & (1n << BigInt(width(u))) - 1n])); }
}
fixed("f32_as_f64", ["f32"], mix("f64", "(a0 as f64)"), FLOAT_EDGES.map((v) => [f32bits(v)])); fixed("f64_as_f32", ["f64"], mix("f32", "(a0 as f32)"), FLOAT_EDGES.map((v) => [f64bits(v)]));
for (const t of INTS) {
  const w = width(t), edge = EDGES.map((v) => v & (1n << BigInt(w)) - 1n), both = edge.flatMap((a) => edge.map((b) => [a, b]));
  for (const op of ["rotate_left", "rotate_right"]) fixed(`${t}_${op}`, [t, "u32"], mix(t, `a0.${op}(a1)`), edge.flatMap((a) => [0, 1, 7, w - 1].map((b) => [a, b])));
  for (const op of ["min", "max", "saturating_add", "saturating_sub", "saturating_mul"]) fixed(`${t}_${op}`, [t, t], mix(t, `a0.${op}(a1)`), both);
  for (const op of ["add", "sub", "mul"]) fixed(`${t}_overflowing_${op}`, [t, t], `let r = a0.overflowing_${op}(a1); ${mix(t, "r.0")} ${mix("bool", "r.1")}`, both);
  for (const op of ["swap_bytes", "reverse_bits"]) fixed(`${t}_${op}`, [t], mix(t, `a0.${op}()`), edge.map((a) => [a]));
  if (t[0] === "i") fixed(`${t}_wrapping_abs`, [t], mix(t, "a0.wrapping_abs()"), edge.map((a) => [a]));
}
source.push("static FILL: [i32; 12] = [-7; 12];", "static PAIRS: [(u8, i32); 3] = [(1, -5), (200, 7), (3, 1000000)];", `static WORDS: [&[u16]; 2] = [&[1, 2, 3], &[500, 600]];`, "static mut COUNT: u32 = 5;");
fixed("statics", ["u32"], `h = h.wrapping_mul(31).wrapping_add(FILL[(a0 % 12) as usize] as u64); let p = PAIRS[(a0 % 3) as usize]; h = h.wrapping_mul(31).wrapping_add(p.0 as u64); h = h.wrapping_mul(31).wrapping_add(p.1 as u64); let w = WORDS[(a0 % 2) as usize]; h = h.wrapping_add(w[(a0 as usize) % w.len()] as u64);`, [[0], [1], [5], [11], [100]]);
source.push("use std::simd::{f32x8, i32x8, u8x32};");
fixed("long_floats", ["f32", "u32"], `let a = f32x8::from_array([a0, 1.0, 2.5, -3.0, 4.0, 5.5, -6.0, 7.0]); let b = a * f32x8::splat(2.0) + f32x8::splat(a1 as u8 as f32); let c = a.simd_lt(f32x8::splat(1.5)).select(a, b); for x in c.to_array() { ${mix("f32", "x")} } ${mix("f32", "c.reduce_sum()")} ${mix("f32", "c[6]")}`, [[f32bits(1), 3], [f32bits(-2.5), 200], [f32bits(9), 0]]);
fixed("long_integers", ["i32", "u8"], `let a = i32x8::from_array([a0, 1, -2, 3, 4, -5, 6, 70000]); let b = (a ^ i32x8::splat(77)) - (a >> i32x8::splat(1)); ${mix("i32", "b.reduce_sum()")} ${mix("i32", "b[1]")} let mut d = [a1; 32]; d[17] = 9; d[31] = a1 ^ 1; let e = u8x32::from_array(d); let m = e.simd_eq(u8x32::splat(a1)); ${mix("u64", "m.to_bitmask()")} for x in (e + u8x32::splat(250)).to_array() { ${mix("u8", "x")} }`, [[5, 9], [0xFFFFFFF0, 255], [123456, 0]]);
source.push(`#[inline(never)]\nfn wide_from_memory(s: &[u8; 64]) -> std::simd::Simd<u8, 64> {\n    std::simd::Simd::from_array(*s)\n}`);
fixed("wide_from_memory_too", ["u8"], `let mut s = [a0; 64]; let mut i = 0usize; while i < 64 { s[i] = (i as u8).wrapping_mul(a0); i += 1; } for b in wide_from_memory(&s).to_array() { ${mix("u8", "b")} }`, [[5], [255], [1]]);
source.push(`#[inline(never)]\nfn from_memory(s: &[u8; 32], by: &[f32; 8]) -> (u8x32, f32x8) {\n    (u8x32::from_array(*s), f32x8::from_array(*by))\n}`);
fixed("long_from_memory", ["u8", "f32"], `let mut s = [a0; 32]; let mut f = [a1; 8]; let mut i = 0usize; while i < 32 { s[i] = (i as u8).wrapping_mul(a0); f[i / 4] = i as f32; i += 1; } let (x, y) = from_memory(&s, &f); for b in x.to_array() { ${mix("u8", "b")} } for b in y.to_array() { ${mix("f32", "b")} }`, [[5, f32bits(1)], [255, f32bits(3)], [1, 0]]);
source.push(`fn find(s: &[f32], by: f32) -> Option<&f32> {\n    let mut i = 0usize;\n    while i < s.len() {\n        if s[i] > by {\n            return Some(&s[i]);\n        }\n        i += 1;\n    }\n    None\n}`);
fixed("option", ["f32"], `let s = [1.0f32, 5.0, 9.5, 20.0]; match find(&s, a0) { Some(it) => { ${mix("f32", "(*it)")} } None => { h = 77; } }`, FLOAT_EDGES.map((v) => [f32bits(v)]));
source.push(`#[inline(never)]\nfn late(s: &mut [f32; 8], by: f32) -> f32x4 {\n    let x = [s[0], s[1], s[2], s[3]];\n    s[1] = by;\n    f32x4::from_array(x)\n}`);
fixed("late_vector", ["f32"], `let mut s = [1.0f32, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, a0]; let r = late(&mut s, a0); ${mix("f32x4", "r")} ${mix("f32", "s[1]")}`, FLOAT_EDGES.map((v) => [f32bits(v)]));
fixed("deep", ["u32"], `h = down(a0 % 50, [a0 as u8; 100]);`, [[0], [3], [49], [1234567]]);
source.push(`fn down(n: u32, s: [u8; 100]) -> u64 {\n    let mut own = s;\n    own[(n as usize) % 100] = n as u8;\n    if n == 0 {\n        return own[7] as u64;\n    }\n    down(n - 1, own).wrapping_mul(31).wrapping_add(own[(n as usize) % 100] as u64)\n}`);

for (let p = 0; p < +programs; p++) {
  const isHelper = p % 3 === 0, params = Array.from({ length: 1 + below(3) }, (_, i) => ({ n: `a${i}`, t: isHelper ? ALL() : pick(SCALARS), fixed: true }));
  // A helper takes and gives whole values. The others are called from outside.
  const result = isHelper ? ALL() : "u64", m = maker(params); let out = "", indent = "    "; const line = (s) => { out += indent + s + "\n"; };
  const open = () => m.vars.filter((v) => !v.fixed);
  for (let i = 0; i < 5; i++) { const t = ALL(), n = m.fresh("v"); line(`let mut ${n}: ${name(t)} = ${m.value(t, 2)};`); m.vars.push({ n, t }); }
  const block = (depth, budget) => {
    for (let count = 2 + below(4); count; count--) {
      const kind = below(depth ? 12 : 8), target = pick(open());
      if (kind < 3) { const list = places(target.t, target.n); if (list.length) { const it = pick(list); line(`${m.filled(it.e, 2)} = ${VECTORS[it.t] ? m.value(it.t, 2) : m.expression(it.t, 3)};`); } else line(`${target.n} = ${m.value(target.t, 2)};`); }
      else if (kind === 3) line(`${target.n} = ${m.value(target.t, 2)};`);
      else if (kind === 4 && made.length && budget < 10) {
        const f = pick(made), n = m.fresh("v"); line(`let mut ${n}: ${name(f.result)} = ${f.name}(${f.params.map((q) => m.value(q.t, 1)).join(", ")});`);
        const same = open().filter((v) => name(v.t) === name(f.result)); if (same.length) line(`${pick(same).n} = ${n};`); else line(`{ let mut h = seen; ${mix(f.result, n)} seen = h; }`);
      } else if (kind === 5) {
        const list = open().filter((v) => isArray(v.t) && ["f32", "i32", "u8", "f64"].includes(v.t.of)); if (!list.length) continue;
        const v = pick(list), from = below(v.t.len), part = below(2) ? `&mut ${v.n}` : `&mut ${v.n}[${from}..${from + 1 + below(v.t.len - from)}]`;
        line(below(2) ? `{ let by = ${m.expression(v.t.of, 1)}; seen = seen.wrapping_add(change_${v.t.of}(${part}, by) as u64); }` : `shift_${v.t.of}(${part}, ${1 + below(5)});`);
      } else if (kind === 6) {
        const list = open().filter((v) => v.t.variants); if (!list.length) continue;
        const v = pick(list); line(`match ${v.n} {`);
        v.t.variants.forEach((fields, i) => { const n = m.vars.length, own = fields.map((f) => ({ n: m.fresh("x"), t: f, fixed: true })); m.vars.push(...own); line(`    ${v.t.name}::V${i}${own.length ? `(${own.map((o) => o.n).join(", ")})` : ""} => {`); indent += "        "; const it = pick(open()); line(`${it.n} = ${m.value(it.t, 2)};`); indent = indent.slice(8); line("    }"); m.vars.length = n; });
        line("}");
      } else if (kind === 7) { const pair = open().filter((v) => isArray(v.t)); if (pair.length) { const v = pick(pair); line(`{ let copy = ${v.n}; ${v.n}[${below(v.t.len)}] = copy[${below(v.t.len)}]; }`); } }
      else if (kind > 7 && kind < 10) { line(`if ${m.expression("bool", 2)} {`); indent += "    "; block(depth - 1, budget); indent = indent.slice(4); if (below(2)) { line("} else {"); indent += "    "; block(depth - 1, budget); indent = indent.slice(4); } line("}"); }
      else if (kind > 9 && budget < 20) {
        const n = m.fresh("i"), trips = 2 + below(4); line(`let mut ${n}: u32 = 0;`); line(`while ${n} < ${trips} {`); indent += "    "; line(`${n} += 1;`);
        if (below(3) === 0) line(`if ${m.expression("bool", 1)} { ${pick(["break", "continue"])}; }`);
        const size = m.vars.length; m.vars.push({ n, t: "u32", fixed: true }); block(depth - 1, budget * trips); m.vars.length = size; indent = indent.slice(4); line("}");
      }
    }
  };
  out = `    let mut seen = 1u64;\n` + out; block(2, 1);
  if (isHelper) line(m.value(result, 1));
  else { line("let mut h = seen;"); for (const v of open()) line(mix(v.t, v.n)); line("h"); }
  const f = { name: `m${p}`, params, result };
  source.push(`${isHelper ? "" : "pub "}fn ${f.name}(${params.map((q) => `${q.n}: ${name(q.t)}`).join(", ")}) -> ${name(result)} {\n${isHelper ? out.replace("    let mut seen", "    let mut seen") : out}}`);
  if (isHelper) { made.push(f); continue; }
  const argument = (t) => { if (t === "bool") return String(below(2)); if (isFloat(t)) { const v = pick([0, 1, -1.5, 100.25, 1e-3, -7e5, 3.3]); const b = new DataView(new ArrayBuffer(8)); if (t === "f32") { b.setFloat32(0, v); return String(b.getUint32(0)); } b.setFloat64(0, v); return String(b.getBigUint64(0)); } return String(next() & (1n << BigInt(width(t))) - 1n); };
  for (let c = 0; c < 8; c++) calls.push({ name: f.name, params: params.map((q) => q.t), result: "u64", args: params.map((q) => argument(q.t)) });
}
fs.mkdirSync(dir, { recursive: true });
const head = '#![targets("x86_64-linux")]\n\n', text = source.join("\n\n") + "\n";
fs.writeFileSync(`${dir}/lib.rt`, head + text);
const given = (t, a) => t === "bool" ? (a === "1" ? "true" : "false") : t === "f32" ? `f32::from_bits(${a}u32)` : t === "f64" ? `f64::from_bits(${a}u64)` : t[0] === "i" ? `(${a}u${width(t)} as ${t})` : `${a}${t}`;
const prints = calls.map((c) => `    println!("{}", ${c.name}(${c.args.map((a, i) => given(c.params[i], a)).join(", ")}));`), parts = [];
for (let i = 0; i < prints.length; i += 100) parts.push(prints.slice(i, i + 100));
fs.writeFileSync(`${dir}/main.rt`, head + text + parts.map((q, i) => `\nfn part${i}() {\n${q.join("\n")}\n}\n`).join("") + `\nfn main() {\n${parts.map((_, i) => `    part${i}();`).join("\n")}\n}\n`);
fs.writeFileSync(`${dir}/calls.txt`, calls.map((c) => [c.name, ...c.args].join(" ")).join("\n") + "\n");
fs.writeFileSync(`${dir}/calls.json`, JSON.stringify(calls));
console.log(`${source.length} items, ${calls.length} calls`);
