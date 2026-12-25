# paths.sh: read by every script here, with `source`. It says where things are, and holds all of a command to its share of the machine.
#
# RATTLE_WASM   the project folder. It is the one that has these scripts, unless it is set.
# dl/ and src/  the downloads, which setup.sh gets. Each may be a link to a folder elsewhere, which is only ever read.
# CORES, MEMORY what one command may take, with all that it starts: 8 cores and 32G, unless they are set.
W=${RATTLE_WASM:-$(dirname "$(dirname "$(realpath "${BASH_SOURCE[0]}")")")}; export RATTLE_WASM=$W
R=$W/dl/rattle-rel/x/rattle-x86_64-linux; S=$R/std; rt=$W/scripts/rt.sh
libs="core os access heap global alloc std"; library="--library-crates core,os,access,heap,global,alloc,std"
if [ -z "${RATTLE_WASM_CAPPED:-}" ]; then
  export RATTLE_WASM_CAPPED=1
  if systemd-run --user --scope -q true 2> /dev/null; then
    exec systemd-run --user --scope -q -p MemoryMax=${MEMORY:-32G} -p MemorySwapMax=0 -p CPUQuota=$((${CORES:-8} * 100))% nice -n 10 bash "$0" "$@"
  fi
  echo "no user session of systemd here, so nothing limits the cores and the memory" >&2
fi
