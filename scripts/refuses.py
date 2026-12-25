#!/usr/bin/python3 -I
"""refuses.py JOB FILE.json [EVERY]: asks the checker about the modules of tests/broken.mjs, inside the proof checker.

JOB is `pose` for the plain module and `vector_pose` for the one with vectors, as in specs/Pose.antt.
It takes each n-th module for EVERY = n, and always the first, which is the module itself and has to be accepted. It names
each other module that is accepted, with what that one did when it ran. Six processes at once."""
import json, os, re, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
W = Path(os.environ.get("RATTLE_WASM") or Path(__file__).resolve().parent.parent)
D = W / "out/dev/src/pose"
every = int(sys.argv[3]) if len(sys.argv) > 3 else 1
modules = json.loads(Path(sys.argv[2]).read_text())[::every]
parts = int(os.environ.get("PARTS", 6))
opened = re.findall(r"^ *unfoldable pub ([^ \n:{]+)", (D / "specs/Check.antt").read_text(), re.M)
job = sys.argv[1]
(D / "broken").mkdir(parents=True, exist_ok=True)
(D.parent / "pose.antt").write_text("pub mod specs\npub mod broken\n")
(D / "broken.antt").write_text("".join("pub mod Part%d\n" % k for k in range(parts)))

def ask(k):
    text = "from Rattle.pose.specs.Check use %s\nfrom Rattle.pose.specs.Decode use decode\n" % ", ".join(opened)
    text += "from Rattle.pose.specs.PlainModule use digits\nfrom Rattle.pose.specs.Pose use name, %s\n" % job
    text += "from std.Bool use Bool\nfrom std.List use List, [], ◌∷◌\n\nverdicts : List Bool\nunfolding %s decode\nverdicts =\n" % " ".join(opened)
    for m in modules[k::parts]:
        b = bytes.fromhex(m["hex"])
        text += "    check %s name (digits %d 0x%x) ∷\n" % (job, len(b), int.from_bytes(b, "little"))
    (D / "broken" / ("Part%d.antt" % k)).write_text(text + "    []\n")
    r = subprocess.run([str(W / "scripts/antt.sh"), "nf", "--whole", "--step-limit", "1000000000000", "-j", "1", "dev/src/pose/broken/Part%d.antt" % k, "verdicts"],
                       capture_output=True, text=True)
    says = [x == "true" for x in re.findall(r"\b(true|false)\b", r.stdout)]
    if len(says) != len(modules[k::parts]):
        sys.exit("part %d gave %d answers for %d modules: %s" % (k, len(says), len(modules[k::parts]), (r.stdout + r.stderr)[-2000:]))
    return says

start = time.time()
answers = [None] * len(modules)
with ThreadPoolExecutor(parts) as pool:
    for k, says in enumerate(pool.map(ask, range(parts))):
        answers[k::parts] = says
yes = [m for m, a in zip(modules, answers) if a]
own = modules[0]["says"]
print("%d modules in %d s, %d refused" % (len(modules) - 1, time.time() - start, len(answers) - len(yes)))
if not answers[0]:
    sys.exit("the module itself is refused")
bad = 0
for m in yes[1:]:
    ran = "the same answers" if m["says"] == own else "OTHER ANSWERS"
    bad += m["says"] != own
    print("accepted: %s (%s)" % (m["name"], ran))
sys.exit(bad > 0)
