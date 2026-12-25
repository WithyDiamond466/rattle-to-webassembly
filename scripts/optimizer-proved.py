#!/usr/bin/python3 -I
"""optimizer-proved.py STEP: checks our copy of the optimiser again with the proofs that its authors ship.

Our copy (out/mir_optimizer, made by build.sh) differs from src/ in one number. A crate reads only the contracts of the
crates below it, never their proofs, so this makes those contracts and then proves the optimiser alone.
Everything goes to out/optproof/. Finished steps are kept. Steps: logic, contracts, theorem [--only PREFIX].
`theorem --copy FOLDER` checks another copy in the same way, for example one that is broken on purpose.
"""
import fnmatch, hashlib, json, os, shutil, struct, subprocess, sys, threading, time
from pathlib import Path

W = Path(os.environ.get("RATTLE_WASM") or Path(__file__).resolve().parent.parent)
K = W / "dl/rattle-rel/x/rattle-x86_64-linux"
S = W / "src/base/rattle"
O = W / "out/optproof"
LIBRARY = ["core", "os", "access", "heap", "global", "alloc", "std"]
COPY = sys.argv[sys.argv.index("--copy") + 1] if "--copy" in sys.argv else None
JOBS, THREADS, MEGABYTES = 3, 2, 15000

def build_file(folder):
    """The rules of a BUILD.bazel, which is close enough to Python."""
    rules = {}
    def rule(kind):
        def make(name=None, **kw):
            rules[name] = dict(kw, kind=kind, name=name)
        return make
    class Env(dict):
        def __missing__(self, key):
            return rule(key)
    env = Env(load=lambda *a, **k: None, glob=lambda *a, **k: [], select=lambda d: [], package=lambda **k: None)
    exec(compile((S / folder / "BUILD.bazel").read_text(), folder, "exec"), {"__builtins__": {}}, env)
    return rules

def split(label):
    label = label.removeprefix("//")
    folder, _, name = label.partition(":")
    return folder, name or folder.rsplit("/", 1)[-1]

crates = {}
def crate(label):
    folder, name = split(label)
    if name in crates or folder.startswith("library/"):
        return name
    r = build_file(folder)[name]
    deps = [crate(d) for d in r["deps"]]
    if r.get("uses_core", True) and "core" not in deps:
        deps = ["core"] + deps
    root = S / folder / "src/lib.rt"
    if name == "mir_optimizer" and "--original" not in sys.argv:
        root = W / "out/mir_optimizer/src/lib.rt"
    if name == "mir_optimizer" and COPY:
        root = Path(COPY).resolve() / "src/lib.rt"
    if name == "table_listings":
        root = W / "gen/table_listings/lib.rt"
    crates[name] = dict(name=name, folder=S / folder, root=root, deps=deps, rule=r)
    return name

def files(folder, *parts):
    return [str(p.relative_to(folder)) for part in parts for p in sorted((folder / part).rglob("*.antt"))]

def antt_name(path, folder):
    if folder == "specs" and not path.startswith(("specs/", "lemmas/")):
        return "../" + path
    if path.startswith("lemmas/"):
        return "Lemmas/" + path.removeprefix("lemmas/")
    return path.removeprefix(folder + "/")

def antt_words(option, c, folder, paths):
    return [w for p in paths for w in (option, "%s=%s" % (antt_name(p, folder), c["folder"] / p))]

recipe = json.loads((K / "prove/recipe.json").read_text())
library_deps = {}
for step in recipe:
    if step["mnemonic"] == "RattleInterface" and step["label"].startswith("//library/"):
        a = step["args"]
        library_deps[split(step["label"])[1]] = [Path(y).stem for x, y in zip(a, a[1:]) if x == "--interface"]

def below_library(name):
    if name in LIBRARY:
        r = []
        for d in library_deps[name]:
            r += [x for x in below_library(d) if x not in r]
        return r + [name]
    r = []
    for d in crates[name]["deps"]:
        r += [x for x in below_library(d) if x not in r]
    return r

def logic():
    """`--logic` words of the linux logic and the compiler`s own libraries, and the file with their hashes."""
    args = next(s for s in recipe if s["mnemonic"] == "RattleLogic" and "linux" in s["label"])["args"]
    words = [w for a, b in zip(args, args[1:]) if a == "--logic" for w in (a, "%s=%s" % (b.partition("=")[0], K / "prove/source" / b.partition("=")[2]))]
    lines = [(K / "prove/linux_logic.hashes").read_text()]
    for label, name in build_file("compiler")["logic"]["libraries"].items():
        folder, target = split(label)
        src = {"X86": W / "src/base/x86-model/x86/antt/X86", "X86User": W / "src/base/x86-model/x86-user/antt/X86User"}.get(name, S / folder / "src")
        paths = sorted(str(p.relative_to(src)) for p in src.rglob("*.antt"))
        assert paths, src
        data = b"".join((src / p).read_bytes() + b"\0" for p in paths)
        lines.append("%s %s %s\n" % (name, hashlib.sha256(struct.pack("<Q", len(data)) + data).hexdigest(), " ".join(paths)))
        words += ["--logic", "%s=%s" % (name, src)]
    O.mkdir(parents=True, exist_ok=True)
    (O / "logic.hashes").write_text("".join(lines))
    return ["--logic-hashes", O / "logic.hashes"] + words

def run(what, words, log):
    start = time.time()
    with open(log, "w") as out:
        r = subprocess.run([str(W / "scripts/rt4.sh"), str(K / "rattle")] + [str(w) for w in words], stdout=out, stderr=subprocess.STDOUT)
    print("%s: %s in %d s" % (what, "ok" if r.returncode == 0 else "FAILED %d, see %s" % (r.returncode, log), time.time() - start), flush=True)
    return r.returncode == 0

def place(name, end):
    if name in LIBRARY:
        return K / "prove/prebuilt/library" / name / (name + end) if end.startswith(".contracts") else K / "std" / (name + end)
    return O / "crates" / (name + end)

def interfaces(c, codegen=True):
    words = [w for d in c["deps"] for w in ("--interface", place(d, ".rti"))]
    return words + ([w for d in c["deps"] for w in ("--codegen-interface", place(d, ".rtc"))] if codegen else [])

def common(c, words, threads):
    depth = c["rule"].get("needs_type_depth", -1)
    return ["--threads", threads] + words + ["--checked-logic", O / "checked"] + (["--max-type-depth", depth] if depth >= 0 else [])

def contracts_read(c):
    names = below_library(c["name"]) + [d for d in c["deps"] if d not in LIBRARY]
    return [w for d in names for w in ("--contracts", place(d, ".contracts"))]

def contract_step(c, words):
    name = c["name"]
    if (O / "crates" / (name + ".done")).exists():
        return True
    log = O / "logs"
    if not run("interface of " + name, ["interface", "--crate-name", name, "--threads", 1, "--output", place(name, ".rti")] + interfaces(c)
               + ["--codegen-output", place(name, ".rtc"), c["root"]], log / (name + ".interface.log")):
        return False
    specs = files(c["folder"], "specs", "lemmas") + [p for p in files(c["folder"], "proofs") if p == "proofs/Impls.antt" or p.startswith("proofs/Impls/")]
    ok = run("contracts of " + name, ["contracts", "--crate-name", name, "--library-crates", ",".join(below_library(name)), "--output", place(name, ".contracts")]
             + common(c, words, THREADS) + interfaces(c) + contracts_read(c) + antt_words("--antt", c, "specs", specs) + ["--untracked", c["root"]], log / (name + ".contracts.log"))
    if ok:
        (O / "crates" / (name + ".done")).touch()
    return ok

def main():
    crate("//compiler/backend/passes/optimize:mir_optimizer")
    words = logic()
    for f in ("crates", "logs"):
        (O / f).mkdir(exist_ok=True)
    step = sys.argv[1]
    if step == "list":
        for c in crates.values():
            print(c["name"], c["root"].exists(), c["deps"])
    elif step == "logic":
        if not (O / "checked").exists():
            shutil.copytree(K / "prove/prebuilt/checked_linux_logic", O / "checked")
        sys.exit(not run("logic", ["logic", "--crate-name", "logic", "--output", O / "checked", "--threads", 4] + words, O / "logs/logic.log"))
    elif step == "contracts":
        done, running, failed, room = set(LIBRARY), {}, set(), [MEGABYTES]
        lock = threading.Condition()
        def work(c, need):
            ok = contract_step(c, words)
            with lock:
                (done if ok else failed).add(c["name"]); running.pop(c["name"]); room[0] += need; lock.notify()
        with lock:
            while True:
                todo = [c for c in crates.values() if c["name"] not in done | failed | set(running)]
                ready = [c for c in todo if set(c["deps"]) <= done]
                if not ready and not running:
                    break
                started = False
                for c in ready:
                    need = 7000 if c["rule"].get("large") else 4000
                    if len(running) < JOBS and room[0] >= need:
                        room[0] -= need; running[c["name"]] = 1; started = True
                        threading.Thread(target=work, args=(c, need)).start()
                if not started:
                    lock.wait()
        print("%d of %d crates done, failed: %s" % (len(done) - len(LIBRARY), len(crates), sorted(failed)))
        sys.exit(bool(failed))
    elif step == "theorem":
        c = crates["mir_optimizer"]
        only = sys.argv[sys.argv.index("--only") + 1] if "--only" in sys.argv else None
        extra = ["--then-typing", "--trial", "--no-callees", "--only", only] if only else ["--then-typing"]
        ok = run("theorem of mir_optimizer " + (only or ""), ["theorem", "--crate-name", "mir_optimizer", "--output", O / ("crates/mir_optimizer.theorem" + (".copy" if COPY else ""))] + common(c, words, 5)
            + interfaces(c) + contracts_read(c) + ["--contracts", place("mir_optimizer", ".contracts")] + extra
            + antt_words("--antt", c, "proofs", files(c["folder"], "proofs")) + ["--untracked", c["root"]], O / ("logs/copy.log" if COPY else "logs/theorem.log"))
        sys.exit(not ok)

main()
