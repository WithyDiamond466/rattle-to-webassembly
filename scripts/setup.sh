#!/bin/bash
# setup.sh [FOLDER]: gets what the other scripts need and git leaves out, about 340 MB to download, and checks each file's sha256.
#   dl/rattle-rel   the released compiler, preview 3, unchanged
#   src/base        the source of that release, at its commit: the generator is built with crates of the compiler
#   dl/qemu         on ARM: Ubuntu's qemu-user-static, to run the released x86-64 programs
#   dl/libc-x86     on ARM: Ubuntu's C library for x86-64, for the proof checker by itself
# A file that is in FOLDER already is taken from there. SOURCE=FOLDER takes the source from a clone that you have.
# Nothing that it gets is run here, and nothing outside this project is changed.
set -euo pipefail
W=$(dirname "$(dirname "$(realpath "$0")")"); have=$(realpath -m "${1:-$W/dl/files}"); mkdir -p $W/dl/files $W/src
for t in git curl tar xz node python3 rsync; do command -v $t > /dev/null || { echo "missing: $t"; exit 1; }; done
get() {  # get NAME URL SHA256: puts the file in dl/files
  local to=$W/dl/files/$1
  if [ ! -f $to ]; then if [ -f "$have/$1" ]; then cp "$have/$1" $to; else echo "getting $2"; curl -fL --retry 3 -o $to.part "$2"; mv $to.part $to; fi; fi
  echo "$3  $to" | sha256sum -c --quiet || { echo "$to is not the file that was expected"; exit 1; }; }
into() { rm -rf $1.new $1; mkdir -p $1.new; }  # into FOLDER: an empty FOLDER.new, which gets its name when it is complete

if [ ! -e $W/dl/rattle-rel/x ]; then
  get rattle-x86_64-linux.tar.xz https://github.com/rattle-foundation/rattle/releases/download/v0.1.0-preview.3/rattle-x86_64-linux.tar.xz 4da9a5f0d677e3e6c56fc35fc55dec74e419c25be3ac5f7b04e38fb0ba0eff5c
  into $W/dl/rattle-rel/x; tar xJf $W/dl/files/rattle-x86_64-linux.tar.xz -C $W/dl/rattle-rel/x.new; mv $W/dl/rattle-rel/x.new $W/dl/rattle-rel/x
fi
if [ ! -e $W/src/base ]; then
  # git checks the content of a commit against its name, so the name is the checksum.
  commit=5e4eded2ac5599c3f13a62d70219694c4853e85e; into $W/src/base; git -C $W/src/base.new init -q
  git -C $W/src/base.new sparse-checkout set rattle x86-model
  git -C $W/src/base.new fetch -q --depth 1 --filter=blob:none "${SOURCE:-https://github.com/rattle-foundation/rattle}" $commit
  git -C $W/src/base.new checkout -q --detach $commit; mv $W/src/base.new $W/src/base
fi
if [ $(uname -m) = x86_64 ]; then
  # Here the programs run by themselves. This takes the place of qemu, and only leaves out its options.
  mkdir -p $W/dl/qemu/x/usr/bin; q=$W/dl/qemu/x/usr/bin/qemu-x86_64-static
  printf "%s\n" "#!/bin/bash" 'while [[ $1 == -* ]]; do shift 2; done' 'exec "$@"' > $q; chmod +x $q
else
  command -v dpkg-deb > /dev/null || { echo "missing: dpkg-deb"; exit 1; }
  deb() { get $2 https://launchpad.net/ubuntu/+archive/primary/+files/$2 $3; dpkg-deb -x $W/dl/files/$2 $1.new; }  # deb FOLDER NAME SHA256
  if [ ! -e $W/dl/qemu/x ]; then into $W/dl/qemu/x
    deb $W/dl/qemu/x qemu-user-static_8.2.2+ds-0ubuntu1.20_arm64.deb d48d16638d07e0224bd4649dcd61e24be646e835a7aa16e01b65529c9765be8c
    mv $W/dl/qemu/x.new $W/dl/qemu/x
  fi
  if [ ! -e $W/dl/libc-x86/x ]; then into $W/dl/libc-x86/x
    deb $W/dl/libc-x86/x libc6_2.39-0ubuntu8.14_amd64.deb d8a19cfaa7f524f8027ba84763c984c2ca1667cc73f22c8bf9b9f8160e1019b6
    deb $W/dl/libc-x86/x libgcc-s1_14.2.0-4ubuntu2~24.04.2_amd64.deb 7f73898296df2842701361260233d9938c7d3b4a8bbdf358db315ad7f156f193
    ln -s usr/lib usr/lib64 $W/dl/libc-x86/x.new/; mv $W/dl/libc-x86/x.new $W/dl/libc-x86/x
  fi
fi
echo "all there. Now scripts/build.sh"
