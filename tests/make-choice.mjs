// make-choice.mjs FOLDER SEED PROGRAMS: random programs whose values are enums: with and without fields, in each other, in structs, arrays and
// vectors, with tags that are values which a field can't have, and with fields of several types in one place. Every result is a u64 made of all
// that is left at the end. The files are those of write.mjs.
import { INTS, chance, width, write } from "./write.mjs";
const [dir, seedArg = "1", programs = "24"] = process.argv.slice(2), { next, below, pick, times } = chance(seedArg, 40961);
const out = [`fn mix(h: &mut u64, x: u64) { *h = (*h ^ x).wrapping_mul(1099511628211).rotate_left(23); }
trait Read { fn read(&self, h: &mut u64); }
impl Read for bool { fn read(&self, h: &mut u64) { mix(h, *self as u64 + 2); } }
impl Read for char { fn read(&self, h: &mut u64) { mix(h, *self as u64); } }
impl Read for f32 { fn read(&self, h: &mut u64) { mix(h, self.to_bits() as u64); } }
impl Read for f64 { fn read(&self, h: &mut u64) { mix(h, self.to_bits()); } }
impl Read for u128 { fn read(&self, h: &mut u64) { mix(h, *self as u64); mix(h, (*self >> 64) as u64); } }
impl<T: Read> Read for Option<T> { fn read(&self, h: &mut u64) { match self { None => mix(h, 77), Some(x) => { mix(h, 78); x.read(h); } } } }
impl<T: Read> Read for Box<T> { fn read(&self, h: &mut u64) { (**self).read(h); } }
impl Read for std::cmp::Ordering { fn read(&self, h: &mut u64) { mix(h, *self as i8 as u64); } }
${INTS.map((t) => `impl Read for ${t} { fn read(&self, h: &mut u64) { mix(h, *self as u64); } }`).join("\n")}`];

// Types: a scalar's name, or a structure with its fields. Each later one may have earlier ones in it.
const SCALARS = [...INTS, ...INTS, "bool", "bool", "char", "f32", "f64", "f32", "f64", "u128", "std::cmp::Ordering"], made = [];
const typeOf = (deep) => {
  const k = below(12);
  if (k < 6 || !deep) return pick(SCALARS);
  if (k < 8 || !made.length) return `Option<${typeOf(deep - 1)}>`;
  return pick(made).name;
};
const KINDS = 14;
for (let i = 0; i < KINDS; i++) {
  const isEnum = i < 2 || below(4) > 0, count = isEnum ? 2 + below(5) : 1, few = below(3) === 0, some = [typeOf(1), typeOf(1)];
  const variants = times(count, () => times(isEnum && i === 0 ? 0 : isEnum ? pick([0, 1, 1, 1, 2, 2, 3]) : 1 + below(4), () => few ? pick(some) : typeOf(2)));
  made.push({ name: `T${i}`, isEnum, variants });
}
const find = (t) => made.find((m) => m.name === t), path = (m, v) => m.isEnum ? `${m.name}::V${v}` : m.name;
for (const m of made) {
  const tuple = (v) => v.length ? `(${v.join(", ")})` : "", arms = m.variants.map((v, i) => `${path(m, i)}${v.length ? `(${v.map((_, j) => `x${j}`).join(", ")})` : ""} => { mix(h, ${i + 1}); ${v.map((_, j) => `x${j}.read(h);`).join(" ")} }`);
  const repr = m.isEnum && below(5) === 0 ? `#[repr(${pick(["u8", "i16", "u32", "u64"])})]\n` : "";
  out.push(`${repr}#[derive(Clone, Copy, Drop, PartialEq)]\n${m.isEnum ? `enum ${m.name} { ${m.variants.map((v, i) => `V${i}${tuple(v)}`).join(", ")} }` : `struct ${m.name}${tuple(m.variants[0])};`}
impl Read for ${m.name} { fn read(&self, h: &mut u64) { match self { ${arms.join(" ")} } } }`);
}
// Makes a value of a type from numbers in scope: [name, type].
const int = (t, vars, depth = 1) => { const v = pick(vars); const own = v[1] === t ? v[0] : `(${v[0]} as ${t})`; return depth && below(2) ? `${own}.${pick(["wrapping_add", "wrapping_mul", "wrapping_sub"])}(${int(t, vars, depth - 1)})` : below(4) ? own : t[0] === "i" && below(2) ? `(-${below(100)}${t})` : `${below(120)}${t}`; };
const value = (t, vars) => {
  if (INTS.includes(t)) return int(t, vars);
  if (t === "bool") return `(${int("u32", vars)} % 3 == ${below(3)})`;
  if (t === "char") return pick([`((${int("u8", vars)} & 127) as char)`, "'€'", "'\\u{10FFFF}'"]);
  if (t === "f32" || t === "f64") return `(${int(pick(["i32", "u16"]), vars)} as ${t} * 0.25)`;
  if (t === "u128") return `((${int("u64", vars)} as u128) << 64 | ${int("u64", vars)} as u128)`;
  if (t === "std::cmp::Ordering") return `${int("i32", vars)}.cmp(&${int("i32", vars)})`;
  const inner = /^Option<(.*)>$/.exec(t);
  if (inner) return below(4) ? `Some(${value(inner[1], vars)})` : pick([`None::<${inner[1]}>`, `(if ${int("u32", vars)} % 2 == 0 { Some(${value(inner[1], vars)}) } else { None })`]);
  const m = find(t), one = () => { const i = below(m.variants.length), v = m.variants[i]; return `${path(m, i)}${v.length ? `(${v.map((it) => value(it, vars)).join(", ")})` : ""}`; };
  return m.isEnum && below(3) === 0 ? `(match ${int("u32", vars)} % 3 { 0 => ${one()}, 1 => ${one()}, _ => ${one()} })` : one();
};
// Statements that take a value apart, or change it in place. `n` is a place of that type.
const change = (t, n, vars) => {
  const inner = /^Option<(.*)>$/.exec(t);
  if (inner) return pick([`if let Some(x) = ${n}.as_mut() { *x = ${value(inner[1], vars)}; } else { ${n} = ${value(t, vars)}; }`, `${n}.take().read(&mut h);`, `${n}.replace(${value(inner[1], vars)}).read(&mut h);`, `mix(&mut h, ${n}.is_some() as u64);`, `${n}.unwrap_or(${value(inner[1], vars)}).read(&mut h);`, `${n} = ${n}.or(${value(t, vars)});`, `if let Some(x) = ${n} { x.read(&mut h); }`]);
  const m = find(t); if (!m) return `${n} = ${value(t, vars)};`;
  const arms = m.variants.map((v, i) => [v, i]).filter(([v]) => v.length && below(3)).map(([v, i]) => { const j = below(v.length); return `${path(m, i)}(${v.map((_, k) => k === j ? "x" : "_").join(", ")}) => { *x = ${value(v[j], vars)}; }`; });
  const all = arms.length === m.variants.length;
  return pick([`match &mut ${n} { ${arms.join(" ")} ${all ? "" : `_ => { ${n} = ${value(t, vars)}; }`} }`, `if ${n} == ${value(t, vars)} { mix(&mut h, 5); }`, `${n} = ${value(t, vars)};`, `{ let old = std::mem::replace(&mut ${n}, ${value(t, vars)}); old.read(&mut h); }`]);
};
// Functions that take and give such values, some of them never copied into their callers.
const FUNCTIONS = 8, FUNCTIONS_OF = [];
for (let i = 0; i < FUNCTIONS; i++) {
  const a = pick([...made.map((m) => m.name), typeOf(2)]), b = pick([...made.map((m) => m.name), typeOf(2)]), vars = [["n", "u32"]];
  out.push(`${below(3) ? "#[inline(never)]\n" : ""}fn f${i}(mut a: ${a}, n: u32) -> ${b} { let mut h = n as u64; ${change(a, "a", vars)} a.read(&mut h); let n = h as u32; ${below(2) ? `if n % 5 == 0 { return ${value(b, vars)}; } ` : ""}${value(b, vars)} }`);
  FUNCTIONS_OF.push([a, b]);
}
const calls = [];
for (let p = 0; p < +programs; p++) {
  const params = [["a", "u32"], ["b", "u64"], ["c", pick(INTS)]], lines = [], vars = [...params], held = [];
  for (let i = 0; i < 4; i++) { const t = pick([...made.map((m) => m.name), typeOf(2)]); held.push([`v${i}`, t]); lines.push(`let mut v${i}: ${t} = ${value(t, vars)};`); }
  const some = () => pick([
    () => { const [n, t] = pick(held); return change(t, n, vars); }, () => { const [n, t] = pick(held); return change(t, n, vars); },
    () => { const [n, t] = pick(held); return `if ${int("u32", vars)} % 2 == 0 { ${change(t, n, vars)} } else { ${change(t, n, vars)} }`; },
    () => { const [n, t] = pick(held); return `for i in 0..${2 + below(3)}u32 { ${change(t, n, [...vars, ["i", "u32"]])} if i as u64 == h % 4 { break; } ${n}.read(&mut h); }`; },
    () => { const i = below(FUNCTIONS), [a] = FUNCTIONS_OF[i]; return `f${i}(${value(a, vars)}, ${int("u32", vars)}).read(&mut h);`; },
    () => { const t = pick(made).name; return `{ let mut all: Vec<${t}> = vec![${times(1 + below(4), () => value(t, vars)).join(", ")}]; let i = ${int("u32", vars)} as usize % all.len(); ${change(t, "all[i]", vars)} all.push(${value(t, vars)}); let one = all[i]; all.reverse(); one.read(&mut h); for it in all.iter() { it.read(&mut h); } }`; },
    () => { const t = pick(made).name; return `{ let all = [${times(3, () => value(t, vars)).join(", ")}]; all[${int("u32", vars)} as usize % 3].read(&mut h); }`; },
    () => { const t = typeOf(1); return `{ let boxed: Option<Box<${t}>> = if ${int("u32", vars)} % 2 == 0 { Some(Box::new(${value(t, vars)})) } else { None }; boxed.read(&mut h); }`; },
    () => { const t = pick(made).name; return `{ let r: Result<${t}, u8> = if ${int("u32", vars)} % 3 == 0 { Err(${int("u8", vars)}) } else { Ok(${value(t, vars)}) }; match r { Ok(x) => x.read(&mut h), Err(e) => e.read(&mut h) } }`; },
    () => { const [n, t] = pick(held); return `{ let far = std::hint::black_box(&mut ${n}); let kept = *far; *far = ${value(t, vars)}; kept.read(&mut h); }`; },
  ])();
  lines.push(...times(9, some));
  out.push(`pub fn m${p}(${params.map((v) => v.join(": ")).join(", ")}) -> u64 {\n    let mut h = 1u64;\n    ${lines.join("\n    ")}\n${held.map(([n]) => `    ${n}.read(&mut h);`).join("\n")}\n    h\n}`);
  for (let c = 0; c < 14; c++) calls.push({ name: `m${p}`, params: params.map((v) => v[1]), result: "u64", args: params.map((v) => String(pick([0n, 1n, 2n, 3n, next(), next(), next()]) & (1n << BigInt(width(v[1]))) - 1n)) });
}
write(dir, out.join("\n\n") + "\n", calls);
