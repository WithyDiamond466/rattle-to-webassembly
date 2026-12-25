#!/usr/bin/python3 -I
"""wrong-proofs.py [NUMBER..]: the compiler has to refuse proofs/pose after each of these changes, in one place each.

A change makes the source, the plan, the module or a proof wrong. Number 0 changes nothing and has to be proved. Two run
at once, about a minute each. The copies are in out/wrong/."""
import os, shutil, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
W = Path(os.environ.get("RATTLE_WASM") or Path(__file__).resolve().parent.parent)
P = W / "proofs/pose"
PLAIN, SIMD, PLAN, SAME, LIB = "src/plain.rt", "src/simd.rt", "specs/Pose.antt", "specs/ModulesSame.antt", "proofs/Lib.antt"
MODULE, VECTORS = "specs/PlainModule.antt", "specs/VectorModule.antt"
AXIOM = """
pub by_axiom : (P : Type 0) → ((x y : P) → x ≡ y) → Dec P
by_axiom P h = lem P h
"""
CHANGES = [
    ("nothing", PLAIN, "", ""),
    ("plain: another constant", PLAIN, "0.07", "0.08"),
    ("plain: the other sign", PLAIN, "if d < 0.0 { -k } else { k }", "if d < 0.0 { k } else { -k }"),
    ("plain: a product's factors change places", PLAIN, "a[r] * b[c * 4]", "b[c * 4] * a[r]"),
    ("plain: one plus is a minus", PLAIN, "x * y2 + ww * z2", "x * y2 - ww * z2"),
    ("plain: the transposed parent", PLAIN, "a[4 + r] * b[c * 4 + 1]", "a[r * 4 + 1] * b[c * 4 + 1]"),
    ("plain: 13 bodies", PLAIN, "const E: usize = 14", "const E: usize = 13"),
    ("plain: one solve too few", PLAIN, "let mut solve = 0u32", "let mut solve = 1u32"),
    ("plain: always false", PLAIN, "Real::new(t), solves);\n    true", "Real::new(t), solves);\n    false"),
    ("plain: a bone hangs on itself, not on its parent", PLAIN, "&matrix(w, (e * N + up) * 16)", "&matrix(w, (e * N + i) * 16)"),
    ("plain: the last bone is not skinned", PLAIN, "        while i < N {\n            let at", "        while i < N - 1 {\n            let at"),
    ("simd: another constant", SIMD, "0.07", "0.08"),
    ("simd: the other sign", SIMD, "if d < 0.0 { -k } else { k }", "if d < 0.0 { k } else { -k }"),
    ("simd: two columns change places", SIMD, "m0 * splat(x) + m1 * splat(y)", "m1 * splat(x) + m0 * splat(y)"),
    ("simd: the third column is the second", SIMD, "load(w, o + 8), load(w, o + 12)", "load(w, o + 4), load(w, o + 12)"),
    ("simd: one minus of a root is a plus", SIMD, "store(four(x * y2 - v * z2", "store(four(x * y2 + v * z2"),
    ("simd: a sum in another order", SIMD, "(qa * qb).reduce_sum()", "(qb * qa + qa * splat(0.0)).reduce_sum()"),
    ("simd: three columns of the skinned pose", SIMD, "while c < 4", "while c < 3"),
    ("simd: the last bone is not skinned", SIMD, "        while i < N {\n            let (at", "        while i < N - 1 {\n            let (at"),
    ("simd: always false", SIMD, "Real::new(t), solves);\n    true", "Real::new(t), solves);\n    false"),
    ("the plan: another constant", PLAN, "0x3d8f5c29", "0x3d8f5c2a"),
    ("the plan: one minus is a plus", PLAN, "less (times x y2) (times r z2)", "sum (times x y2) (times r z2)"),
    ("the plan: shorter arrays will do", PLAN, "array a 200", "array a 199"),
    ("the plan with columns: a transposed matrix", PLAN, "times (bone own w (4 * n + r)) (factor n)", "times (bone own w (4 * r + n)) (factor n)"),
    ("the plan with columns: three of them", PLAN, "each c (lit 4)", "each c (lit 3)"),
    ("the plain module: one byte", MODULE, "bytes = digits 2494 0xb001", "bytes = digits 2494 0xb011"),
    ("the simd module: one byte", VECTORS, "bytes = digits 1604 0xb001", "bytes = digits 1604 0xb011"),
    ("a proof: something false", SAME, None, "\npub wrong : (n : ℕ) → n ≡ 0\nwrong n = std.Path.refl\n"),
    ("a proof: a goal left open", SAME, None, "\npub open_goal : (n : ℕ) → n ≡ 0\nopen_goal n = ?\n"),
    ("a proof: an axiom", SAME, "from Prim.Native.Nat use ℕ\n", "from Prim.Axiom use lem\nfrom Prim.Native.Nat use ℕ\n", AXIOM),
    ("a proof: the matrix's step is left out", LIB, "    filled known.loop-r.o (c * 4 + r)", "    filled known.loop-r.o (c * 4)"),
    ("a proof: a row of the skinned pose is left out", LIB, "(four_more (c * 4) at skinned (y Pose.out)) four", "(four_more (c * 4) at skinned (y Pose.out)) row"),
]


def run(k):
    what, file, old, new, *more = CHANGES[k]
    copy = W / "out/wrong" / ("pose-%d" % k)
    shutil.rmtree(copy, ignore_errors=True)
    shutil.copytree(P, copy, ignore=shutil.ignore_patterns("target"))
    text = (copy / file).read_text()
    if old is None:
        text += new
    else:
        assert old == "" or text.count(old) == 1, (what, text.count(old))
        text = text.replace(old, new) if old else text
    (copy / file).write_text("".join([text] + more))
    start = time.time()
    r = subprocess.run([W / "scripts/prove.sh", copy, "--no-values", "--no-unfold", "-j", "2"], capture_output=True, text=True)
    out = r.stdout + r.stderr
    proved, first = r.returncode == 0 and "Proved `pose`" in out, next((l for l in out.splitlines() if l.startswith("error")), "")
    good = proved == (k == 0)
    print("%s %2d %s: %s in %d s  %s" % ("ok     " if good else "WRONG  ", k, what, "proved" if proved else "refused", time.time() - start, first[:150]), flush=True)
    return good


with ThreadPoolExecutor(2) as pool:
    results = list(pool.map(run, [int(x) for x in sys.argv[1:]] or range(len(CHANGES))))
print("%d of %d as they should be" % (sum(results), len(results)))
sys.exit(not all(results))
