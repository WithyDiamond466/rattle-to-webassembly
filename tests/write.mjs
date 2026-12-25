// What the newer generators of random programs share: numbers by chance, and writing the files that check-heap.sh reads.
import fs from "node:fs";
export const INTS = ["u8", "i8", "u16", "i16", "u32", "i32", "u64", "i64"], width = (t) => +t.slice(1);

export function chance(seedArg, salt) {
  let seed = (BigInt(seedArg) + BigInt(salt)) * 0x9E3779B97F4A7C15n & (1n << 64n) - 1n || 1n;
  const next = () => { seed ^= seed << 13n & (1n << 64n) - 1n; seed ^= seed >> 7n; seed ^= seed << 17n & (1n << 64n) - 1n; return seed; };
  const below = (n) => Number((next() >> 11n) % BigInt(n));
  return { next, below, pick: (list) => list[below(list.length)], times: (n, f) => Array.from({ length: n }, (_, i) => f(i)) };
}

// lib.rt, main.rt (the same with a native main that prints each answer), calls.txt and calls.json. An argument is an integer's bits.
export function write(dir, source, calls) {
  fs.mkdirSync(dir, { recursive: true });
  const head = '#![targets("x86_64-linux")]\n\n', given = (t, a) => t[0] === "i" ? `(${a}u${width(t)} as ${t})` : `${a}${t}`, parts = [];
  const prints = calls.map((c) => `    println!("{}", ${c.name}(${c.args.map((a, i) => given(c.params[i], a)).join(", ")}));`);
  for (let i = 0; i < prints.length; i += 100) parts.push(prints.slice(i, i + 100));
  fs.writeFileSync(`${dir}/lib.rt`, head + source);
  fs.writeFileSync(`${dir}/main.rt`, head + source + parts.map((q, i) => `\nfn part${i}() {\n${q.join("\n")}\n}\n`).join("") + `\nfn main() {\n${parts.map((_, i) => `    part${i}();`).join("\n")}\n}\n`);
  fs.writeFileSync(`${dir}/calls.txt`, calls.map((c) => [c.name, ...c.args].join(" ")).join("\n") + "\n");
  fs.writeFileSync(`${dir}/calls.json`, JSON.stringify(calls));
  console.log(`${calls.length} calls`);
}
