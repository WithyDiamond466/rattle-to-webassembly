# Two finished modules that do the same as their source

This page says what is claimed about `out/variants/rattle-proved-plain.wasm` and `rattle-proved-simd.wasm`, the pose
function without and with vectors. The exact words are in `proofs/pose/specs/`.

**The whole claim is proved for both**, by the unchanged compiler, with no axiom and nothing left open:
`scripts/one-module.sh`.

| | Bytes | sha256 |
|---|---|---|
| `rattle-proved-plain.wasm` | 2,494 | `eb3ab5469303dedfde1aa00761b49e5321c37e9e68083c26e38be186f1c7cbe9` |
| `rattle-proved-simd.wasm` | 1,604 | `bd8b09c02df5055bf2baa663757fe9b49b25a1e0ef432c2036dc7ca5c7dc1645` |

The function (`proofs/pose/src`) poses 14 skeletons of 50 bones in a call. For each it mixes two poses and multiplies each
bone's matrix by its parent's and by a fixed one.

## The claim

> If the checker says yes to a module's bytes, then every call of its exported `pose_frame` ends, without a trap, and
> leaves the memory and the answer that `frame` gives for the same arrays. That holds for all inputs.

`ModulesSame.antt` has four theorems. `yes_means_same : check pose name bytes ≡ true → SameAsFrame name bytes` is that
sentence, and `vector_yes_means_same` is it for the checker's other setting, which wants the skinned bones stored column by
column. `plain_module` and `vector_module` say that the checker does say yes to our two modules. Each is put together from
two halves:

1. **The source.** `plain::frame` and `simd::frame` have the same contract, `Promise`, which fixes the answer: whether it
   worked, and every number in `w` and `out`. The compiler proves contracts about the MIR that it verified, and that the
   function ends, so this is a fact about the MIR.
2. **The module.** For all arguments, memories and choices of NaN the call ends, and whatever answer the contract allows
   for those arguments, the module's is the same one.

Between them stands a plan (`Pose.antt`), the answer written once as data. Nobody has to believe the plan, nor `Promise`:
if they said too little, the second half would be false, and if they said something wrong, the first would be. Both modules
are held to the same contract, so they also do the same as each other.

## What to read before believing it

- `Wasm.antt`: what the instructions do. `Decode.antt`: what the bytes mean.
- `Same.antt`: a call, what the caller has to see to, and what "ends" means. `Together.antt`: the claim.
- In `Pose.antt` only the order of the arguments and the list of arrays: how long each has to be and which two are written.
- The last contract in `src/plain.rt` and in `src/simd.rt`, one line each.
- The list "What stays trusted" below.

## What "the same" means

- **Inputs.** Seven arrays, each an address and a length, a float `t` and a count `solves`. Every length, every number in
  the arrays, NaNs and infinities, every `t` and every `solves` are allowed. The addresses need no alignment.
- **What the caller has to see to** (`Proper`). Each array lies in the memory, and `w` and `out` share no byte with each
  other or with another array. The compiler's references ask the same of a caller.
- **Memory.** Afterwards `w` and `out` hold the MIR's floats. No other byte of the memory has changed, the elements of `w`
  and `out` from 11,200 on included. If an array is too short, no byte changes at all, and the answer is 0.
- **Floats.** Each float is the same number, with the same sign, also for zeros and infinities.
- **NaN.** Where the MIR has a NaN, the module has a NaN. Which of the NaN bit patterns it is stays open, because
  WebAssembly lets each engine choose. The claim holds for every choice. The source's `MaybeNan` leaves it open too.
- **The stack.** The module's stack pointer has its old value afterwards. The plain module moves it by 272 bytes and the
  other by 80, but neither reads or writes there, so nothing is asked of the bytes below it. JavaScript cannot change it:
  no global that can change is exported.
- **Types.** The exported function takes and gives the numbers that the call uses, so JavaScript's become the right bits.
- **Ending.** From some number of steps on, the call has ended, always in the same state. A trap, an endless loop or code
  that no engine accepts would all make the claim false.

## What stays trusted

1. The proof checker, and the compiler that puts the goals to it: the released files, unchanged. For the source's half that
   includes that a contract which the compiler proves holds of the MIR that it hands on.
2. `Wasm.antt`, 49 instructions of which 6 work on vectors, and `Decode.antt`: that they say what the WebAssembly standard
   2.0 says. Both are compared with a real engine on 6,148 small modules (`tests/meaning.mjs`, `scripts/meaning.py`), which
   is no proof.
3. The shipped library's definition of float arithmetic (`RattleIeee`). The compiler's own theorems rest on it too.
4. The browser: that it follows the standard, checks the types of the module before it runs it (the claim is only about
   modules that pass), and has room on its own call stack for two nested calls.
5. That the file which is served is the file that was checked, byte for byte. `scripts/one-module.sh` compares the built
   files with the bytes in the proofs.

Nothing of our generator, our copy of the optimiser, `ropt`, `rwasm`, the linker or the writer is on this list. They
made the modules, but a mistake in them can only make the checker say no.

## How it was tried to break it

- `tests/broken.mjs` makes modules that differ from the real one in one place each, and `scripts/refuses.py` asks the
  checker about them:

  | | Broken modules | Refused | Accepted |
  |---|---|---|---|
  | Plain | 1,636 | 1,630 | 6 |
  | With vectors | 826 | 818 | 8 |

  The 14 do the same as the real ones, as a look at each shows: another global that always has the same value, a local
  that already holds what is no longer put in it, a jump to a place from which the code goes on in the same way, and a
  global that nothing reads and that can go.
- `tests/random.mjs` changes one to three random bytes anywhere in the file, and keeps what an engine takes: 130 modules of
  each kind. 219 of the 260 gave other numbers, trapped or never ended, and the checker refused them all. It accepted 19 of the
  other 41. They differ in an alignment hint, code that is never reached, the first value of a global, the first size of the
  memory, or the name or value of an export other than `pose_frame`. Another AI agent wrote this attack and ran it on 260 other modules, with the same
  outcome.
- `scripts/wrong-proofs.py` breaks the sources, the plan, the modules' bytes and the proofs in 31 places, one at a time. The
  compiler refuses each.

## What is not claimed

- How fast they are, how much time or energy they take, and what happens if two threads use the same memory at once.
- That the numbers are a good pose: the source says what the pose is.
- Anything about the exports other than `pose_frame`, or how much memory there is at first. A module with a wrong `heap_base`, the number that tells a caller where
  free memory starts, can pass. A caller who puts arrays there relies on that number being right.

## Another module

The proof is about the checker, not about our bytes. A new build of the same function needs only its bytes put into the
proof (`scripts/module-antt.py`) and a new run, if the checker still says yes. It knows how our generator writes code, so
it can refuse a correct module that is written in another way. Another function needs its own plan and its own proof that
the source follows the plan. [PROVING.md](PROVING.md) has the sizes.
