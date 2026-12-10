#!/bin/sh
# Syntax- and type-checks the two sketches and the board library on a PC
# against stub declarations (test/stubs) copied from the real library
# headers. It catches typos and wrong argument types. It does NOT prove the
# sketches build or run on the board: only the Arduino toolchain can.
set -e
cd "$(dirname "$0")"
CXX="${CXX:-g++}"
for s in sign selector; do
  "$CXX" -std=gnu++11 -fsyntax-only -Wall -Wextra -Werror -x c++ \
    -Istubs -I../libraries/DoorSignCore/src -I../libraries/DoorSignBoard/src "../$s/$s.ino"
  echo "$s.ino: no errors against the stub declarations"
done
