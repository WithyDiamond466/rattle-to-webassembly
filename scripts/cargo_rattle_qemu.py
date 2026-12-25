"""Runs the unchanged cargo-rattle of the release: each x86-64 program that it starts goes through qemu, or what setup.sh put in its place."""
import json, os, runpy, subprocess, sys

QEMU, RELEASE = sys.argv[1], sys.argv[2]
sys.argv = [RELEASE + "/cargo-rattle"] + sys.argv[3:]
start = subprocess.Popen.__init__


def is_x86(path):
    try:
        with open(path, "rb") as f:
            head = f.read(20)
        return head[:4] == b"\x7fELF" and head[18:20] == b"\x3e\x00"
    except OSError:
        return False


def popen(self, args, *rest, **named):
    if not isinstance(args, (str, bytes)):
        args = [os.fspath(a) for a in args]
        if is_x86(named.get("executable") or args[0]):
            if len(args) > 1 and args[1] == "verdict":
                with open("verdict.json", "w") as f:
                    json.dump([args, os.fspath(named.get("cwd") or os.getcwd())], f)
            args = [QEMU, "-cpu", "max", named.pop("executable", None) or args[0]] + args[1:]
    start(self, args, *rest, **named)


subprocess.Popen.__init__ = popen
runpy.run_path(RELEASE + "/cargo_rattle.py", run_name="__main__")
