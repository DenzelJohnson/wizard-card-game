#!/bin/sh
# Check the accelerated feature encoder and rules independently of model strength.
set -eu
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
uv run --no-project --with 'ziglang==0.14.1' python -m ziglang c++ -target wasm32-freestanding \
 -std=c++17 -msimd128 -mbulk-memory -fno-exceptions -fno-rtti -O3 -nostdlib \
 -Wl,--no-entry -Wl,--strip-all -Wl,--export=frame \
 -Wl,--export=weights -Wl,--export=init -Wl,--export=probe probe.cpp -o "$tmp/probe.wasm"
node --experimental-strip-types probe.mjs "$tmp/probe.wasm"
