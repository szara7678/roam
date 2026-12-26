#!/bin/sh
set -eu
zig cc -target wasm32-freestanding -O3 -ffast-math -mbulk-memory -fno-math-errno -nostdlib -Wl,--no-entry -Wl,--export=__heap_base -Wl,--export-memory -Wl,--initial-memory=67108864 -Wl,--strip-all software/render.c -o software/render.wasm
