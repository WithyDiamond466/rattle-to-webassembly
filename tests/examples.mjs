// examples.mjs PAGES NATIVE.txt: runs the pages of examples/ as far as that goes without a browser. The scripts that page.mjs put in
// load the modules, and each program does what it says: words.rt as its native twin, whose output is NATIVE.txt.
import fs from "node:fs";
const [pages, native] = process.argv.slice(2), failed = []; let checks = 0;
const same = (what, got, wanted) => { checks++; if (got !== wanted) failed.push(`${what}:\n${got}\nand not\n${wanted}`); };
async function program(name, lines) {
  const script = fs.readFileSync(`${pages}/${name}.html`, "utf8").match(/<script type="module">([^]*?)<\/script>/)[1];
  await import(`data:text/javascript;base64,${Buffer.from(script).toString("base64")}`);
  return globalThis.program({}, (line) => lines.push(line));
}

const printed = [], words = await program("words", printed); words.exports.main(); words.flush();
same("words", printed.join("\n") + "\n", fs.readFileSync(native, "utf8"));

const { exports: life } = await program("life", []), width = 30, height = 20, world = life.new_world(width, height, 7);
const alive = () => [...new Uint32Array(life.memory.buffer, life.paint(world), width * height)].map((it) => (it >> 8 & 255) === 255);
let wanted = alive(); same("a quarter of the cells starts alive", wanted.filter(Boolean).length > 100 && wanted.filter(Boolean).length < 200, true);
for (let round = 0; round < 50; round++) {
  if (round === 25) { life.touch(world, 29, 18); for (const y of [18, 19, 0]) for (const x of [29, 0, 1]) wanted[y * width + x] = true; }
  wanted = wanted.map((was, at) => {
    let around = 0;
    for (const down of [-1, 0, 1]) for (const right of [-1, 0, 1]) if (down || right) around += wanted[(Math.floor(at / width) + down + height) % height * width + (at % width + right + width) % width];
    return around === 3 || (was && around === 2);
  });
  life.step(world); same(`life, round ${round}`, String(alive()), String(wanted));
}

const lines = [], { exports: bill } = await program("bill", lines), at = bill.room(1000);
const { written } = new TextEncoder().encodeInto("tea 3 2.25\n\npear 10 0.1\nx y 1\nsolo\nsoup 1 abc\nßü 2 1e3", new Uint8Array(bill.memory.buffer, at, 1000));
bill.bill(at, written);
same("bill", lines.join("\n"), `tea            3 x     2.25       6.75
pear          10 x     0.10       1.00
line 4: y: invalid digit found in string
line 5: needs a name, how many, and a price
line 6: abc: invalid float literal
ßü             2 x  1000.00    2000.00
total                          2007.75`);
console.log(failed.slice(0, 5).join("\n")); console.log(`examples: ${checks} checks, ${failed.length} failed`); process.exit(failed.length ? 1 : 0);
