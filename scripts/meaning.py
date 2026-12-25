#!/usr/bin/python3 -I
"""meaning.py FILE.json [EVERY]: compares what specs/Wasm.antt says of tests/meaning.mjs's modules with what an engine did."""
import json, os, re, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
W = Path(os.environ.get("RATTLE_WASM") or Path(__file__).resolve().parent.parent)
D = W / "out/dev/src/pose/meaning"
tests = json.loads(Path(sys.argv[1]).read_text())[::int(sys.argv[2]) if len(sys.argv) > 2 else 1]
parts = int(os.environ.get("PARTS", 6))
D.mkdir(parents=True, exist_ok=True)
(D.parent.parent / "pose.antt").write_text("pub mod specs\npub mod broken\npub mod meaning\n")
D.with_suffix(".antt").write_text("".join("pub mod Part%d\n" % k for k in range(parts)))
HEAD = """from Prim.Native.Nat use ℕ, ◌%◌, ◌*◌, ◌+◌
from Rattle.pose.specs.Decode use decode
from Rattle.pose.specs.PlainModule use digits
from Rattle.pose.specs.Same use calls
from Rattle.pose.specs.Wasm use Result, falls, run, stuck, word, alone, both
from native.Bool use ltb
from std.Bool use cond
from std.List use List, [], ◌∷◌
from std.Option use none, some

shown : Result → List ℕ
shown (falls (record { stack = x ∷ []; memory = m; .. })) = 1 ∷ x ∷ word m 0 ∷ word m 4 ∷ word m 8 ∷ word m 60 ∷ []
shown stuck = 0 ∷ []
shown _ = 9 ∷ []

does : List ℕ → List ℕ → List ℕ
unfolding decode shown run alone both
does bytes args = elim (decode bytes) [
  | none ↦ 8 ∷ []
  | some m ↦ shown (calls m (record {
      name = 102 ∷ []; arguments = args; memory = λ a. cond (ltb a 64) ((a * 37 + 11) % 256) 0; size = 65536; choices = λ _. 12345;
    }) 1000)
]

all : List (List ℕ)
unfolding does
all =
"""
def ask(k):
    text = HEAD
    for t in tests[k::parts]:
        b = bytes.fromhex(t["hex"])
        text += "    does (digits %d 0x%x) (%s[]) ∷\n" % (len(b), int.from_bytes(b, "little"), "".join("%d ∷ " % a for a in t["args"]))
    (D / ("Part%d.antt" % k)).write_text(text + "    []\n")
    r = subprocess.run([str(W / "scripts/antt.sh"), "nf", "--whole", "--step-limit", "1000000000000", "-j", "1", "dev/src/pose/meaning/Part%d.antt" % k, "all"], capture_output=True, text=True)
    out = r.stdout.replace("std.List.", "").replace("Prim.", "")
    # ◌∷◌ (◌∷◌ 1 (◌∷◌ 5 [])) (..): numbers up to each inner end
    says = [[int(x) for x in re.findall(r"\b\d+\b", part)] for part in out.split("[]")][:len(tests[k::parts])]
    if r.returncode or len(says) != len(tests[k::parts]):
        sys.exit("part %d: %s" % (k, (r.stdout + r.stderr)[-1500:]))
    return says
start = time.time()
answers = [None] * len(tests)
with ThreadPoolExecutor(parts) as pool:
    for k, says in enumerate(pool.map(ask, range(parts))):
        answers[k::parts] = says
bad = 0
for t, a in zip(tests, answers):
    if t["says"][1:2] == ["nan"] and len(a) > 1 and a[1] & 0x7fffffff > 0x7f800000 and a[2:] == t["says"][2:]:
        continue
    if a != t["says"]:
        bad += 1
        if bad < 10:
            print("different: %s: the engine %s, the meaning %s" % (t["name"], t["says"], a))
print("%d modules in %d s, %d different" % (len(tests), time.time() - start, bad))
sys.exit(bad > 0)
