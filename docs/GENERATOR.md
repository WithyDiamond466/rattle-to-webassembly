# The generator

This is the tested part: it turns a Rattle program into a WebAssembly module with 32-bit memory. Only its writer has a
proof ([PROVING.md](PROVING.md)). For the two modules with a proof of their own, see [ONE-MODULE.md](ONE-MODULE.md).

## From a program to a page
`scripts/page.sh PROGRAM.rt [PAGE.html]` makes one HTML file with the module inside. It opens from the disk, without a server.
- A program with a `main` gets a page that runs it and shows what it prints, and a panic in red. `examples/words.rt` is one.
- If `PROGRAM.html` lies beside the source, that is the page. `const it = await program(env, print)` loads the module, and `it.exports` has every `pub fn` that starts a line. `examples/life.rt` draws on a canvas, and `examples/bill.rt` reads text that was typed and prints decimals.

`scripts/compile.sh SOURCE.rt NAME[,NAME].. OUTPUT.wasm` makes only the module (source below `tests/`, `gen/` or `out/`, output below `out/`). The top of `js/rattle.mjs` says how to load it.

It keeps the run-time checks on, as Rust does. `--unchecked` leaves them out, which only a proof makes safe.

## What works
Whole numbers to 128 bits, `f32`/`f64`, both also printed and read as text. Structs, enums, arrays, slices, vectors of 16, 32 and 64 bytes, generics, traits. `Vec`, `Box`, `String`, `Rc`, `RefCell`, `BTreeMap`, `HashMap`, `HashSet`, sorting, `format!`. Closures, function pointers, `dyn`. `println!`. Panics with their text and line.

- **Enums** with several variants live in locals if they have at most 8 parts and parts that overlap have the same size. Others live in memory.
- **The stack** is 1 MiB, or what `--stack=KIB` of rwasm says. A program that needs more stops, and `message()` says that the stack is full. Only modules that could need more have the check.
- **Hash maps** need nothing from outside. Only `RandomState` asks for random bytes, by an import `random` that `js/rattle.mjs` fills from the browser.
- **JavaScript functions**, both ways: `unsafe extern "C" { safe fn log(x: u32); }` is an import `env.log`, and a parameter `extern "C" fn(i32) -> i32` takes a JavaScript function through `pass`. Pointers and `usize` are JavaScript numbers, 64-bit integers are BigInts.

## What is missing
- Compile error, or a trap with `--trap`: threads; files, time and the network; large structs, enums with several variants, 128-bit integers or several values passed by value to or from JavaScript; `dyn` methods that have generic arguments of their own.
- After a panic, or a JavaScript exception thrown through the program, load the module again.
- Memory never shrinks, and a view of it is dead once it grows.
- No debug names, no source maps, no Cargo-like build, one source file per module.
- Frames are larger than they have to be: a function that keeps a 200-number array and calls itself takes about three times the array for each call.

## How it fits together
1. `rattle bodies` (unchanged compiler) writes a crate's MIR. For proved code, `rattle verdict --mir` does.
2. `out/ropt` is the compiler's own O3 optimizer with one number changed (`FEW_TURNS` 16 and not 8). It copies small functions in, turns generic code into plain code, and links in our allocator.
3. `out/rwasm` writes the module. `gen/wasmgen` is 6,900 lines: `function.rt` MIR to graph, `graph.rt` value graph, `emit.rt` graph to wasm, `ops.rt` scalars, `long.rt` 128 bits, `vector.rt` SIMD, `indirect.rt` pointers, `dyn` and JavaScript, `types.rt` what is held in locals, `scan.rt`, `statics.rt`, `writer.rt` bytes, `lib.rt` the module and the stack's check.
4. `gen/rtlib`: operations that wasm lacks. `gen/wasmheap`: the allocator, 112 sizes and free lists. `gen/rinterp`: the interpreter for the tests. `gen/rdump FILE.rtm NAME`: prints MIR.
5. Pointers are 64 bits inside, as in the x86-64 MIR that it reads, and 32 in addresses. The stack grows down to 1 KiB, then come statics, then the heap by `memory.grow`. A function pointer is a position in the exported table `functions`. The head of `indirect.rt` has the layout of `dyn` tables.

## How it was tested
Three ways: our module (built twice, with nearly all calls and at O3), the compiler's own MIR interpreter on MIR that nothing optimized, and the release compiler's native program.
- Whole numbers 11,280 calls a seed, memory and vectors 22,539, heap programs 217, 128-bit integers and numbers as text 408, enums 336. No difference.
- Calls between JavaScript and Rattle, hash maps and the stack's end: 7,479 checks. The examples: 53 checks.
- Chromium 149, WebKit 26.6 (also without its compilers) and Firefox 155: no difference. The scripts in `tests/browser` need Playwright and are not part of `test.sh`.
- 76 broken generators and allocators: 74 noticed. Numbers 13 and 67 can't be noticed today (see `scripts/mutants.sh`), so the float minimum and maximum of MIR are untested. The unbroken generator passes the same tests.
- Results that are NaN are not compared: MIR and wasm both leave their bits open.

## Speed
Best ms of 5 rounds, in turns on one ARM machine. Smaller is better. The same source is compiled as Rattle and as Rust (`-O3`, LTO, SIMD, run-time checks on in both), beside plain JavaScript that does the same (`tests/bench`). All give the same answers.

| | Chromium: JavaScript | Rattle | Rust | WebKit: JavaScript | Rattle | Rust |
|---|---|---|---|---|---|---|
| vectors | 2.929 | 0.394 | 0.232 | 2.214 | 0.339 | 0.217 |
| maps | 0.609 | 0.551 | 0.506 | 0.420 | 0.594 | 0.448 |
| strings | 0.390 | 0.229 | 0.146 | 0.458 | 0.226 | 0.137 |
| boxes | 0.299 | 0.240 | 0.346 | 0.193 | 0.250 | 0.353 |
| formulas | 0.141 | 0.078 | 0.096 | 0.122 | 0.087 | 0.105 |
| decimals | 0.166 | 0.259 | 0.322 | 0.173 | 0.269 | 0.280 |

In WebKit without its compilers, as in Lockdown Mode, plain JavaScript is faster than both in all but `vectors`, where Rust is a little faster than JavaScript.

## Commands
- `scripts/check.sh SEED`, `check-memory.sh SEED [PROGRAMS]`, `[KIND=long|choice] [CHECKS=1] check-heap.sh SEED [PROGRAMS]`, `check-js.sh`, `check-examples.sh`, `pose.sh`: the parts of `test.sh`, for more seeds.
- `scripts/test.sh --all`: also the proofs and the broken generators, about 10 minutes on 8 cores.
- `scripts/mutants.sh [FROM TO]`: the broken generators, after `test.sh`.
- `scripts/prove.sh PACKAGE [--no-cache]`: any proof package, in the sandbox.
- `scripts/pose-proved.sh`: makes the two proved modules again, from the MIR that the compiler verified.
- `scripts/wrong-proofs.py [NUMBER..]`: the broken sources and proofs. `scripts/refuses.py`, `scripts/meaning.py`: the broken modules, and the instructions against an engine, as `one-module.sh` calls them.
- `scripts/dev.sh specs/FILE.antt`: checks one proof file in seconds, for work on the proofs. `scripts/optimizer-proved.py logic`, then `contracts`, then `theorem`: the optimizer's proofs, about 40 minutes in all.
- `tests/bench/bench.mjs webkit|chromium|node ROUNDS NAME=FILE.wasm..`: the speed of heap programs. `tests/bench/rust.sh OUTPUT.wasm` makes the Rust one. The top of each says what it needs.

One command takes at most 8 cores and 32 GB, where systemd can hold it to that (`CORES`, `MEMORY`, see `scripts/paths.sh`).
