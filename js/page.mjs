// page.mjs PAGE.html MODULE.wasm OUTPUT.html NAME: puts a module and its loader into a page, before the page's first script. See scripts/page.sh.
import fs from "node:fs";
const [page, module, output, name] = process.argv.slice(2), html = fs.readFileSync(page, "utf8").replaceAll("PROGRAM", () => name);
const loader = fs.readFileSync(new URL("rattle.mjs", import.meta.url), "utf8").replace("export async function load", "async function load");
const first = html.indexOf("<script"); if (first < 0) { console.error(`${page} has no script`); process.exit(1); }
const own = `<script type="module">
${loader}
const module = Uint8Array.from(atob("${fs.readFileSync(module).toString("base64")}"), (it) => it.charCodeAt(0));
globalThis.program = (env, print) => load(module, env, print);
</script>
`;
fs.writeFileSync(output, html.slice(0, first) + own + html.slice(first));
