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
- For the voice: a Mac with Apple silicon and
  [uv](https://docs.astral.sh/uv/). The first run downloads the model, 4.5 GB,
  into the cache of Hugging Face.
- Only for `check.sh`: `whisper-cli` and a model file named in `WHISPER_MODEL`.

## The voices

The voices are synthetic. No person speaks in the films, and no real voice was
copied. `camera/voice.py` runs
[Qwen3-TTS](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-Base) (Apache 2.0)
on your own machine. `uv` gives the script its own environment with the versions
in `voice.py.lock`; the script names the exact version of the model.

There are two storytellers, `erzaehler` and `erzaehlerin`. A film names one of
them in its option `stimme` and keeps it to the end. `camera/voices/*.wav` are
the samples that the model follows. They were made with Qwen3-TTS VoiceDesign
from these descriptions:

- `erzaehler`: a warm, characterful male storyteller in his fifties, deep,
  slightly raspy, cosy, like the narrator of a German fairy tale audiobook, a
  smile in the voice, unhurried, curious and a little mysterious.
- `erzaehlerin`: a friendly female storyteller in her thirties, warm, bright,
  like the narrator of a children's audiobook, playful, a little excited to tell
  the story.

The model speaks a line a little differently each time. `camera/voices/takes.json`
holds the number of the take that was chosen for each line. A new or changed line
gets take 0: listen to it, and if it is not good, write another number there.
Spoken lines are kept in `films/out/voice/`.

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
