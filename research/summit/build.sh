#!/bin/sh
set -eu
cd "$(dirname "$0")"
build_search() {
uv run --no-project --with 'ziglang==0.14.1' python -m ziglang c++ -target wasm32-freestanding \
 -std=c++17 -msimd128 -mbulk-memory -fno-exceptions -fno-rtti -O3 -nostdlib \
 -Wl,--no-entry -Wl,--strip-all -Wl,--export=frame \
 -Wl,--export=weights -Wl,--export=init -Wl,--export=choose -Wl,--export=estimate "$@"
}
build_search lookahead.cpp -o lookahead.wasm
build_search lookahead.cpp -DCONTRACT -Wl,--export=parameters -Wl,--export=fitHeads -o contract.wasm
build_search defense.cpp -o defense.wasm
build_search lookahead.cpp -DTREE -o tree.wasm
build_search lookahead.cpp -DTREE -DINFERENCE -Wl,--export=parameters -Wl,--export=fitHeads -Wl,--export=forecastSize -o inference.wasm
