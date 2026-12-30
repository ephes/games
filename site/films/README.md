# The films of Lampenfieber and NexNex

Like the [films of Malzeit!](../../malzeit/films/README.md), but wide: the game
takes the full width and one line of text stands below it. The clock, the voice
and the sound mix come from `malzeit/films/camera/`; what that README says about
the voice, `ffmpeg` and Chromium holds here too.

```bash
node site/films/nexnex.mjs --bilder 3,8.5   # only pictures at these seconds
node site/films/nexnex.mjs --probe          # the whole film, small and quick
node site/films/nexnex.mjs                  # the whole film, 1920 x 1200, 60 fps
malzeit/films/camera/small.sh nexnex site/films/out 5.3   # for the page, still from second 5.3
malzeit/films/camera/check.sh nexnex site/films/out       # contact sheet, loudness, spoken words
```

Everything lands in `site/films/out/`, which is not committed. Look at the
contact sheet and listen to the film, then copy `nexnex-web.mp4` and
`nexnex-web.jpg` to `site/page/films/nexnex.mp4` and `.jpg`.

The scenes replay the solutions that come with the games, key by key:
`platformer_js/src/levels/routes.json` and `nexnex/levels/runs/`. `szene(level,
tick)` jumps to a moment of such a solution and `bis(tick)` films up to another.
When a level or its solution changes, the moments in the script have to be
looked up again.

- **Lampenfieber** runs from its source and needs `npm ci` in `malzeit/` and
  `platformer_js/`.
- **NexNex** runs from `nexnex/dist/`, so build it first
  ([its README](../../nexnex/README.md)). The script blanks the hints inside the
  levels, because they would stand beside the line below.
