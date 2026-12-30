# NexNex

A small platformer with one trick: **trade places with light.** Everything with
a mint glow swaps positions with you at the press of a button. Nine levels, a
last fight, 24 stars, in German and English.

![Six scenes from the game](docs/screenshots.jpg)

Play it in the browser at <https://ephes.github.io/games/nexnex/>.

The idea and the rules are in [docs/concept.md](docs/concept.md), where the
pictures and sounds come from in [CREDITS.md](CREDITS.md).

## Play

You need [Rust](https://rustup.rs) 1.97.1 or newer. In this folder:

```bash
cargo run --release
```

The first build takes a few minutes.

| | Keyboard | Gamepad |
| --- | --- | --- |
| Run, aim | arrow keys or A D W S | left stick or d-pad |
| Jump | Space (or C, K) | A |
| Trade places | X (or J, Shift) | X, B or right shoulder |
| Drop through a thin floor | down + jump | down + jump |
| Back to the last lamp | R | Select |
| Pause | Esc or P | Start |

The game also pauses when its window loses the focus or the gamepad drops out.
There are no touch controls: on a phone or tablet it needs a keyboard or
gamepad.

Progress is saved after every level: on macOS in
`~/Library/Application Support/nexnex/save.json`, on Linux in
`~/.local/share/nexnex/save.json`, on Windows in `%APPDATA%\nexnex\save.json`,
in the browser in its local storage. `NEXNEX_SAVE` names another file.
A file that cannot be read is kept as `save.broken-1` and so on.

## In the browser

```bash
rustup target add wasm32-unknown-unknown
```

```bash
cargo install wasm-bindgen-cli --version 0.2.131 --locked
```

```bash
./web/build.sh
```

This fills `dist/`. Any static web server can serve that folder, for example
`python3 -m http.server -d dist 8080`. With `wasm-opt` from
[binaryen](https://github.com/WebAssembly/binaryen) installed the download gets
smaller. The version of `wasm-bindgen-cli` has to match the one in `Cargo.lock`.

## Levels

The game loads `assets/nexnex.ldtk`. There are two ways to change it:

- Open it in [LDtk](https://ldtk.io), save, then run
  `python3 tools/levels.py dump`. The text maps hold one thing per cell; if two
  share one, the script says so and writes nothing.
- Edit the text maps in `levels/`, then run `python3 tools/levels.py build`.
  The characters are explained at the top of the script.

Then let the solver find a way through, to be sure that there is one:

```bash
cargo run --release --bin solve -- 3
```

It plays level 3 with the real rules, takes every star and writes its keys to
`levels/runs/03.run`. Watch it with:

```bash
cargo run --release -- --level 3 --replay levels/runs/03.run
```

## Source

| | |
| --- | --- |
| `src/sim/` | the rules: whole pixels, 60 fixed steps per second, no engine |
| `src/level.rs` | reads the LDtk file |
| `src/game/` | Bevy: drawing, light, sound, menus, saving |
| `src/bin/solve.rs` | the solver |
| `tools/` | builds pictures, sounds and levels (Python; Pillow and NumPy) |

```bash
cargo test
```

This replays every recorded run and checks that it wins with all stars.
