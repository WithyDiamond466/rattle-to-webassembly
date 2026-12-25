// Loads a module that rwasm wrote, and passes functions, strings and arrays to it.
//
//   const it = await load(bytes, { log: (x) => console.log(x) });   // the `extern "C"` functions, by their names
//   const f = it.pass((x) => x * 2, ["i32"], "i32");                // for a parameter of type `extern "C" fn(i32) -> i32`
//   it.exports.each(f, 10);
//
// Pointers, `usize` and lengths are numbers, `u64` and `i64` are BigInts, and a large `u32` or `u64`
// result looks negative (`x >>> 0`, `BigInt.asUintN(64, x)`).
const CODES = { i32: 0x7f, i64: 0x7e, f32: 0x7d, f64: 0x7c };

// `print(line, file)` gets each line that `println!` (file 1) and `eprintln!` (file 2) print. Without it they go to the console.
export async function load(bytes, env = {}, print = (line, file) => (file === 2 ? console.error : console.log)(line)) {
  const lines = ["", "", ""], decoders = [0, 1, 2].map(() => new TextDecoder()); let errors = "";
  const write = (file, at, size) => {
    const text = decoders[file].decode(new Uint8Array(exports.memory.buffer, at, size).slice(), { stream: true });
    if (file === 2) errors += text;
    const all = (lines[file] + text).split("\n"); lines[file] = all.pop();
    for (const line of all) print(line, file);
  };
  // What a RandomState gets its keys from. The browser gives 65536 bytes at a time.
  const random = (at, size) => { for (let done = 0; done < size; done += 65536) crypto.getRandomValues(new Uint8Array(exports.memory.buffer, at + done, Math.min(size - done, 65536))); };
  const { instance } = await WebAssembly.instantiate(bytes, { env: { write, random, ...env } }), { exports } = instance, positions = new Map();
  return {
    exports,
    // The program's memory. A view is good until the program takes more memory, so ask again after each call.
    bytes: (at, size) => new Uint8Array(exports.memory.buffer, at, size),
    // Prints what `print!` left in a line that has no end yet.
    flush() { for (const file of [1, 2]) if (lines[file]) { print(lines[file], file); lines[file] = ""; } },
    // What a panic said, after a call stopped with an error, or "" if it said nothing.
    message() {
      if (exports.stack?.value < 1024) return `${errors}the stack is full: the calls go too deep, or keep too much. rwasm's --stack=KIB makes it larger.`;
      const at = exports.message?.value; if (!at) return errors;
      const [text, size] = new Uint32Array(exports.memory.buffer, at, 2);
      return errors + new TextDecoder().decode(new Uint8Array(exports.memory.buffer, text, size).slice());
    },
    // The number that the program knows a JavaScript function by. The same function with the same types gets the same one.
    pass(f, parameters, result) {
      if (!exports.functions) throw new Error("the program calls no function pointer");
      const types = `${parameters}>${result ?? ""}`, known = positions.get(f) ?? new Map();
      positions.set(f, known);
      if (!known.has(types)) { known.set(types, exports.functions.grow(1)); exports.functions.set(known.get(types), typed(f, parameters, result)); }
      return known.get(types);
    },
  };
}

// A table takes only functions of WebAssembly, so this is a module that imports `f` and gives it back with a type.
function typed(f, parameters, result) {
  const list = (types) => [types.length, ...types.map((it) => CODES[it])];
  const type = [1, 0x60, ...list(parameters), ...list(result ? [result] : [])];
  const module = [0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, 1, type.length, ...type, 2, 7, 1, 1, 0x6d, 1, 0x66, 0, 0, 7, 5, 1, 1, 0x66, 0, 0];
  return new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array(module)), { m: { f } }).exports.f;
}
