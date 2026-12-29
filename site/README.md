# The page with all games

<https://ephes.github.io/games/> shows every game that is public, and each one
runs in the browser from there. GitHub Pages serves the branch `gh-pages`; no
GitHub Actions of our own are involved.

```bash
node site/publish.mjs          # build into site/dist and check it
node site/publish.mjs --push   # the same, then publish and check the live page
```

Needs Node.js 24 or 26, `npm ci` in `malzeit/` and once
`npx playwright install chromium` there. `--push` works only from a clean
checkout of `main` that is pushed. Every publication is a commit on `gh-pages`,
so an older page can be brought back from there.

## Add a game

1. Its build has to work in a subfolder (`base: './'`) and store its progress
   under a name of its own: all games share one local storage.
2. Add it to `GAMES` in `publish.mjs`.
3. Add an `<article>` in `page/index.html` in the game's own look: what it is, how it
   is played, what it needs, a picture and a link. Pictures go to
   `page/shots/`. A film is optional: `page/films/<name>.mp4`
   (H.264 and AAC, 720 x 1280, under 9 MB) with a picture `<name>.jpg`, and a
   button with `data-film="<name>"`. It loads only when someone wants to see it.

A game goes public only after its owner has played it and said so.

`platformer/` is the old platform game, kept as it was published in December
2025 (`KEEP` in `publish.mjs`). The overview does not list it.
