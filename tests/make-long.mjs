// make-long.mjs FOLDER SEED PROGRAMS: random programs with integers of 128 bits (n0, n1, ..), and with numbers as text, printed and read
// (t0, t1, ..). Every result is a u64 made of all that was computed. The files are those of write.mjs.
import { INTS, chance, width, write } from "./write.mjs";
const [dir, seedArg = "1", programs = "40"] = process.argv.slice(2), { next, below, pick, times } = chance(seedArg, 9001);
const LONG = ["u128", "i128"], isLong = (t) => t === "u128" || t === "i128", ALL = [...INTS, ...LONG];
const literal = (t) => {
  const w = BigInt(width(t)), all = (1n << w - 1n) - 1n, some = (next() << 64n | next()) & all;
  const v = pick([0n, 1n, 2n, 10n, all, all - 1n, some, some >> BigInt(below(Number(w))), 1n << BigInt(below(Number(w) - 1)), ...(w > 64n ? [1n << 64n, (1n << 64n) - 1n, 1n << 63n, (1n << 64n) + 1n] : [])]);
  return t[0] === "i" && below(2) ? `(-${v}${t})` : `${v}${t}`;
};
const test = (vars, depth) => { const t = pick([...LONG, ...LONG, "u64", "i32"]); return `(${int(t, vars, depth)} ${pick(["<", "<=", ">", ">=", "==", "!="])} ${int(t, vars, depth)})`; };
// An integer from others in scope: [name, type].
function int(t, vars, depth) {
  const a = () => int(t, vars, depth - 1), same = vars.filter((v) => v[1] === t), count = () => int("u32", vars, depth - 1), k = depth > 0 ? below(16) : below(3);
  if (k === 0) return literal(t);
  if (k === 1 && same.length) return pick(same)[0];
  if (k <= 2) { const v = pick(vars); return `(${v[0]} as ${t})`; }
  if (k === 3) return `(${int(pick(ALL), vars, depth - 1)} as ${t})`;
  if (k < 7) return `${a()}.${pick(["wrapping_add", "wrapping_sub", "wrapping_mul"])}(${a()})`;
  if (k === 7) return `(${a()} ${pick(["^", "&", "|"])} ${a()})`;
  if (k === 8) return `${a()}.${pick(["wrapping_shl", "wrapping_shr", "rotate_left", "rotate_right"])}(${count()})`;
  if (k === 9) return `(${a()} ${pick(["<<", ">>"])} (${pick([() => literal(pick(ALL)), () => int(pick(ALL), vars, depth - 1)])()} & ${width(t) - 1}))`;
  if (k === 10) return `${a()}.${pick(["wrapping_div", "wrapping_rem"])}(${pick([() => a(), () => `(${pick(vars)[0]} as ${t})`, () => literal(t)])()} | 1)`;
  if (k === 11) return `${a()}.${pick(["min", "max", "saturating_add", "saturating_sub", ...(t === "i64" ? [] : ["saturating_mul"])])}(${a()})`;
  if (k === 12) return `{ let (x, over) = ${a()}.${pick(["overflowing_add", "overflowing_sub", "overflowing_mul"])}(${a()}); if over { x ^ 85 } else { x } }`;
  if (k === 13) return pick([() => `(!${a()})`, () => `${a()}.wrapping_neg()`, () => `(${a()}.${pick(["leading_zeros", "trailing_zeros", "count_ones"])}() as ${t})`, () => t[0] === "i" ? `${a()}.wrapping_abs()` : `${a()}.${pick(["swap_bytes", "reverse_bits"])}()`])();
  if (k === 14) return `(if ${test(vars, depth - 1)} { ${a()} } else { ${a()} })`;
  return pick([
    () => `((${int(pick(LONG), vars, depth - 1)} as ${pick(["f32", "f64"])}) as ${t})`,
    () => `(${pick(["f32", "f64"])}::from_bits(${"0"}) as ${t})`,
    () => `(match ${int(pick(LONG), vars, depth - 1)} { 0 => 7, 0xFFFF_FFFF_FFFF_FFFF => 8, 0x1_0000_0000_0000_0000 | 1 => 9, _ => ${a()} })`,
    () => `(${int(pick(LONG), vars, depth - 1)}.cmp(&${literal("u8")}.into()) as i8 as ${t})`,
  ])();
}
const float = (vars, depth) => { const t = pick(["f32", "f64"]); return pick([() => [t, `(${int(pick([...LONG, "u64", "i64"]), vars, depth)} as ${t})`], () => [t, `${t}::from_bits(${int(t === "f32" ? "u32" : "u64", vars, depth)})`], () => [t, `(${int("i32", vars, depth)} as ${t} / ${pick(["3.0", "10.0", "128.0", "1e9", "0.7"])})`]])(); };

const out = [`fn mix(h: &mut u64, x: u64) { *h = (*h ^ x).wrapping_mul(1099511628211).rotate_left(23); }
fn mix_long(h: &mut u64, x: u128) { mix(h, x as u64); mix(h, (x >> 64) as u64); }
fn mix_text(h: &mut u64, s: &str) { mix(h, s.len() as u64); for b in s.bytes() { mix(h, b as u64); } }
#[derive(Clone, Copy, Drop, PartialEq)]
struct Kept { a: u8, b: u128, c: i128, d: u16 }
#[inline(never)]
fn apart(a: i128, b: Kept, c: u8) -> (u128, Option<i128>) { (b.b ^ a as u128, if c > 100 { Some(b.c.wrapping_sub(a)) } else { None }) }
#[inline(never)]
fn hidden(text: &str) -> &str { text }`];
const calls = [], VALUES = () => pick([0n, 1n, 5n, 10n, (1n << 63n) - 1n, 1n << 63n, (1n << 64n) - 1n, next(), next(), next() >> BigInt(below(64))]);
const add = (name, params, n) => { for (let c = 0; c < n; c++) calls.push({ name, params, result: "u64", args: params.map((t) => String(VALUES() & (1n << BigInt(width(t))) - 1n)) }); };

for (let p = 0; p < +programs; p++) {
  // Two arguments make each long number, since a call from outside has none.
  const params = [["a", "u64"], ["b", "u64"], ["c", "u64"], ["d", "u64"], ["e", pick(INTS)]], lines = ["let x = (a as u128) << 64 | b as u128;", "let y = ((c as u128) << 64 | d as u128) as i128;"], vars = [...params, ["x", "u128"], ["y", "i128"]];
  // Products of numbers with a sign that are near the end of their range.
  lines.push("for i in 0..4u32 { let (s, over) = (a as i8 as i128 - i as i128).overflowing_mul((b as i8 as i128) << (112 + (c % 12) as u32 + i)); mix_long(&mut h, s as u128); mix(&mut h, over as u64); }");
  for (let i = 0; i < 5; i++) { const t = pick([...LONG, ...LONG, ...LONG, ...INTS]); lines.push(`let mut n${i}: ${t} = ${int(t, vars, 3)};`); vars.push([`n${i}`, t]); }
  const set = (depth) => { const i = below(5), t = vars[7 + i][1]; return `n${i} = ${int(t, vars, depth)};`; }, long = (depth = 1) => int("u128", vars, depth);
  lines.push(...times(4, () => pick([
    () => `for i in 0..${2 + below(4)}u32 { ${set(2)} ${set(1)} n0 = n0.wrapping_add(i as ${vars[7][1]}); }`,
    () => `if ${test(vars, 1)} { ${set(2)} } else { ${set(2)} ${set(1)} }`,
    () => `{ let mut all: Vec<u128> = vec![${times(2 + below(4), () => long()).join(", ")}]; all.push(${long()}); all.sort(); for it in all.iter() { mix_long(&mut h, *it); } }`,
    () => `{ let all = [${times(4, () => int("i128", vars, 1)).join(", ")}]; mix_long(&mut h, all[(${int("u32", vars, 1)} % 4) as usize] as u128); }`,
    () => `{ let kept = Kept { a: ${int("u8", vars, 1)}, b: ${long()}, c: ${int("i128", vars, 1)}, d: 9 }; let both = [kept, Kept { b: ${long()}, ..kept }]; let (one, two) = apart(${int("i128", vars, 1)}, both[(${int("u8", vars, 1)} % 2) as usize], kept.a); mix_long(&mut h, one); if let Some(two) = two { mix_long(&mut h, two as u128); } mix(&mut h, (both[0] == both[1]) as u64 + kept.d as u64); }`,
    () => { const t = pick(["u8", "u16", "u32", "u64", "usize", "u128"]), [u, v] = times(2, () => `${int(t === "usize" ? "u64" : t, vars, 1)} as ${t}`); return `{ let (s, o) = (${u}).${pick(["carrying_add", "borrowing_sub"])}(${v}, ${test(vars, 0)}); mix_long(&mut h, s as u128); mix(&mut h, o as u64); }`; },
    () => { const t = pick(["u8", "u16", "u32", "u64", "u128"]), n = () => int(t, vars, 1); return `{ let (low, high) = ${pick([() => `${n()}.carrying_mul(${n()}, ${n()})`, () => `${n()}.carrying_mul_add(${n()}, ${n()}, ${n()})`])()}; mix_long(&mut h, low as u128); mix_long(&mut h, high as u128); }`; },
    () => { const [t, x] = float(vars, 1); return `{ let f: ${t} = ${x}; mix_long(&mut h, f as u128); mix_long(&mut h, f as i128 as u128); mix(&mut h, (f as i64 as u64) ^ f as u64); }`; },
    () => `{ let f = ${int(pick(LONG), vars, 1)}; mix(&mut h, (f as f64).to_bits()); mix(&mut h, (f as f32).to_bits() as u64); }`,
    () => { const t = pick(ALL), n = (d) => int(t, vars, d); return `if let Some(it) = ${n(1)}.${pick(["checked_add", "checked_sub", "checked_mul", "checked_div", "checked_rem"])}(${n(1)}) { mix_long(&mut h, it as u128); }`; },
  ])()));
  out.push(`pub fn n${p}(${params.map((v) => v.join(": ")).join(", ")}) -> u64 {\n    let mut h = 1u64;\n    ${lines.join("\n    ")}\n${times(5, (i) => `    mix_long(&mut h, n${i} as u128);`).join("\n")}\n    h\n}`);
  add(`n${p}`, params.map((v) => v[1]), 12);
}
for (let p = 0; p < +programs / 2; p++) {
  const params = [["a", "u64"], ["b", "u64"], ["e", pick(INTS)]], vars = [...params, ["x", "u128"], ["y", "i128"]], lines = ["let x = (a as u128) << 64 | b as u128;", "let y = x as i128 >> (b % 128) as u32;"];
  const wide = () => pick(["", "", "", String(1 + below(40)), `<${1 + below(30)}`, `^${1 + below(30)}`, `0${1 + below(40)}`, `*>${1 + below(30)}`]), sign = () => pick(["", "", "+"]);
  const spec = (s, w, rest) => { const fill = /^([<^]|\*>)/.exec(w); return fill ? `${w.replace(/\d+/, "")}${s}${/\d+/.exec(w)[0]}${rest}` : `${s}${w}${rest}`; };
  lines.push(...times(5, () => pick([
    () => { const [t, x] = float(vars, 1), some = pick(["", "", "?", "e", "E", `.${below(20)}`, `.${below(6)}`, `.${below(9)}e`]); return `{ let f: ${t} = ${x}; mix_text(&mut h, &format!("{:${spec(sign(), wide(), some)}}", f)); }`; },
    () => { const [t, x] = float(vars, 1); return `{ let f: ${t} = ${x}; let s = ${pick(['format!("{}", f)', 'format!("{:?}", f)', 'format!("{:e}", f)', "f.to_string()"])}; mix_text(&mut h, &s); let back: ${t} = hidden(&s).parse().unwrap(); mix(&mut h, (f != f || back.to_bits() == f.to_bits()) as u64); }`; },
    () => { const t = pick(LONG); return `{ let n = ${int(t, vars, 1)}; let s = format!("{:${pick(["", "", "?", "x", "b", "o", "#x", "+", "050", ">45"])}}", n); mix_text(&mut h, &s); if let Ok(back) = s.parse::<${t}>() { mix(&mut h, (back == n) as u64); } }`; },
    () => { const t = pick(["f32", "f64"]); return `{ let s = format!("${pick(["", "-", "+", "0", "000"])}{}${pick([".", "", ".0", "."])}{}${pick(["", "", "e5", "E-7", "e+30", "e-310", "e300", "e-40"])}", a >> ${below(64)}, b >> ${below(64)}); match hidden(&s).parse::<${t}>() { Ok(f) => mix(&mut h, f.to_bits() as u64), Err(_) => mix(&mut h, 3) } }`; },
    () => { const t = pick(["f32", "f64"]), s = pick(["", ".", "1.", ".5", "-0", "inf", "-infinity", "nan", "1e", "e5", "0x1", "1_000", "+.e1", " 1", "1e400", "-1e-400", "2.2250738585072011e-308", "179769313486231580793728971405301e277", "9007199254740993", "9007199254740992.999999999999999999999999999999999999999999", "0.000000000000000000000000000000000000000000001401298464324817070923729583289916131280261941876515771757057", "1.00000005960464477539062500000000000000000000000000000000001", "8.5899345919999999999999999999999999999999999999999999e9"]); return `match hidden("${s}").parse::<${t}>() { Ok(f) => mix(&mut h, if f != f { 1 } else { f.to_bits() as u64 }), Err(e) => mix_text(&mut h, &e.to_string()) }`; },
    () => { const t = pick(LONG); return `match hidden("${pick(["", "-", "-1", "+7", "340282366920938463463374607431768211455", "340282366920938463463374607431768211456", "-170141183460469231731687303715884105728", "170141183460469231731687303715884105728", "00000000000000000000000000000000000000000000000000012", "12a"])}").parse::<${t}>() { Ok(n) => mix_long(&mut h, n as u128), Err(e) => mix_text(&mut h, &e.to_string()) }`; },
    () => `mix_text(&mut h, &format!("{:?} {:?}", (a as f64 / 3.0, e), [b as f32, 0.1, -2.5e-9]));`,
  ])()));
  out.push(`pub fn t${p}(${params.map((v) => v.join(": ")).join(", ")}) -> u64 {\n    let mut h = 1u64;\n    ${lines.join("\n    ")}\n    h\n}`);
  add(`t${p}`, params.map((v) => v[1]), 10);
}
write(dir, out.join("\n\n") + "\n", calls);
