// make.mjs FOLDER SEED PROGRAMS: writes lib.rt (functions), main.rt (the same with a native main), calls.txt and calls.json.
// Every operator on every integer type at its edges, then random programs with nested loops, branches, matches and calls.
import fs from "node:fs";
const [dir, seedArg = "1", programs = "40"] = process.argv.slice(2);
let seed = BigInt(seedArg) * 0x9E3779B97F4A7C15n & (1n << 64n) - 1n || 1n;
const next = () => { seed ^= seed << 13n & (1n << 64n) - 1n; seed ^= seed >> 7n; seed ^= seed << 17n & (1n << 64n) - 1n; return seed; };
const below = (n) => Number(next() % BigInt(n)), pick = (list) => list[below(list.length)];
const TYPES = ["u8", "i8", "u16", "i16", "u32", "i32", "u64", "i64"], width = (t) => +t.slice(1), signed = (t) => t[0] === "i";
const mask = (t) => (1n << BigInt(width(t))) - 1n;
const literal = (t, bits) => { bits &= mask(t); return signed(t) && bits >> BigInt(width(t) - 1) ? `(${bits - (1n << BigInt(width(t)))}${t})` : `${bits}${t}`; };
const edges = (t) => [0n, 1n, 2n, 7n, mask(t), mask(t) - 1n, 1n << BigInt(width(t) - 1), (1n << BigInt(width(t) - 1)) - 1n, next() & mask(t), next() & mask(t)];
const source = [], calls = [];
const add = (name, params, result, body, argLists) => { source.push(`pub fn ${name}(${params.map((t, i) => `a${i}: ${t}`).join(", ")}) -> ${result} {\n${body}\n}\n`); for (const args of argLists) calls.push({ name, params, result, args: args.map(String) }); };
const pairs = (t) => edges(t).flatMap((a) => edges(t).slice(0, 8).map((b) => [a, b]));

for (const t of TYPES) {
  for (const op of ["wrapping_add", "wrapping_sub", "wrapping_mul"]) add(`${t}_${op}`, [t, t], t, `    a0.${op}(a1)`, pairs(t));
  for (const [name, op] of [["and", "&"], ["or", "|"], ["xor", "^"]]) add(`${t}_${name}`, [t, t], t, `    a0 ${op} a1`, pairs(t));
  for (const [name, op] of [["eq", "=="], ["ne", "!="], ["lt", "<"], ["le", "<="], ["gt", ">"], ["ge", ">="]]) add(`${t}_${name}`, [t, t], "bool", `    a0 ${op} a1`, pairs(t));
  for (const op of ["wrapping_div", "wrapping_rem"]) add(`${t}_${op}`, [t, t], t, `    a0.${op}(a1)`, pairs(t).filter(([, b]) => b));
  for (const op of ["wrapping_shl", "wrapping_shr"]) add(`${t}_${op}`, [t, "u32"], t, `    a0.${op}(a1)`, edges(t).flatMap((a) => [0n, 1n, 7n, 8n, 31n, 33n, 63n, 100n].map((b) => [a, b])));
  add(`${t}_not`, [t], t, "    !a0", edges(t).map((a) => [a]));
  for (const to of TYPES) add(`${t}_as_${to}`, [t], to, `    a0 as ${to}`, edges(t).map((a) => [a]));
}

const expression = (vars, t, depth) => {
  const own = vars.filter((v) => v.t === t);
  if (depth <= 0 || below(5) === 0) return own.length && below(4) ? pick(own).n : literal(t, pick(edges(t)));
  const sub = (u = t) => expression(vars, u, depth - 1);
  switch (below(9)) {
    case 0: case 1: return `(${sub()}).${pick(["wrapping_add", "wrapping_sub", "wrapping_mul"])}(${sub()})`;
    case 2: return `(${sub()} ${pick(["&", "|", "^"])} ${sub()})`;
    case 3: return `(${sub()}).${pick(["wrapping_shl", "wrapping_shr"])}(${sub("u32")})`;
    case 4: return `(${sub()}).${pick(["wrapping_div", "wrapping_rem"])}(${sub()} | 1${t})`;
    case 5: { const from = pick(TYPES); return `((${sub(from)}) as ${t})`; }
    case 6: return `(if ${test(vars, depth - 1)} { ${sub()} } else { ${sub()} })`;
    case 7: return `(!${sub()})`;
    default: return own.length ? pick(own).n : sub();
  }
};
const test = (vars, depth) => { const t = pick(TYPES); return `(${expression(vars, t, depth)}) ${pick(["==", "!=", "<", "<=", ">", ">="])} (${expression(vars, t, depth)})`; };
const made = [];
for (let p = 0; p < +programs; p++) {
  const params = Array.from({ length: 1 + below(3) }, () => pick(TYPES)), result = pick(TYPES);
  let id = 0, out = "", indent = "    ";
  const vars = params.map((t, i) => ({ n: `a${i}`, t, fixed: true })), line = (s) => { out += indent + s + "\n"; };
  for (let i = 0; i < 4; i++) { const t = pick(TYPES), n = `v${id++}`; line(`let mut ${n}: ${t} = ${expression(vars, t, 2)};`); vars.push({ n, t }); }
  const nested = (depth, labels, budget, last) => { indent += "    "; block(depth, labels, budget); if (last) line(last); indent = indent.slice(4); };
  const block = (depth, labels, budget) => {
    for (let count = 1 + below(4); count; count--) {
      const target = pick(vars.filter((v) => !v.fixed)), kind = below(depth ? 9 : 4);
      if (kind === 3 && p % 4 && made.length && budget < 10) {
        const f = pick(made), call = `${f.name}(${f.params.map((t) => expression(vars, t, 1)).join(", ")})`;
        line(`${target.n} = ${call}${target.t === f.result ? "" : ` as ${target.t}`};`);
      } else if (kind < 4) line(`${target.n} = ${expression(vars, target.t, 3)};`);
      else if (kind < 6) {
        line(`if ${test(vars, 2)} {`);
        nested(depth - 1, labels, budget, labels.length && !below(3) ? `${pick(["break", "continue"])} '${pick(labels)};` : "");
        if (below(2)) { line("} else {"); nested(depth - 1, labels, budget); }
        line("}");
      } else if (kind === 6) {
        const v = pick(vars), used = new Set(); line(`match ${v.n} {`); indent += "    ";
        for (let arm = 0; arm < 3; arm++) {
          const keys = [...new Set([pick(edges(v.t)), pick(edges(v.t))].map((k) => literal(v.t, k).replace(/[()]/g, "")))].filter((k) => !used.has(k));
          keys.forEach((k) => used.add(k)); if (!keys.length) continue;
          line(`${keys.join(" | ")} => {`); nested(depth - 1, labels, budget); line("}");
        }
        line("_ => {"); nested(depth - 1, labels, budget); line("}"); indent = indent.slice(4); line("}");
      } else if (budget < 20) {
        const n = `i${id++}`, trips = 2 + below(5); line(`let mut ${n}: u32 = 0;`); line(`'${n}: while ${n} < ${trips} {`);
        indent += "    "; line(`${n} += 1;`); indent = indent.slice(4);
        vars.push({ n, t: "u32", fixed: true }); nested(depth - 1, [...labels, n], budget * trips); vars.splice(vars.findIndex((v) => v.n === n), 1); line("}");
      }
    }
  };
  block(3, [], 1);
  line(vars.filter((v) => v.n[0] === "v").reduce((sum, v) => `${sum}.wrapping_mul(31).wrapping_add(${v.n} as ${result})`, literal(result, 17n)));
  const f = { name: `p${p}`, params, result };
  source.push(`pub fn ${f.name}(${params.map((t, i) => `a${i}: ${t}`).join(", ")}) -> ${result} {\n${out}}\n`); // Only every fourth is called, and those call none, so that no run is long.
  if (p % 4 === 0) made.push(f);
  for (let c = 0; c < 12; c++) calls.push({ ...f, args: params.map((t) => String(pick(edges(t)))) });
}
fs.mkdirSync(dir, { recursive: true });
const head = '#![targets("x86_64-linux")]\n\n', text = source.join("\n");
fs.writeFileSync(`${dir}/lib.rt`, head + text);
const prints = calls.map((c) => `    println!("{}", ${c.name}(${c.args.map((a, i) => literal(c.params[i], BigInt(a))).join(", ")}) as u64${c.result === "bool" || width(c.result) === 64 ? "" : ` & ${mask(c.result)}`});`);
const parts = []; for (let i = 0; i < prints.length; i += 200) parts.push(prints.slice(i, i + 200));
fs.writeFileSync(`${dir}/main.rt`, head + text + parts.map((p, i) => `\nfn part${i}() {\n${p.join("\n")}\n}\n`).join("") + `\nfn main() {\n${parts.map((_, i) => `    part${i}();`).join("\n")}\n}\n`);
fs.writeFileSync(`${dir}/calls.txt`, calls.map((c) => [c.name, ...c.args].join(" ")).join("\n") + "\n");
fs.writeFileSync(`${dir}/calls.json`, JSON.stringify(calls));
console.log(`${source.length} functions, ${calls.length} calls`);
