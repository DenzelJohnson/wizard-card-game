#!/bin/sh
set -eu
cd "$(dirname "$0")"
if [ "${1:-}" = "--analysis" ]; then
  uv run --no-project --with 'ziglang==0.14.1' python -m ziglang c++ -target wasm32-freestanding \
   -std=c++17 -msimd128 -mbulk-memory -fno-exceptions -fno-rtti -O3 -nostdlib -DISAGI_ANALYSIS \
   -Wl,--no-entry -Wl,--strip-all -Wl,--export=frame \
   -Wl,--export=weights -Wl,--export=init -Wl,--export=choose -Wl,--export=estimate \
   -Wl,--export=analysis_rows -Wl,--export=analysis_count -Wl,--export=analysis_samples \
   engine.cpp -o engine-analysis.wasm
  chmod 644 engine-analysis.wasm
  exit
fi
uv run --no-project --with 'ziglang==0.14.1' python -m ziglang c++ -target wasm32-freestanding \
 -std=c++17 -msimd128 -mbulk-memory -fno-exceptions -fno-rtti -O3 -nostdlib \
 -Wl,--no-entry -Wl,--strip-all -Wl,--export=frame \
 -Wl,--export=weights -Wl,--export=init -Wl,--export=choose -Wl,--export=estimate engine.cpp -o engine-3.wasm
