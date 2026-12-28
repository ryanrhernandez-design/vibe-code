#!/bin/sh
# Builds the firmware core for this PC and checks it against the web app's
# simulator. Needs g++ (or clang++) and Node. Run from anywhere.
set -e
cd "$(dirname "$0")"
node gen-vectors.js
CXX="${CXX:-g++}"
mkdir -p build
"$CXX" -std=c++11 -O1 -g -Wall -Wextra -Werror -pedantic -fsanitize=address,undefined -fno-sanitize-recover=undefined \
  -I../libraries/DoorSignCore/src ../libraries/DoorSignCore/src/*.cpp host_test.cpp -o build/host_test
./build/host_test vectors.txt
