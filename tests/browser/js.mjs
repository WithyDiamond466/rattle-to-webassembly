// js.mjs KIND calls.wasm rattle.mjs run.mjs alone.wasm: the calls between JavaScript and Rattle of tests/js, in a browser engine.
import fs from "node:fs";
const pw = await import(process.env.PLAYWRIGHT ?? "playwright-core");
const [kind, wasm, helper, tests, alone] = process.argv.slice(2), { chromium, webkit, firefox } = pw.default ?? pw;
const browser = kind === "chromium" ? await chromium.launch({ executablePath: process.env.CHROMIUM, args: ["--no-sandbox"] }) : await (kind === "webkit" ? webkit : firefox).launch();
const page = await browser.newPage(), plain = (f) => fs.readFileSync(f, "utf8").replaceAll("export ", "");
const { checks, failed } = await page.evaluate(async ([helper, tests, wasm, alone]) => {
  const load = new Function(`${helper}; return load`)(), run = new Function(`${tests}; return run`)();
  const bytes = (it) => Uint8Array.from(atob(it), (c) => c.charCodeAt(0));
  return run(bytes(wasm), load, bytes(alone));
}, [plain(helper), plain(tests), fs.readFileSync(wasm).toString("base64"), fs.readFileSync(alone).toString("base64")]);
console.log(kind, browser.version(), `js ${checks} checks, ${failed.length} failed`, failed.slice(0, 5).join("; "));
await browser.close(); process.exit(failed.length || !checks ? 1 : 0);
