#!/usr/bin/python3 -I
"""dev-project.py: writes out/logic/ and out/dev/antt-project.json, so that `antt` alone can check a proof file.

The compiler gives a crate's proofs the release's logic libraries. This lists the same ones, for scripts/dev.sh."""
import json, os, shutil
from pathlib import Path
W = Path(os.environ.get("RATTLE_WASM") or Path(__file__).resolve().parent.parent)
K = W / "dl/rattle-rel/x/rattle-x86_64-linux"
steps = json.loads((K / "prove/recipe.json").read_text())
args = next(s for s in steps if s["mnemonic"] == "RattleLogic")["args"]
mounts = {}
for a, b in zip(args, args[1:]):
    if a != "--logic":
        continue
    name, _, src = b.partition("=")
    folder = W / "out/logic" / name
    shutil.rmtree(folder, ignore_errors=True)
    shutil.copytree(K / "prove/source" / src, folder / "src")
    (folder / "antt-project.json").write_text(json.dumps({"name": name, "mounts": dict(mounts), "native-extensions": ["nat"]}))
    mounts[name] = str(folder)
D = W / "out/dev"
(D / "src/pose").mkdir(parents=True, exist_ok=True)
(D / "antt-project.json").write_text(json.dumps({"name": "Rattle", "mounts": mounts, "native-extensions": ["nat"]}))
(D / "src/Lib.antt").write_text("pub mod pose\n")
(D / "src/pose.antt").write_text("pub mod specs\n")
