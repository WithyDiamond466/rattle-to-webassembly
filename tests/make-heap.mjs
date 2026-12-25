// make-heap.mjs FOLDER SEED PROGRAMS: random programs with vectors, boxes, strings, `dyn`, function pointers, closures, lists, maps, shared values and drops.
// Writes lib.rt, main.rt (the same with a native main), calls.txt and calls.json, as make-memory.mjs does. Every result is a u64 made of all that is left at the end.
import fs from "node:fs";
const [dir, seedArg = "1", programs = "24"] = process.argv.slice(2);
let seed = (BigInt(seedArg) + 177n) * 0x9E3779B97F4A7C15n & (1n << 64n) - 1n || 1n;
const next = () => { seed ^= seed << 13n & (1n << 64n) - 1n; seed ^= seed >> 7n; seed ^= seed << 17n & (1n << 64n) - 1n; return seed; };
const below = (n) => Number((next() >> 11n) % BigInt(n)), pick = (list) => list[below(list.length)], times = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const INTS = ["u8", "i8", "u16", "i16", "u32", "i32", "u64", "i64"], width = (t) => +t.slice(1);
const literal = (t) => { const w = width(t), v = pick([0n, 1n, 3n, 100n, (1n << BigInt(w - 1)) - 1n, next() & (1n << BigInt(w - 1)) - 1n]); return t[0] === "i" && below(2) ? `(-${v}${t})` : `${v}${t}`; };
// An integer from others in scope: [name, type].
const int = (t, vars, depth = 2) => {
  const k = depth ? below(8) : below(2);
  if (k === 0) return literal(t);
  if (k === 1) { const v = pick(vars); return v[1] === t ? v[0] : `(${v[0]} as ${t})`; }
  if (k < 7) return `${int(t, vars, depth - 1)}.${pick(["wrapping_add", "wrapping_sub", "wrapping_mul"])}(${int(t, vars, depth - 1)})`;
  return `(${int(t, vars, depth - 1)} ${pick(["^", "&", "|"])} ${int(t, vars, depth - 1)})`;
};
const test = (vars) => { const t = pick(INTS); return `${int(t, vars, 1)} ${pick(["<", ">=", "==", "!="])} ${int(t, vars, 1)}`; };
const word = () => pick(["", "a", "zz", "hello", "heap", "ä€", "0123456789abcdef", "a longer text that needs a block of its own, and more than one vector of bytes"]);

const out = [];
out.push(`use std::any::Any;
use std::cell::{Cell, RefCell};
use std::collections::BTreeMap;
use std::rc::Rc;
use std::sync::atomic::{AtomicU64, AtomicU16, Ordering};

static LOG: AtomicU64 = AtomicU64::new(1);
fn note(x: u64) { LOG.store(LOG.load(Ordering::Relaxed).wrapping_mul(1099511628211).wrapping_add(x), Ordering::Relaxed); }
fn mix(h: &mut u64, x: u64) { *h = (*h ^ x).wrapping_mul(1099511628211).rotate_left(23); }
fn mix_text(h: &mut u64, s: &str) { mix(h, s.len() as u64); for b in s.bytes() { mix(h, b as u64); } }

trait Named { fn name(&self) -> String; fn code(&self) -> i8 { -3 } }
trait Shape: Named {
    fn area(&self, by: i16, ok: bool) -> u16;
    fn big(&self, at: u32) -> [u64; 7];
    fn change(&mut self, x: u8, y: f32) -> bool;
    fn pair(&self) -> (i64, u8) { (self.code() as i64, 5) }
}
type Any1 = Box<dyn Shape + Drop>;`);
// The kinds of shape. A field is an integer, a text, a vector or another shape.
const KINDS = 7, shapes = times(KINDS, (i) => ({ name: `K${i}`, fields: times(i ? below(5) : 0, () => pick([...INTS, "f32", "String", "Vec<u16>", ...(i > 2 ? ["Any1"] : [])])), drops: below(2) }));
for (const s of shapes) {
  const ints = s.fields.map((t, i) => [`self.${i}`, t]).filter((f) => INTS.includes(f[1])), own = ints.length ? ints : [["1u32", "u32"]];
  const others = s.fields.map((t, i) => t === "Any1" ? i : -1).filter((i) => i >= 0), texts = s.fields.map((t, i) => t === "String" ? i : -1).filter((i) => i >= 0), lists = s.fields.map((t, i) => t === "Vec<u16>" ? i : -1).filter((i) => i >= 0);
  const align = below(4) === 0 ? pick([8, 32]) : 0;
  out.push(`${s.drops ? "" : "#[derive(Drop)]\n"}${align ? `#[repr(align(${align}))]\n` : ""}struct ${s.name}${s.fields.length ? `(${s.fields.join(", ")})` : ""};
${s.drops ? `impl Drop for ${s.name} { fn drop(&mut self) { note(${below(1000)}${ints.length ? ` + (${pick(ints)[0]} as u64 & 255)` : ""}); } }\n` : ""}impl Named for ${s.name} {
    fn name(&self) -> String { ${texts.length ? `let mut s = self.${pick(texts)}.clone(); s.push_str("${word()}"); s` : `String::from("${word()}")`} }
${below(2) ? `    fn code(&self) -> i8 { ${int("i8", own)} }\n` : ""}}
impl Shape for ${s.name} {
    fn area(&self, by: i16, ok: bool) -> u16 { ${others.length ? `if ok { return self.${pick(others)}.area(by, false); } ` : ""}${lists.length ? `let mut t = by as u16; for x in self.${pick(lists)}.iter() { t = t.wrapping_mul(3).wrapping_add(*x); } t` : `if ok { ${int("u16", [...own, ["by", "i16"]])} } else { ${int("u16", [...own, ["by", "i16"]])} }`} }
    fn big(&self, at: u32) -> [u64; 7] { let mut all = [${int("u64", [...own, ["at", "u32"]])}; 7]; all[(at % 7) as usize] = ${int("u64", own)}; all }
    fn change(&mut self, x: u8, y: f32) -> bool { ${s.fields.map((t, i) => below(2) ? "" : t === "Any1" ? `self.${i}.change(x, y); ` : t === "f32" ? `self.${i} = y; ` : t === "String" ? `self.${i}.push('q'); ` : t === "Vec<u16>" ? `self.${i}.push(x as u16); ` : `self.${i} = ${int(t, [...own, ["x", "u8"]])}; `).join("")}${test([...own, ["x", "u8"]])} }
${below(3) ? "" : `    fn pair(&self) -> (i64, u8) { (${int("i64", own)}, ${int("u8", own)}) }\n`}}`);
}
const make = (s, vars, depth) => `${s.name}${s.fields.length ? `(${s.fields.map((t) => t === "String" ? text(vars) : t === "Vec<u16>" ? `vec![${times(below(5), () => int("u16", vars, 1)).join(", ")}]` : t === "f32" ? `${int("i16", vars, 1)} as f32` : t === "Any1" ? boxed(vars, depth - 1) : int(t, vars, 1)).join(", ")})` : ""}`;
const boxed = (vars, depth = 2) => { const all = depth > 0 ? shapes : shapes.filter((s) => !s.fields.includes("Any1")); return `(Box::new(${make(pick(all), vars, depth)}) as Any1)`; };
const text = (vars) => below(3) ? `String::from("${word()}")` : pick([`${pick(vars)[0]}.to_string()`, `format!("${word()}{}-{:?}", ${pick(vars)[0]}, ${pick(vars)[0]})`, `format!("{:>${3 + below(30)}}|{:x}", ${int("u32", vars, 1)}, ${int("u64", vars, 1)})`]);
// Functions of three types, called by pointers only.
const TYPES = { F0: [["u32"], "u32"], F1: [["i8", "u64"], "i16"], F2: [["u16", "u8", "i64"], "u8"] };
for (const [name, [params, result]] of Object.entries(TYPES)) {
  out.push(`type ${name} = fn(${params.join(", ")}) -> ${result};`);
  for (let i = 0; i < 4; i++) out.push(`fn ${name.toLowerCase()}_${i}(${params.map((t, j) => `x${j}: ${t}`).join(", ")}) -> ${result} { ${int(result, params.map((t, j) => [`x${j}`, t]), 3)} }`);
  out.push(`static ${name}_ALL: [${name}; 4] = [${times(4, (i) => `${name.toLowerCase()}_${i}`).join(", ")}];`);
}
out.push(`fn through<T, U: Drop>(f: fn(T) -> U, x: T) -> U { f(x) }
fn twice<T: Copy>(f: &dyn Fn(T) -> T, x: T) -> T { f(f(x)) }
struct Fixed(u32, i8);
impl Named for Fixed { fn name(&self) -> String { String::from("fixed") } }
impl Shape for Fixed { fn area(&self, by: i16, ok: bool) -> u16 { self.0 as u16 ^ by as u16 ^ ok as u16 } fn big(&self, at: u32) -> [u64; 7] { [at as u64; 7] } fn change(&mut self, _x: u8, _y: f32) -> bool { false } }
static KEPT: [&(dyn Shape + Sync); 3] = [&Fixed(${below(9999)}, 1), &Fixed(${below(9999)}, -2), &Fixed(7, 3)];
#[derive(Clone, Copy, Drop, PartialEq)]
struct Small { a: u8, b: u64, c: u16 }
#[derive(Drop)]
struct Node { value: u32, next: Option<Box<Node>> }`);

const calls = [];
for (let p = 0; p < +programs; p++) {
  const params = times(2 + below(3), (i) => [`a${i}`, pick(INTS)]), lines = [], vars = [...params];
  let indent = "    ", names = 0; const line = (s) => lines.push(indent + s), fresh = (c) => `${c}${names++}`;
  const has = {}; const add = (kind, n) => (has[kind] ??= []).push(n);
  for (let i = 0; i < 3; i++) { const n = fresh("n"), t = pick(INTS); line(`let mut ${n}: ${t} = ${int(t, vars)};`); vars.push([n, t]); }
  const all = [...params, ...vars.slice(params.length)], numbers = vars.slice(params.length);
  // One of each of some kinds.
  const KINDS = {
    vec: () => { const t = pick(["u8", "u16", "u32", "u64", "i16", "Small"]), n = fresh("v"); line(`let mut ${n}: Vec<${t}> = ${pick(["Vec::new()", `Vec::with_capacity(${below(40)})`, t === "Small" ? "Vec::new()" : `vec![${literal(t)}; ${below(70)}]`])};`); return [n, t]; },
    texts: () => { const n = fresh("t"); line(`let mut ${n}: Vec<String> = Vec::new();`); return n; },
    text: () => { const n = fresh("s"); line(`let mut ${n}: String = ${text(all)};`); return n; },
    shapes: () => { const n = fresh("d"); line(`let mut ${n}: Vec<Any1> = Vec::new();`); line(`${n}.push(${boxed(all)});`); return n; },
    list: () => { const n = fresh("l"); line(`let mut ${n}: Option<Box<Node>> = None;`); return n; },
    map: () => { const n = fresh("m"); line(`let mut ${n}: BTreeMap<u32, String> = BTreeMap::new();`); return n; },
    pointer: () => { const t = pick(Object.keys(TYPES)), n = fresh("f"); line(`let mut ${n}: ${t} = ${t}_ALL[${below(4)}];`); return [n, t]; },
    closures: () => { const n = fresh("c"); line(`let mut ${n}: Vec<Box<dyn FnMut(u32) -> u32 + Drop>> = Vec::new();`); return n; },
    shared: () => { const n = fresh("r"); line(`let ${n}: Rc<RefCell<Vec<u32>>> = Rc::new(RefCell::new(Vec::new()));`); line(`let mut ${n}s: Vec<Rc<RefCell<Vec<u32>>>> = Vec::new();`); return n; },
    any: () => { const n = fresh("y"); line(`let mut ${n}: Vec<Box<dyn Any + Drop>> = Vec::new();`); return n; },
  };
  for (let i = 0; i < 5; i++) { const k = pick(Object.keys(KINDS)); add(k, KINDS[k]()); }
  const fill = (t) => t === "Small" ? `Small { a: ${int("u8", all, 1)}, b: ${int("u64", all, 1)}, c: ${int("u16", all, 1)} }` : int(t, all, 1);
  const index = (n) => `(${int("u32", all, 1)} as usize % ${n}.len())`, set = (value, from) => { const v = pick(numbers); return `${v[0]} = ${v[0]}.wrapping_mul(7).wrapping_add(${value} as ${from && from === v[1] ? from : v[1]});`; };
  const sum = (x, t) => t === "Small" ? `${x}.b ^ ${x}.a as u64 ^ ${x}.c as u64` : `${x} as u64`;
  const DO = {
    vec: ([n, t]) => pick([
      () => line(`for i in 0..${1 + below(60)}u32 { ${n}.push(${t === "Small" ? `Small { a: i as u8, b: ${int("u64", [...all, ["i", "u32"]], 1)}, c: 9 }` : int(t, [...all, ["i", "u32"]], 1)}); }`),
      () => line(`${n}.push(${fill(t)});`),
      () => line(`if let Some(x) = ${n}.pop() { ${set(`(${sum("x", t)})`)} }`),
      () => line(`if ${n}.len() > 0 { let i = ${index(n)}; let x = ${n}.remove(i); ${set(`(${sum("x", t)})`)} }`),
      () => line(`{ let i = ${int("u32", all, 1)} as usize % (${n}.len() + 1); ${n}.insert(i, ${fill(t)}); }`),
      () => line(`if ${n}.len() > 0 { let i = ${index(n)}; ${n}[i] = ${fill(t)}; }`),
      () => line(`{ let copy = ${n}.clone(); ${n}.extend_from_slice(&copy[copy.len() / 2..]); if ${n}.len() > 500 { ${n}.truncate(${below(9)}); } }`),
      () => line(`${n}.truncate(${below(40)});`), () => line(`${n}.shrink_to_fit();`), () => line(`${n}.reserve(${below(300)});`), () => line(`${n}.reverse();`),
      () => t === "Small" ? line(`${n}.sort_by(|x, y| x.b.cmp(&y.b));`) : line(`${n}.sort();`),
      () => line(`${n}.retain(|x| ${t === "Small" ? "x.a" : "*x"} as u32 % 3 != ${below(3)});`),
      () => line(`{ let mapped: Vec<u64> = ${n}.iter().map(|x| (${sum(t === "Small" ? "x" : "*x", t)}).wrapping_mul(3)).filter(|x| *x % 2 == 0).collect(); mix(&mut h, mapped.len() as u64); for x in mapped { mix(&mut h, x); } }`),
      () => line(`${n} = Vec::new();`), () => line(`${n}.resize(${below(90)}, ${fill(t)});`),
      () => t === "u8" ? line(`{ let other = ${n}.clone(); ${n}.push(1); mix(&mut h, (${n}[..other.len()] == other[..]) as u64 + ((${n} > other) as u64) * 2); }`) : line(`{ let mut other = ${n}.clone(); other.reverse(); ${n}.swap_with_slice(&mut other); }`),
    ])(),
    texts: (n) => pick([() => line(`${n}.push(${text(all)});`), () => line(`${n}.sort();`), () => line(`${n}.dedup();`), () => line(`if ${n}.len() > 0 { let i = ${index(n)}; let s = ${n}.swap_remove(i); mix_text(&mut h, &s); }`), () => line(`{ let joined = ${n}.join("${pick([",", "", "--"])}"); mix_text(&mut h, &joined); }`)])(),
    text: (n) => pick([() => line(`${n}.push_str(&${text(all)});`), () => line(`${n}.push('${pick(["x", "é", "€"])}');`), () => line(`if let Some(c) = ${n}.pop() { mix(&mut h, c as u64); }`), () => line(`mix(&mut h, ${n}.contains("${pick(["0", "ap", "block", "zz"])}") as u64);`), () => line(`${n} = ${n}.to_uppercase();`), () => line(`for part in ${n}.split('${pick(["a", "0", " "])}') { mix_text(&mut h, part); }`), () => line(`if let Ok(x) = ${n}.parse::<u32>() { mix(&mut h, x as u64); }`), () => line(`if ${n}.len() > 300 { ${n}.clear(); } else { ${n} = ${n}.repeat(${1 + below(3)}); }`)])(),
    shapes: (n) => pick([() => line(`${n}.push(${boxed(all)});`), () => line(`${n}.push(${boxed(all)});`), () => line(`if ${n}.len() > 1 { let i = ${index(n)}; let it = ${n}.remove(i); mix_text(&mut h, &it.name()); }`),
      () => line(`for it in ${n}.iter_mut() { if it.change(${int("u8", all, 1)}, ${below(9)}.5) { ${set("1u8")} } }`), () => line(`for it in ${n}.iter() { mix(&mut h, it.area(${int("i16", all, 1)}, ${test(all)}) as u64); mix(&mut h, it.code() as u64); }`),
      () => line(`for it in ${n}.iter() { let all = it.big(${int("u32", all, 1)}); mix(&mut h, all[${below(7)}]); let (x, y) = it.pair(); mix(&mut h, x as u64 ^ y as u64); }`), () => line(`${n}.reverse();`), () => line(`{ let it = KEPT[${int("u32", all, 1)} as usize % 3]; mix(&mut h, it.area(${int("i16", all, 1)}, true) as u64 + it.name().len() as u64); }`)])(),
    list: (n) => pick([() => line(`for i in 0..${1 + below(20)}u32 { ${n} = Some(Box::new(Node { value: ${int("u32", [...all, ["i", "u32"]], 1)}, next: ${n}.take() })); }`), () => line(`if let Some(node) = ${n}.take() { let Node { value, next } = *node; mix(&mut h, value as u64); ${n} = next; }`),
      () => line(`{ let mut back: Option<Box<Node>> = None; while let Some(mut node) = ${n}.take() { ${n} = node.next.take(); node.next = back; back = Some(node); } ${n} = back; }`), () => line(`{ let mut at = &${n}; while let Some(node) = at { mix(&mut h, node.value as u64); at = &node.next; } }`)])(),
    map: (n) => pick([() => line(`for i in 0..${1 + below(30)}u32 { ${n}.insert(${int("u32", [...all, ["i", "u32"]], 1)} % 97, i.to_string()); }`), () => line(`${n}.insert(${int("u32", all, 1)}, ${text(all)});`), () => line(`if let Some(s) = ${n}.remove(&(${int("u32", all, 1)} % 97)) { mix_text(&mut h, &s); }`), () => line(`if let Some(s) = ${n}.get(&${below(97)}) { mix_text(&mut h, s); }`)])(),
    pointer: ([n, t]) => { const [ps, r] = TYPES[t]; pick([() => line(`${n} = ${t}_ALL[${int("u32", all, 1)} as usize % 4];`), () => line(`${n} = if ${test(all)} { ${t.toLowerCase()}_${below(4)} } else { ${n} };`), () => line(`${set(`${n}(${ps.map((q) => int(q, all, 1)).join(", ")})`)}`), () => t === "F0" ? line(`mix(&mut h, through(${n}, ${int("u32", all, 1)}) as u64);`) : line(`mix(&mut h, ${n}(${ps.map((q) => int(q, all, 1)).join(", ")}) as u64);`)])(); },
    closures: (n) => pick([() => line(`{ let by = ${int("u32", all, 1)}; let mut count = 0u32; ${n}.push(Box::new(move |x| { count = count.wrapping_add(by); x ^ count })); }`), () => line(`{ let mut kept: Vec<u32> = vec![${below(99)}; ${below(9)}]; ${n}.push(Box::new(move |x| { kept.push(x); kept.len() as u32 + x })); }`), () => line(`{ let s = ${text(all)}; ${n}.push(Box::new(move |x| s.len() as u32 * x)); }`),
      () => line(`{ let mut x = ${int("u32", all, 1)}; for f in ${n}.iter_mut() { x = f(x & 0xFFFFFF) & 0xFFFFFFF; } mix(&mut h, x as u64); }`), () => line(`{ let by = ${int("u16", all, 1)}; mix(&mut h, twice(&|x: u16| x.wrapping_mul(by).wrapping_add(1), ${int("u16", all, 1)}) as u64); }`), () => line(`{ let list = vec![${times(1 + below(4), () => int("u64", all, 1)).join(", ")}]; let last: Box<dyn FnOnce(usize) -> Vec<u64> + Drop> = Box::new(move |n| { let mut list = list; list.truncate(n); list }); mix(&mut h, last(${below(4)}).len() as u64); }`)])(),
    shared: (n) => pick([() => line(`${n}s.push(${n}.clone());`), () => line(`${n}s.pop();`), () => line(`${n}.borrow_mut().push(${int("u32", all, 1)});`), () => line(`for it in ${n}s.iter() { let size = it.borrow().len() as u32; it.borrow_mut().push(size); }`), () => line(`mix(&mut h, Rc::strong_count(&${n}) as u64 * 1000 + ${n}.borrow().len() as u64);`)])(),
    any: (n) => pick([() => { const t = pick(["u32", "u64", "u8"]); line(`${n}.push(Box::new(${int(t, all, 1)}));`); }, () => line(`${n}.push(Box::new(${text(all)}));`), () => line(`for it in ${n}.iter() { if let Some(x) = it.downcast_ref::<u32>() { mix(&mut h, *x as u64); } else if let Some(x) = it.downcast_ref::<String>() { mix_text(&mut h, x); } else if let Some(x) = it.downcast_ref::<u8>() { mix(&mut h, *x as u64 + 1); } }`)])(),
  };
  const some = () => { const k = pick(Object.keys(has)); DO[k](pick(has[k])); };
  const block = (depth) => { for (let c = 3 + below(4); c; c--) { const k = below(depth ? 10 : 7);
    if (k < 6) some(); else if (k === 6) { const v = pick(numbers); line(`${v[0]} = ${int(v[1], all)};`); }
    else if (k < 9) { line(`if ${test(all)} {`); indent += "    "; block(depth - 1); indent = indent.slice(4); if (below(2)) { line("} else {"); indent += "    "; block(depth - 1); indent = indent.slice(4); } line("}"); }
    else { const i = fresh("i"); line(`for ${i} in 0..${2 + below(3)}u32 {`); indent += "    "; all.push([i, "u32"]); block(depth - 1); all.pop(); indent = indent.slice(4); line("}"); } } };
  block(2); block(1);
  for (const v of numbers) line(`mix(&mut h, ${v[0]} as u64);`);
  const READ = {
    vec: ([n, t]) => `mix(&mut h, ${n}.len() as u64); for x in ${n}.iter() { mix(&mut h, ${sum(t === "Small" ? "x" : "*x", t)}); }`, texts: (n) => `for s in ${n}.iter() { mix_text(&mut h, s); }`, text: (n) => `mix_text(&mut h, &${n});`,
    shapes: (n) => `for it in ${n}.iter() { mix_text(&mut h, &it.name()); mix(&mut h, it.area(5, true) as u64); mix(&mut h, it.big(3)[3]); }`, list: (n) => `while let Some(node) = ${n}.take() { let Node { value, next } = *node; mix(&mut h, value as u64); ${n} = next; }`,
    map: (n) => `for (k, s) in ${n}.iter() { mix(&mut h, *k as u64); mix_text(&mut h, s); }`, pointer: ([n, t]) => `mix(&mut h, ${n}(${TYPES[t][0].map((q) => literal(q)).join(", ")}) as u64);`, closures: (n) => `for f in ${n}.iter_mut() { mix(&mut h, f(3) as u64); }`,
    shared: (n) => `for x in ${n}.borrow().iter() { mix(&mut h, *x as u64); } mix(&mut h, ${n}s.len() as u64);`, any: (n) => `mix(&mut h, ${n}.len() as u64);`,
  };
  for (const k of Object.keys(has)) for (const n of has[k]) line(READ[k](n));
  // What is dropped here, and in which order, counts too.
  const inner = `h${p}`, sig = params.map(([n, t]) => `${n}: ${t}`).join(", ");
  out.push(`fn ${inner}(${sig}) -> u64 {\n    let mut h = 1u64;\n${lines.join("\n")}\n    h\n}\npub fn m${p}(${sig}) -> u64 {\n    LOG.store(1, Ordering::Relaxed);\n    let mut h = ${inner}(${params.map((q) => q[0]).join(", ")});\n    mix(&mut h, LOG.load(Ordering::Relaxed));\n    h\n}`);
  for (let c = 0; c < 8; c++) calls.push({ name: `m${p}`, params: params.map((q) => q[1]), result: "u64", args: params.map((q) => String(pick([0n, 1n, 6n, next(), next()]) & (1n << BigInt(width(q[1]))) - 1n)) });
}
out.push(`pub fn small(x: u16) -> u16 { let a = AtomicU16::new(x); let old = a.fetch_add(60000, Ordering::SeqCst); let won = a.compare_exchange(x, 1, Ordering::SeqCst, Ordering::SeqCst).is_ok(); let c = Cell::new(old); c.set(c.get() ^ a.swap(9, Ordering::SeqCst)); c.get().wrapping_add(won as u16).swap_bytes() ^ (a.load(Ordering::SeqCst) as u32).reverse_bits().wrapping_shr(20) as u16 }
#[repr(align(64))]
#[derive(Clone, Copy, Drop)]
struct Wide([u8; 100]);
pub fn wide(x: u32) -> u64 { let mut all: Vec<Box<Wide>> = Vec::new(); let mut h = 0u64; let mut i = 0u32; while i < x % 40 { let it = Box::new(Wide([i as u8; 100])); let local = Wide([x as u8; 100]); let at = &raw const *it as usize; h = h.wrapping_mul(31).wrapping_add((at % 64) as u64 * 1000 + (&raw const local as usize % 64) as u64 + it.0[99] as u64 + local.0[i as usize]  as u64); if i % 3 == 1 { all.pop(); } else { all.push(it); } i += 1; } h }
#[inline(never)]
fn apart(x: u8) -> u64 { let local = Wide([x; 100]); (&raw const local as usize % 64) as u64 + local.0[x as usize % 100] as u64 }
pub fn often(x: u32) -> u64 { let mut h = 0u64; for i in 0..20000u32 { h = h.wrapping_mul(31).wrapping_add(apart(i.wrapping_add(x) as u8)); } h }
pub fn uneven(x: u32) -> u64 { let mut all: Vec<Box<[u64; 5]>> = Vec::new(); let mut wide: Vec<Box<Wide>> = Vec::new(); let mut h = 0u64; for i in 0..x % 40 { all.push(Box::new([i as u64; 5])); let it = Box::new(Wide([i as u8; 100])); h = h * 3 + (&raw const *it as usize % 64) as u64; wide.push(it); } for it in all.iter() { h = h.wrapping_mul(7).wrapping_add(it[4]); } for it in wide.iter() { h = h.wrapping_mul(7).wrapping_add(it.0[99] as u64); } h }
trait Big { fn size(&self) -> u32 { 1 } }
impl Big for Wide {}
pub fn again(x: u32) -> u64 { let mut low = usize::MAX; let mut high = 0usize; let mut h = 0u64; for i in 0..3000u32 { let own = Box::new(Wide([x as u8; 100])); let at = &raw const *own as usize; low = low.min(at); high = high.max(at); let it: Box<dyn Big + Drop> = own; h += (it.size() + i % 2) as u64; } h * 2 + (high - low < 1 << 18) as u64 }
pub fn sizes(x: u32) -> u64 { let mut h = 0u64; let mut all: Vec<Vec<u8>> = Vec::new(); let mut n = 1usize; while n < 300000 { let mut v: Vec<u8> = vec![0; n]; let mut bad = 0u64; for b in v.iter().step_by(1 + n / 300) { bad += *b as u64; } h = h.wrapping_mul(31).wrapping_add(bad + v.len() as u64); v.fill(0xEE); if (n as u32).wrapping_add(x) % 3 == 0 { all.push(v); } n = n * 3 / 2 + 1 + (x % 5) as usize; } h + all.len() as u64 }`);
for (const x of [0, 5, 65535, 5536, 40000]) calls.push({ name: "small", params: ["u16"], result: "u16", args: [String(x)] });
for (const x of [0, 3, 39, 4000000025]) { calls.push({ name: "wide", params: ["u32"], result: "u64", args: [String(x)] }); for (const name of ["sizes", "often", "uneven", "again"]) calls.push({ name, params: ["u32"], result: "u64", args: [String(x)] }); }
fs.mkdirSync(dir, { recursive: true });
const head = '#![targets("x86_64-linux")]\n\n', source = out.join("\n\n") + "\n";
fs.writeFileSync(`${dir}/lib.rt`, head + source);
const given = (t, a) => t[0] === "i" ? `(${a}u${width(t)} as ${t})` : `${a}${t}`;
const prints = calls.map((c) => `    println!("{}", ${c.name}(${c.args.map((a, i) => given(c.params[i], a)).join(", ")}));`), parts = [];
for (let i = 0; i < prints.length; i += 100) parts.push(prints.slice(i, i + 100));
fs.writeFileSync(`${dir}/main.rt`, head + source + parts.map((q, i) => `\nfn part${i}() {\n${q.join("\n")}\n}\n`).join("") + `\nfn main() {\n${parts.map((_, i) => `    part${i}();`).join("\n")}\n}\n`);
fs.writeFileSync(`${dir}/calls.txt`, calls.map((c) => [c.name, ...c.args].join(" ")).join("\n") + "\n");
fs.writeFileSync(`${dir}/calls.json`, JSON.stringify(calls));
console.log(`${programs} programs, ${calls.length} calls`);
