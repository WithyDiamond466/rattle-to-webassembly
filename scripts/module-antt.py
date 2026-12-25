#!/usr/bin/python3 -I
"""module-antt.py FILE.wasm: prints an AnTT module with the file's bytes, for the proofs to speak of."""
import sys
b = open(sys.argv[1], "rb").read()
print("""-- Written by scripts/module-antt.py from the finished module. The lowest byte of the number comes first.

from Prim.Native.Nat use suc, zero, ℕ, ◌%%◌, ◌/◌
from std.List use List, [], ◌∷◌

abbrev pub digits : (count number : ℕ) → List ℕ
digits zero _ = []
digits (suc n) x = x %% 256 ∷ digits n (x / 256)

unfoldable pub bytes : List ℕ
bytes = digits %d 0x%x""" % (len(b), int.from_bytes(b, "little")))
