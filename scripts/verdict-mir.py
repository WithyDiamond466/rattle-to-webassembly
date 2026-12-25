"""verdict-mir.py QEMU OUT: runs the last verdict of `cargo-rattle prove` again, as it was, but with `--mir`: the same theorems are
linked and checked, and it writes the MIR that they are about in place of an executable."""
import json, os, sys
args, folder = json.load(open("verdict.json"))
at = args.index("--output")
args[at + 1] = sys.argv[2]
os.chdir(folder)
os.execv(sys.argv[1], [sys.argv[1], "-cpu", "max", args[0], *args[1:], "--mir"])
