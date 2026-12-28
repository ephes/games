# Lampenfieber (platformer_js)

Browser platform game in TypeScript on a plain canvas, without a game library.
Start with `README.md`; the ideas are in `docs/CONCEPT.md`, level editing in
`docs/LEVELS.md`.

## Structure

- `src/sim/`: the whole game logic. Fixed 60 Hz steps, deterministic, no
  browser APIs. `World.step(keys)` advances one tick. `constants.ts` holds the
  tuning values.
- `src/levels/`: LDtk loader and `routes.json`, the recorded routes.
- `src/render/`: everything visible, drawn by code. Reads the world, never
  changes it.
- `src/core/`: input, sound, saves, texts (German and English).
- `src/ui/`: menus as ordinary HTML. `src/main.ts` ties it all together.
- `tools/`: solver, map drawing, browser check.

## Rules

- Keep the simulation deterministic: no `Math.random`, no clock, no DOM in
  `src/sim/`. The recorded routes depend on it.
- Any change to movement, enemies or levels can break the routes. Run
  `npm run levels:solve`, then `npm run test:run`.
- Every text needs German and English.
- The repository is public. New graphics, sounds and fonts need a licence that
  allows redistribution and an entry in `CREDITS.md`.
- `tsc` runs with `erasableSyntaxOnly`, and imports keep their `.ts` ending, so
  that Node can run the tools without a build.

## Checks

```bash
npm run lint
npm run format:check
npm run test:run
npm run test:browser
npm run build
```

In development builds `window.game` gives access to the running game:
`game.start(2)` jumps to a stage, `game.debug.world` is the simulation.

## Publishing

`.github/workflows/deploy-platformer.yml` runs only when started by hand and
publishes only with its `publish` option. A push does not change the public
version.
