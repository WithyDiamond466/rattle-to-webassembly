// The calls of calls.json on a module, in any JavaScript engine. Gives each result's bits, or the trap.
export async function run(bytes, calls) {
  const { instance } = await WebAssembly.instantiate(bytes, { env: { write() {}, random() {} } }), out = [];
  const view = new DataView(new ArrayBuffer(8));
  const float = (t, a) => { if (t === "f32") { view.setUint32(0, Number(a)); return view.getFloat32(0); } view.setBigUint64(0, BigInt(a)); return view.getFloat64(0); };
  const bits = (t) => t === "bool" ? 1 : +t.slice(1);
  for (const { name, params, result, args } of calls) {
    const given = args.map((a, i) => { if (params[i][0] === "f") return float(params[i], a); const n = params[i][0] === "i" ? BigInt.asIntN(bits(params[i]), BigInt(a)) : BigInt(a); return bits(params[i]) === 64 ? n : Number(n); });
    try {
      const raw = BigInt(instance.exports[name](...given)), value = BigInt.asUintN(bits(result), raw);
      // A narrow result has to be normalized, not only right in its low bits.
      const held = result[0] === "i" ? BigInt.asIntN(bits(result), raw) : BigInt.asUintN(bits(result), raw);
      out.push(bits(result) >= 32 || held === raw ? String(value) : `not normalized: ${raw}`);
    } catch (error) { out.push(`trap: ${error.message}`); }
  }
  return out;
}
