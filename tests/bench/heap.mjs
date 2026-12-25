// The programs of heap.rt, as one would write them in JavaScript.
const chance = (s) => (s.seed = Math.imul(s.seed, 1664525) + 1013904223 >>> 0) >>> 8, mix = (h, x) => Math.imul(h ^ x, 16777619) >>> 0;

export function vectors(n) {
  const s = { seed: n }, first = []; let h = 1;
  for (let i = 0; i < n; i++) first.push(chance(s) % 100000);
  first.sort((a, b) => a - b);
  const all = first.filter((x, i) => i === 0 || x !== first[i - 1]).filter((x) => x % 3 !== 0), other = all.map((x) => (x * 7) % 1000);
  for (let i = 0; i < all.length; i++) h = mix(h, all[i] + other[all.length - 1 - i]);
  return h;
}

export function maps(n) {
  const s = { seed: n }, map = new Map(); let h = 1;
  for (let i = 0; i < n; i++) map.set(chance(s) % (n * 2), i);
  for (let i = 0; i < n; i++) { const x = map.get(chance(s) % (n * 2)); if (x !== undefined) h = mix(h, x); }
  for (let i = 0; i < n >> 1; i++) { const k = chance(s) % (n * 2), x = map.get(k); if (x !== undefined) { map.delete(k); h = mix(h, x); } }
  // A Map has the order in which things came, so this sorts.
  for (const [k, x] of [...map].sort((a, b) => a[0] - b[0])) h = mix(h, k ^ x);
  return h;
}

export function strings(n) {
  const s = { seed: n }, names = []; let text = "";
  for (let i = 0; i < n; i++) { if (i > 0) text += i % 10 === 0 ? ";" : ","; text += "item"; text += String(chance(s) % 100000); }
  let h = text.length;
  for (const line of text.split(";")) for (const word of line.split(",")) {
    const x = parseInt(word.slice(4), 10); if (!Number.isNaN(x)) h = mix(h, x);
    if (word.endsWith("7")) names.push(word.toUpperCase());
  }
  return mix(h, names.join(" ").length);
}

const plant = (depth, value) => depth === 0 ? null : { value, left: plant(depth - 1, value * 2), right: plant(depth - 1, value * 2 + 1) };
const count = (tree, h) => tree ? count(tree.right, mix(count(tree.left, h), tree.value)) : h;
export function boxes(n) { let h = 1; for (let i = 0; i < n; i++) h = count(plant(9, i % 7 + 1), h); return h; }

const NUMBER = 0, INPUT = 1, ADD = 2, TIMES = 3, LESS = 4;
function term(depth, s) {
  const kind = chance(s) % (depth === 0 ? 2 : 8);
  if (kind === 0) return { kind: NUMBER, number: chance(s) % 100 / 8, a: null, b: null };
  if (kind === 1) return { kind: INPUT, number: 0, a: null, b: null };
  if (kind === 7) return { kind: LESS, number: 0, a: term(depth - 1, s), b: null };
  const a = term(depth - 1, s); return { kind: kind < 5 ? ADD : TIMES, number: 0, a, b: term(depth - 1, s) };
}
function value(it, x) {
  switch (it.kind) {
    case NUMBER: return it.number;
    case INPUT: return x;
    case ADD: return value(it.a, x) + value(it.b, x);
    case TIMES: return value(it.a, x) * value(it.b, x) * 0.125;
    default: return 0.5 - value(it.a, x);
  }
}
export function formulas(n) {
  const s = { seed: n }; let h = 1;
  for (let k = 0; k < n; k++) { const it = term(7, s); let sum = 0; for (let i = 0; i < 20; i++) sum += value(it, i * 0.25); h = mix(h, Math.max(-(2 ** 31), Math.min(2 ** 31 - 1, Math.trunc(sum * 0.0009765625)))); }
  return h;
}

export function decimals(n) {
  const s = { seed: n }; let h = 1;
  for (let i = 0; i < n; i++) { const x = chance(s) / (i % 1000 + 1), text = String(x); h = mix(h, text.length); if (parseFloat(text) === x) h = mix(h, 1); }
  return h;
}
