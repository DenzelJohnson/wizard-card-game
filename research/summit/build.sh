#!/bin/sh
set -eu
cd "$(dirname "$0")"
build_search() {
uv run --no-project --with 'ziglang==0.14.1' python -m ziglang c++ -target wasm32-freestanding \
 -std=c++17 -msimd128 -mbulk-memory -fno-exceptions -fno-rtti -O3 -nostdlib \
 -Wl,--no-entry -Wl,--strip-all -Wl,--export=frame \
 -Wl,--export=weights -Wl,--export=init -Wl,--export=choose -Wl,--export=estimate lookahead.cpp "$@"
}
build_search -o lookahead.wasm
build_search -DCONTRACT -Wl,--export=parameters -Wl,--export=fitHeads -o contract.wasm
