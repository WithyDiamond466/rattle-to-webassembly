# Rattle to WebAssembly, with two modules that are proved

Two small WebAssembly modules, each with a machine-checked proof that the finished bytes do what their
[Rattle](https://github.com/rattle-foundation/rattle) source does. Around them is an experimental generator that turns
other Rattle programs into WebAssembly for browsers. That part is tested and not proved.

The function in the two modules poses skeletons with 50 bones: it mixes two poses and multiplies 4×4 matrices, all in
32-bit floats. One module is plain, the other uses 128-bit vectors.

## What is proved

> If the checker says yes to a module's bytes, then every call of its exported `pose_frame` ends, without a trap, and
> leaves the memory and the answer that `frame` gives for the same arrays. That holds for all inputs.

The checker says yes to both modules, and that is proved too. The unchanged compiler of Rattle's preview 3 accepts it
all, with no axiom. [docs/ONE-MODULE.md](docs/ONE-MODULE.md) says exactly what "the same" means.

Also proved: the generator's writer of numbers and sections (`gen/wasmgen/writer.rt`) writes bytes that read back as
what was put in.

## What is not proved

- **The generator, the allocator and the JavaScript helper.** Every module but those two is only tested.
- **What stays trusted for the two:** Rattle's proof checker and compiler, our definitions of 49 instructions and of the
  file format, the float arithmetic of Rattle's library, the browser, and that the file you serve is the file that was
  checked. We compared the definitions with a real engine on 6,148 small modules, which is no proof.
- **Not claimed:** speed, threads, that the numbers are a good pose, and anything about the module's exports other than
  `pose_frame`.

## Try it

You need Linux 6.12 or later on ARM64, Node 18 or later, Python 3, git, curl, xz, rsync, `dpkg-deb`, 4 GB of free
memory and 6 GB of disk. We tried it on Ubuntu 24.04 with 8 cores.

```
scripts/setup.sh                    # gets Rattle's release and source, qemu and a C library, and checks their sha256
scripts/build.sh                    # builds the generator, 15 seconds
scripts/one-module.sh               # makes the two modules and proves the claim, about 4 minutes
scripts/test.sh                     # the tests of the generator, about 80 seconds
scripts/page.sh examples/life.rt    # one HTML file that runs a program in any browser: out/pages/life.html
```

The downloaded programs run in a sandbox without network or your home folder (`scripts/sandbox.py`). On a Linux before
6.12 it refuses to start; `RATTLE_SANDBOX=no` goes on without it.

**On x86-64:** the scripts have a path for it, without qemu, but we had no such machine and **never ran it**.

## Limits

One source file per module, 32-bit memory, no threads, files or network, and no source maps. [docs/GENERATOR.md](docs/GENERATOR.md) has
what works, what is missing and how it was tested. It is a research project: nobody promises to maintain it.

## Next to Rattle's own WebAssembly target

Rattle's [pull request 558](https://github.com/rattle-foundation/rattle/pull/558) adds a target to the compiler itself,
with 64-bit memory. If you want to build a library for the web, look there. This is separate and no replacement: it reads
the compiler's MIR from outside and writes modules with 32-bit memory.

These parts may be of use to such a target, whichever way it writes its modules:

| | |
|---|---|
| A checker for a finished module, with its proof | `proofs/pose/specs/Check.antt`, `Sound.antt`, `Lemmas/` |
| What 49 instructions and the file format mean, in AnTT | `proofs/pose/specs/Wasm.antt`, `Decode.antt` |
| A comparison of those meanings with a real engine | `tests/meaning.mjs`, `scripts/meaning.py` |
| A proved writer of LEB128 numbers and sections | `gen/wasmgen/writer.rt`, `proofs/writer` |
| Random programs, compared three ways: module, MIR interpreter, native | `tests/make*.mjs`, `scripts/check*.sh` |
| 76 generators broken on purpose, to test the tests | `scripts/mutants.sh` |

The checker knows how our generator writes code, and only loops whose number of turns is fixed or an argument. It would
need work for modules of another generator, and more for 64-bit memory.

## How it was made

AI wrote it: Claude Code with the model claude-opus-5-6 wrote the code, the proofs, the tests and these pages, in
December 2026. A person decided what to build and to share it. Other AI agents checked it: one proved the claim again
from a fresh copy and attacked the checker with damaged modules of its own.

## License

[Apache-2.0](LICENSE), as Rattle. [NOTICE](NOTICE) has the credits. Not affiliated with or endorsed by Anthropic, the
Rattle Foundation or Open Rattle.
