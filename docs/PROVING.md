# What a proof of the generator takes

**For the two pose modules the whole way is proved**, from the source to the finished bytes, without trusting the generator or the optimizer: [ONE-MODULE.md](ONE-MODULE.md). For every other program, the two ends are proved and the middle is tested. This page says what the middle would have to say, what we can lean on, and how big it is. Line counts are from the compiler's source at preview 3, which `scripts/setup.sh` puts in `src/base/rattle`.

| Step | State |
|---|---|
| 1. The source (`proofs/pose`): no access out of bounds, no overflow, always ends, and the right numbers | **Proved** by the unchanged compiler, which also writes the MIR that it verified |
| 2. MIR to better MIR (`out/mir_optimizer`, which `build.sh` makes) | Proved in the original. **Our copy too**: it has one constant changed, and the compiler's own proofs accept it (`scripts/optimizer-proved.py`) |
| 3. MIR to WebAssembly (`gen/wasmgen`, 6,900 lines) | **Tested only**, except step 4 |
| 4. Numbers, byte strings and sections to bytes (`gen/wasmgen/writer.rt`, 77 lines) | **Proved**, see below |
| 5. The browser runs the bytes as the WebAssembly standard says | Trusted. Nobody can prove it from here |

## The smallest piece: done
`scripts/writer-proved.sh` proves the very file that the generator is built from. For every number and whatever comes after it in the file:
- `unsigned` and `signed` write bytes that read back as that number, and a reader stops where the writer stopped. The reader is the definition in the standard (Binary Format, Integers), written out in `proofs/writer/specs/Lib.antt`.
- They take no more bytes than the number needs, so never more than the standard allows (5 for 32 bits, 10 for 64).
- `sized` and `section` read back as the same bytes and the same section number.
- None of them panics, overflows or runs forever.

It says nothing about whether the generator writes the right numbers. It took 77 lines of code, 69 of definitions and 233 of proof, and about a quarter of an hour. Seven broken copies are refused. This was the easy kind: no program semantics in it.

## What the theorem would say
For each function that `compile` accepts, if its MIR can't fault:

> Start the MIR function and the WebAssembly function with matching arguments and matching memories. Then the WebAssembly one never traps, except where memory or the stack runs out (where a program could need more stack than there is, it checks for that and stops). It ends exactly if the MIR one ends. It makes the same calls to JavaScript in the same order. The results and the memories match again.

"Matching" is the heart of it, and is particular to our design:
- A 64-bit pointer of MIR is a WebAssembly address below 2^32 with the same bytes behind it. MIR's separate blocks have to be laid out in one flat memory: stack, statics, heap.
- A local of MIR is one or more WebAssembly locals, a value still on the stack, or a place in the frame.
- A function pointer or a `dyn` table is a position in the table of functions that holds the right function.
- NaN bits are open on both sides, so equal has to mean "one of the allowed ones".

A module theorem then joins the functions: indexes, types, table, statics and the start of the heap. Our allocator needs its own proof: blocks don't overlap and are aligned.

## What we can lean on
- **MIR's meaning** (`logic/semantics`, 20,500 lines) and "verified MIR can't fault". Use as they are.
- **The optimizer's proof** (`passes/optimize`, 62,000 lines). Our change is `FEW_TURNS`, 8 to 16, a limit on how far short loops are written out. The proofs name that constant only in a list. They hold for the copy as they are. `scripts/optimizer-proved.py` runs only what is needed: the contracts of the optimizer and of the 56 crates below it, then the theorem of the optimizer alone, 40 minutes in all. The proofs of those 56, which are the original files, were not run again. A copy with one wrong comparison is refused. `gen/ropt`, our 230 lines that call the optimizer, has no proof.
- **The shape of a backend's proof** (`refinement/function`, 6,300 lines): one function, one thread, MIR goes first. Its machine is x86, so the statement is a model to follow and not something to import.
- **Lemmas on bits, lists and integers.** They did most of the work in the writer's proof.
- **GordonSmith's fork** has a WebAssembly model in AnTT (whole numbers, blocks, calls, a decoder of modules), and proves its number writing and the decoding of its functions. It has no memory, floats, vectors, tables or imports. Apache-2.0.

Not usable: everything about x86 encoding, Linux and threads, which is most of `refinement` (149,000 lines).

## Honest size
Ratios to go by: the compiler's simplest x86 generator has 28,700 lines of code and 108,000 of proof, nearly 4 to 1, on top of the shared 149,000. Ours has 6,900 lines, but it also moves code out of loops, shares values and keeps them on the stack, which the simple one does not. These are guesses, in lines of definitions and proof:

| Piece | Lines |
|---|---|
| WebAssembly's meaning for the roughly 300 instructions we write, with memory, floats, vectors, tables | 6,000 to 10,000 |
| Reading a whole module back from its bytes | 3,000 to 5,000 |
| Matching memory, frames, statics | 5,000 to 10,000 |
| Scalars, control and calls, with no sharing, moving or stack use (`--no-share --no-hoist --no-stack`) | 10,000 to 15,000 |
| Vectors | 4,000 to 8,000 |
| Sharing, moving out of loops, stack use | 5,000 to 10,000 |
| Heap, `dyn`, function pointers, JavaScript calls | 5,000 to 10,000 |
| **All** | **40,000 to 70,000** |

The generator would also change on the way, since code is rarely written in a form that proves well. `signed` was already rewritten to make its proof simple, and the modules stayed the same byte for byte.

## One module instead of the generator: done
A checker reads a finished module and says yes only if it does what the source does, and that sentence is proved. [ONE-MODULE.md](ONE-MODULE.md) has the claim, what stays trusted, and how it was tried to break it. In lines of `proofs/pose`:

| Part | Lines |
|---|---|
| To be believed: 49 instructions, the format, what "the same" means | 720 |
| The checker | 740 |
| The answer as data (the plan), and the contract | 420 |
| Proof that a yes means the same | 3,900 |
| Proof that the source keeps its contract | 1,100 |

What we learned about sizes: the meaning of 49 instructions and the format took 490 lines, so the guess above for all 300 is rather high. The checker runs the module and the plan side by side with letters for numbers, one turn of each loop, so it needs to know nothing of what goes on inside the generator. The vectors, after the plain module, took 1,500 more lines.

## If someone goes on, in this order
1. **A second module of the same kind**, for example another function with heavy arithmetic. The meaning, the decoder and most of the checker's proof stay. New are its plan, the proof of its source, and what the checker lacks: 64-bit floats, other whole-number operations, storing whole numbers, and loops that can stop early (it knows only loops whose number of turns is fixed or an argument).
2. **The instruction encoder**: each instruction reads back as itself. Same kind as the writer, a few thousand lines.
3. **The scalar subset**, on `Wasm.antt` or the fork's model. Only here does the word "compiler" start to be proved.

Step 1 has the pay-off for real use, and little risk.
