#!/usr/bin/python3 -I
"""Run an untrusted command with no network and a narrow view of the disk.

Landlock and seccomp need no privileges, and work where unprivileged user
namespaces are blocked, so that bwrap can't start. They need Linux 6.12:
  - files: read/execute on /usr, /lib and --ro paths; write only on --rw paths
  - network: socket(), socketpair() and io_uring are refused
  - signals and abstract sockets cannot leave the sandbox
  - environment cleared, no new privileges, nice 10

RATTLE_SANDBOX=no in the environment runs the command without any of this but
the cleared environment, for an older Linux. Then the programs of the release
run with all your rights.

Usage: sandbox.py [--ro P]... [--rw P]... [--env K=V]... [--cwd P] [--proc no] -- cmd args
"""
import ctypes, os, platform, struct, sys, resource

libc = ctypes.CDLL(None, use_errno=True)
def sysc(n, *a):
    r = libc.syscall(ctypes.c_long(n), *a)
    if r < 0:
        e = ctypes.get_errno(); raise OSError(e, os.strerror(e), f"syscall {n}")
    return r

ro, rw, env, cwd, proc = [], [], {}, None, ["/proc"]
a = sys.argv[1:]
while a and a[0] != "--":
    k, v = a[0], a[1]; a = a[2:]
    if k == "--ro": ro.append(v)
    elif k == "--rw": rw.append(v)
    elif k == "--env": env.update([v.split("=", 1)])
    elif k == "--cwd": cwd = v
    elif k == "--proc" and v == "no": proc = []  # qemu 8.2 crashes when a guest reads its own maps, unless it cannot see them
    else: sys.exit("bad option " + k)
cmd = a[1:]
base = {"PATH": "/usr/bin", "LANG": "C.UTF-8", "HOME": rw[0] if rw else "/", "TMPDIR": rw[0] if rw else "/"}
base.update(env)

if os.environ.get("RATTLE_SANDBOX") == "no":
    os.nice(10)
    if cwd: os.chdir(cwd)
    os.execve(cmd[0], cmd, base)

# The kernel's name of the architecture, and the numbers of the calls to refuse: socket, socketpair, io_uring (3), ptrace,
# process_vm_* (2), add_key, request_key, keyctl, bpf, mount, umount2, unshare, setns, pidfd_send_signal.
ARCH, deny = {
    "aarch64": (0xC00000B7, [198, 199, 425, 426, 427, 117, 270, 271, 217, 218, 219, 280, 40, 39, 97, 268, 424]),
    "x86_64": (0xC000003E, [41, 53, 425, 426, 427, 101, 310, 311, 248, 249, 250, 321, 165, 166, 272, 308, 424]),
}.get(platform.machine()) or sys.exit("no sandbox for " + platform.machine())

EXEC, READF, READD = 1, 4, 8
ALL_FS = (1 << 16) - 1            # ABI 5: 16 filesystem rights incl. ioctl_dev
FILE_ONLY = EXEC | 2 | READF | (1 << 14) | (1 << 15)
abi = sysc(444, None, 0, 1)
if abi < 6: sys.exit(f"Landlock ABI {abi} is too old, this needs Linux 6.12. RATTLE_SANDBOX=no runs without the sandbox")
attr = struct.pack("QQQ", ALL_FS, 3, 3)
rs = sysc(444, attr, len(attr), 0)
def allow(p, acc):
    fd = os.open(p, os.O_PATH | os.O_CLOEXEC)
    if not os.path.isdir(p): acc &= FILE_ONLY
    sysc(445, rs, 1, struct.pack("=Qi", acc, fd), 0)
    os.close(fd)
for p in ["/usr", "/lib", "/dev/urandom", "/etc/ld.so.cache"] + proc + ro:
    allow(p, EXEC | READF | READD)
for p in ["/dev/null", "/dev/zero"] + rw:
    allow(p, ALL_FS)

libc.prctl(38, 1, 0, 0, 0)
# Another architecture's calls end the process. Numbers from 2^30 on, the x32 calls of x86-64, are refused like those in the list.
prog = [(0x20, 0, 0, 4), (0x15, 1, 0, ARCH), (0x06, 0, 0, 0x80000000), (0x20, 0, 0, 0), (0x35, len(deny) + 1, 0, 0x40000000)]
for i, n in enumerate(deny):
    prog.append((0x15, len(deny) - i, 0, n))
prog += [(0x06, 0, 0, 0x7FFF0000), (0x06, 0, 0, 0x00050000 | 1)]
buf = ctypes.create_string_buffer(b"".join(struct.pack("HBBI", *p) for p in prog))
fprog = struct.pack("HxxxxxxP", len(prog), ctypes.addressof(buf))
os.nice(10)
resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
if cwd: os.chdir(cwd)
sysc(446, rs, 0)
os.close(rs)
if libc.prctl(22, 2, fprog, 0, 0) != 0: sys.exit("seccomp failed")
os.execve(cmd[0], cmd, base)
