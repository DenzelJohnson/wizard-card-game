#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p runs/challenge
uv run --no-project --with 'ziglang==0.14.1' python -m ziglang c++ -target wasm32-freestanding \
  -std=c++17 -msimd128 -mbulk-memory -fno-exceptions -fno-rtti -O3 -nostdlib \
  -Wl,--no-entry -Wl,--strip-all -Wl,--export=weights -Wl,--export=init -Wl,--export=practice \
  training/paired.cpp -o runs/challenge/practice.wasm
