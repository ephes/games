# The films

Scripts for the five films on <https://ephes.github.io/games/>. Each one plays
the real game picture by picture, speaks and writes a line below it, and mixes
in the game's own sounds and music. Comments and helpers are in German, like
the films.

```bash
node films/eieruhr.mjs --bilder 3,8.5   # only pictures at these seconds
node films/eieruhr.mjs --probe          # the whole film, small and quick
node films/eieruhr.mjs                  # the whole film, 1080 x 1920, 60 fps
STARTBILD=1 node films/eieruhr.mjs      # the still picture for the page
films/camera/small.sh eieruhr           # film and still for the page
films/camera/check.sh eieruhr           # contact sheet, loudness, spoken words
```

Everything lands in `films/out/`, which is not committed. Look at the contact
sheet and listen to the film, then copy `eieruhr-web.mp4` and `eieruhr-web.jpg`
to `../site/page/films/eieruhr.mp4` and `.jpg`.

## What it needs

- `npm ci` and Chromium as for the browser check; the graphics settings are for
  a Mac.
- `ffmpeg` and `ffprobe`.
- The voice: a checkout of [voxhelm](https://github.com/ephes/voxhelm) with its
  Kokoro models and the voice `martin`, in `~/projects/voxhelm` or where
  `VOXHELM` points to. Spoken lines are kept in `films/out/voice/`.
- Only for `check.sh`: `whisper-cli` and a model file named in `WHISPER_MODEL`.

## How a script works

The game's clock stands still between two pictures, so nothing stutters, and
sounds are computed on the same clock. `camera/camera.mjs` explains the calls;
the most used ones are:

- `f.sag(spoken, shown)` speaks and shows a line, `f.satz()` films until it ends.
- `f.lauf(ms)` films, `f.vor(ms)` lets time pass without filming, `f.bis(test)`
  films until something happens in the game.
- `f.tippe`, `f.wisch` and `f.taste` are real input, `f.js` runs code in the game.
- `f.titel`, `f.teil`, `f.ring` and `f.zoom` put something on top or move closer.

A script depends on the inside of its game. After a change to a game, run
`--probe` and look at the film before replacing the old one.
