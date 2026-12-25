// make.mjs: writes out/js/calls.rt, where each scalar type goes to JavaScript and back: by an import, by a pointer to a function
// that JavaScript passes in, and by a pointer to an `extern "C" fn` of the program's own, which JavaScript may also call.
import fs from "node:fs";
const TYPES = ["u8", "i8", "u16", "i16", "u32", "i32", "u64", "i64", "usize", "isize", "f32", "f64", "bool"];
const out = ['#![targets("x86_64-linux")]', 'unsafe extern "C" {'];
for (const t of TYPES) out.push(`    safe fn js_${t}(x: ${t}) -> ${t};`);
out.push("    safe fn js_mixed(a: u8, b: f64, c: i64, d: *const u32, e: bool, f: i16) -> f32;", "    safe fn js_log(x: u32);", "    safe fn js_text(text: *const u8, size: usize);", "    safe fn js_again(x: u32) -> u32;", "}");
for (const t of TYPES) {
  const bump = t === "bool" ? "!x" : t[0] === "f" ? "x + 1.0" : "x.wrapping_add(1)";
  out.push(`pub fn import_${t}(x: ${t}) -> ${t} { let y = js_${t}(x); ${bump.replace("x", "y")} }`);
  out.push(`pub fn passed_${t}(f: extern "C" fn(${t}) -> ${t}, x: ${t}) -> ${t} { let y = f(x); ${bump.replace("x", "y")} }`);
  out.push(`extern "C" fn own_${t}(x: ${t}) -> ${t} { ${bump} }`);
  out.push(`pub fn own_pointer_${t}() -> extern "C" fn(${t}) -> ${t} { own_${t} }`);
  if (t !== "bool") out.push(`pub fn whole_${t}(x: ${t}) -> f64 { js_${t}(x) as f64 }`, `pub fn whole_own_${t}(x: ${t}) -> f64 { x as f64 }`);
  out.push(`pub fn both_${t}(x: ${t}) -> ${t} { passed_${t}(own_${t}, x) }`);
}
out.push(`static KEPT: u32 = 41;
pub fn mixed(n: u32) -> f32 { js_mixed(n as u8, 0.5, -(n as i64), &raw const KEPT, n > 3, -5) }
pub fn hello(n: u32) { let s = std::format!("hello {n} times"); js_text(s.as_ptr(), s.len()); js_log(n); }
pub fn deep(n: u32) -> u32 { let own = [n; 40]; let below = js_again(n); let mut t = 0u32; for x in own { t = t.wrapping_add(x); } t.wrapping_add(below) }
pub fn sort_by(items: &mut [i32], less: extern "C" fn(i32, i32) -> bool) { items.sort_by(|a, b| if less(*a, *b) { std::cmp::Ordering::Less } else if less(*b, *a) { std::cmp::Ordering::Greater } else { std::cmp::Ordering::Equal }); }
pub fn prints(n: u32) { for i in 0..n { std::println!("line {i} äß"); } std::print!("rest"); }
pub fn refuses() -> u32 { let mut got = 0u32; for _ in 0..6 { let mut v: std::vec::Vec<u8> = std::vec::Vec::new(); if v.try_reserve_exact(1 << 30).is_ok() { got += 1; } std::mem::forget(v); } got }
pub fn each(count: u32, f: extern "C" fn(u32)) { for i in 0..count { f(i); } }
pub fn room(size: usize) -> *mut u8 { let mut v: std::vec::Vec<u8> = std::vec![0u8; size]; let p = v.as_mut_ptr(); std::mem::forget(v); p }
pub fn fails(n: u32) -> u32 { let items = [4u32, 5, 6]; items[(n * n) as usize] }
pub fn dives(n: u32) -> u32 { let own = [n; 200]; let below = if n > 0 { dives(n - 1) } else { 0 }; own[(below % 200) as usize].wrapping_add(below) }
pub fn keeps(n: usize) -> u32 { let mut own = [7u8; 2_000_000]; own[n % 2_000_000] = 1; own.iter().map(|x| *x as u32).sum() }
pub fn cleared(n: usize) -> u32 { let (mut a, mut b, mut c) = ([0u8; 61], [0u16; 31], [0u64; 8]); a[n % 61] = 1; b[n % 31] = 2; c[n % 8] = 4; let mut t = 0u32; for i in 0..61 { t = t * 3 + a[(i * 7 + n) % 61] as u32 + b[(i + n) % 31] as u32 + c[(i * 3 + n) % 8] as u32; t %= 1000003; } t }
pub fn kept() -> u32 { KEPT + OTHER.load(std::sync::atomic::Ordering::Relaxed) }
static OTHER: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(1);
pub fn hashed(n: u32) -> u32 {
    let (mut seed, mut h) = (n, 0u32);
    let (mut map, mut names) = (std::collections::HashMap::new(), std::collections::HashSet::new());
    for i in 0..n {
        seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
        let key = (seed >> 8) % (n + 1);
        if seed >> 30 == 0 { h = h.wrapping_mul(31).wrapping_add(map.remove(&key).unwrap_or(7)); } else if let Some(old) = map.insert(key, i) { h = h.wrapping_mul(31).wrapping_add(old); }
        if names.insert(std::format!("{}", key / 2)) { h = h.wrapping_add(1); }
    }
    for (key, value) in &map { h = h.wrapping_add(*key ^ *value); }
    h.wrapping_add(map.len() as u32)
}
pub fn keyed() -> u64 { std::hash::BuildHasher::hash_one(&std::hash::RandomState::new(), 5u32) }
pub fn wrong(text: &str) -> u32 { text.parse::<u32>().expect("not a number") }`);
fs.mkdirSync(process.argv[2], { recursive: true });
fs.writeFileSync(`${process.argv[2]}/calls.rt`, out.join("\n") + "\n");
// A program that calls nothing, and needs more stack than there is.
fs.writeFileSync(`${process.argv[2]}/alone.rt`, `pub fn alone(n: u32) -> u32 { let mut own = [n; 500_000]; for x in own.iter_mut() { *x = x.wrapping_mul(n) ^ 5; } let mut t = 0u32; for x in own.iter().rev() { t = t.wrapping_mul(3).wrapping_add(*x); } t }\n`);
console.log([...TYPES.flatMap((t) => [`import_${t}`, `passed_${t}`, `own_pointer_${t}`, `both_${t}`, ...(t === "bool" ? [] : [`whole_${t}`, `whole_own_${t}`])]), "mixed", "hello", "deep", "sort_by", "each", "refuses", "prints", "room", "fails", "wrong", "hashed", "keyed", "dives", "cleared", "keeps", "kept"].join());
