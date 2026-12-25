// bench.mjs KIND ROUNDS NAME=FILE.wasm..: the programs of heap.rt in each module, and in JavaScript, in turns, in WebKit or Chromium, or in
// node if KIND is node. JSC_useJIT=0 gives WebKit's slow mode, as in Safari's Lockdown Mode. SHARE makes every program smaller, for that.
// PLAYWRIGHT names the module that starts the browsers, and CHROMIUM the browser's file, if Playwright doesn't know it.
import fs from "node:fs";
const [kind, rounds, ...files] = process.argv.slice(2), read = (f) => fs.readFileSync(new URL(f, import.meta.url), "utf8").replaceAll("export ", "");
const SIZES = { vectors: 20000, maps: 5000, strings: 5000, boxes: 40, formulas: 60, decimals: 3000 };
const all = files.map((it) => { const [name, file] = it.split("="); return [name, fs.readFileSync(file).toString("base64")]; });

async function run([script, modules, sizes, rounds, share]) {
  const own = new Function(`${script}; return { ${Object.keys(sizes).join(", ")} }`)(), ways = { JavaScript: own }, out = {};
  for (const [name, code] of modules) {
    const { instance } = await WebAssembly.instantiate(Uint8Array.from(atob(code), (c) => c.charCodeAt(0)), { env: { write() {} } }); ways[name] = instance.exports;
  }
  for (const [program, size] of Object.entries(sizes)) {
    const n = Math.max(1, Math.floor(size * share)), row = out[program] = {}, wanted = own[program](n) >>> 0;
    for (const [name, way] of Object.entries(ways)) { row[name] = { ms: [], same: way[program](n) >>> 0 === wanted }; const from = performance.now(); while (performance.now() - from < 250) way[program](n); }
    // In turns, so that none gets the better moment.
    for (let r = 0; r < rounds; r++) for (const [name, way] of Object.entries(ways)) {
      const from = performance.now(); let took = 0, times = 0; while (took < 60) { way[program](n); times++; took = performance.now() - from; } row[name].ms.push(took / times);
    }
  }
  return out;
}

const given = [read("heap.mjs"), all, SIZES, +rounds, +(process.env.SHARE ?? 1)]; let result, version = process.version;
if (kind === "node") result = await run(given);
else {
  const pw = await import(process.env.PLAYWRIGHT ?? "playwright-core"), { chromium, webkit, firefox } = pw.default ?? pw;
  const browser = kind === "chromium" ? await chromium.launch({ executablePath: process.env.CHROMIUM, args: ["--no-sandbox"] }) : await (kind === "webkit" ? webkit : firefox).launch();
  version = browser.version(); result = await (await browser.newPage()).evaluate(`(${run})(${JSON.stringify(given)})`); await browser.close();
}
console.log(kind, version, process.env.JSC_useJIT === "0" ? "slow mode" : "", `best ms of ${rounds} rounds, and the middle one`);
const names = Object.keys(Object.values(result)[0]); console.log("".padEnd(10), ...names.map((n) => n.padStart(20)));
let bad = 0;
for (const [program, row] of Object.entries(result)) console.log(program.padEnd(10), ...names.map((n) => { const s = row[n].ms.sort((a, b) => a - b); bad += !row[n].same; return `${s[0].toFixed(3)} ${s[s.length >> 1].toFixed(3)}${row[n].same ? "" : " WRONG"}`.padStart(20); }));
process.exit(bad ? 1 : 0);
