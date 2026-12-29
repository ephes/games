# Malzeit! (malzeit)

German browser games for multiplication tables, in TypeScript on plain canvas
and HTML, without a game library. Start with `README.md`.

## Structure

- `src/core/`: what all games share. `tasks.ts` chooses tasks, makes wrong
  answers and grades facts; `save.ts` stores everything under one key;
  `audio.ts` synthesises music and sounds, `band.ts` writes bass and drums; `ui.ts`, `paint.ts`, `face.ts`,
  `numpad.ts` and `parts.ts` are small helpers.
- `src/games/<id>/`: one folder per game with its rules, drawing, styles, tests
  and browser check. `src/main.ts` finds the folders by itself. How to add one:
  [docs/NEW_GAME.md](docs/NEW_GAME.md).
- `films/`: scripts and camera for the films on the public page.
- `src/overview.ts`: the start page. `tests/`: tests of the shared part.

## Rules

- Children play this. Never punish slow answers, always show the solution
  after a mistake, and count each task at most once as wrong.
- Every game works with a finger, with the keyboard, upright and sideways.
- No network requests at run time, no tracking, no external assets.
- The repository is public. Take no code, graphics, sounds, texts, figures or
  names from other learning games. New fonts need an entry in `CREDITS.md`.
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

`test:browser` needs Chromium once: `npx playwright install chromium`.
