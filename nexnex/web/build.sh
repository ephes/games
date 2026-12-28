#!/bin/sh
# Builds the browser version into dist/. See the README for what it needs.
set -eu
cd "$(dirname "$0")/.."

# Keep the name of the home folder out of the published file.
export RUSTFLAGS="--remap-path-prefix=$HOME="
cargo build --profile web --target wasm32-unknown-unknown --bin nexnex
target="${CARGO_TARGET_DIR:-target}/wasm32-unknown-unknown/web/nexnex.wasm"

rm -rf dist
mkdir dist
wasm-bindgen --no-typescript --remove-name-section --remove-producers-section --target web --out-dir dist --out-name nexnex "$target"
if command -v wasm-opt >/dev/null; then
    wasm-opt -Oz --all-features -o dist/small.wasm dist/nexnex_bg.wasm
    mv dist/small.wasm dist/nexnex_bg.wasm
fi
cp web/index.html dist/
cp -R assets dist/assets
du -sh dist
