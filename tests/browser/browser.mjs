// browser.mjs KIND FOLDER..: runs each folder's test.wasm in WebKit (Safari's engine), Chromium or Firefox, and compares
// the answers with interpreter.txt. Then times sum_to, if the module has it.
import fs from "node:fs";
const pw = await import(process.env.PLAYWRIGHT ?? "playwright-core");
const [kind, ...folders] = process.argv.slice(2), { chromium, webkit, firefox } = pw.default ?? pw;
const browser = kind === "chromium" ? await chromium.launch({ executablePath: process.env.CHROMIUM, args: ["--no-sandbox"] }) : await (kind === "webkit" ? webkit : firefox).launch();
const page = await browser.newPage(), code = fs.readFileSync(new URL("./run.mjs", import.meta.url), "utf8").replace("export ", "");
let bad = 0;
for (const folder of folders) {
  const calls = JSON.parse(fs.readFileSync(`${folder}/calls.json`)), want = fs.readFileSync(`${folder}/interpreter.txt`, "utf8").trim().split("\n");
  const got = await page.evaluate(async ([code, wasm, calls]) => {
    const run = new Function(`${code}; return run`)();
    return run(Uint8Array.from(atob(wasm), (c) => c.charCodeAt(0)), calls);
  }, [code, fs.readFileSync(`${folder}/test.wasm`).toString("base64"), calls]);
  const wrong = calls.filter((_, i) => /^\d+$/.test(want[i]) && got[i] !== want[i]).length, open = want.filter((w) => !/^\d+$/.test(w)).length;
  bad += wrong + (got.length !== calls.length);
  console.log(kind, browser.version(), folder.replace(/.*\//, ""), `${calls.length} calls, ${open} without an interpreter answer, ${wrong} different`);
}
await browser.close(); process.exit(bad ? 1 : 0);
