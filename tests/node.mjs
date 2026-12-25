// node.mjs FOLDER [NAME]: compares NAME.wasm in node with the interpreter's and the native program's answers.
import fs from "node:fs"; import { run } from "./run.mjs";
const dir = process.argv[2], which = process.argv[3] ?? "test", read = (f) => fs.readFileSync(`${dir}/${f}`, "utf8").trim().split("\n");
const calls = JSON.parse(fs.readFileSync(`${dir}/calls.json`)), got = await run(fs.readFileSync(`${dir}/${which}.wasm`), calls);
const interpreted = read("interpreter.txt"), native = read("native.txt"), traps = `${dir}/${which}.traps`;
const isLeftOut = fs.existsSync(traps) ? new Set([...fs.readFileSync(traps, "utf8").matchAll(/`test::(\w+)`/g)].map((m) => m[1])) : new Set();
fs.writeFileSync(`${dir}/node.txt`, got.join("\n") + "\n");
if (interpreted.length !== calls.length || native.length !== calls.length) { console.log("wrong number of answers", calls.length, interpreted.length, native.length); process.exit(1); }
let bad = 0, open = 0, gaps = 0; const names = new Map(), ends = new Map();
calls.forEach((c, i) => {
  const isKnown = /^\d+$/.test(interpreted[i]), isLong = /steps/i.test(interpreted[i]);
  if (!isKnown) { open++; const how = interpreted[i].replace(/\d{5,}/g, "N"); ends.set(how, (ends.get(how) ?? 0) + 1); }
  // The interpreter decides. Where it stopped after many steps, the native program does. Any other end is undefined behavior.
  if (isKnown ? got[i] === interpreted[i] && native[i] === interpreted[i] : !isLong || got[i] === native[i]) return;
  if (isLeftOut.has(c.name) && got[i].startsWith("trap")) { gaps++; return; }
  bad++; names.set(c.name, (names.get(c.name) ?? 0) + 1); if (names.size <= 12 && names.get(c.name) === 1) console.log(`DIFFERENT ${c.name}(${c.args}) wasm ${got[i]} interpreter ${interpreted[i]} native ${native[i]}`);
});
for (const [how, n] of ends) console.log(`the interpreter ended ${n} calls with ${how}`);
console.log(`${which}: ${calls.length} calls, ${open} without an interpreter answer, ${gaps} stopped by something left out, ${bad} different`); process.exit(bad ? 1 : 0);
