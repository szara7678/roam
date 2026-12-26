#!/bin/sh
set -eu
zig cc -target wasm32-freestanding -O3 -mbulk-memory -fno-math-errno -nostdlib -Wl,--no-entry -Wl,--export=__heap_base -Wl,--export-memory -Wl,--strip-all splats/raster.c -o splats/raster.wasm
