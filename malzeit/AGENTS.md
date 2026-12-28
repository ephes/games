# Malzeit! (malzeit)

German browser games for multiplication tables, in TypeScript on plain canvas
and HTML, without a game library. Start with `README.md`.

## Structure

- `src/core/`: what all games share. `tasks.ts` chooses tasks, makes wrong
  answers and grades facts; `save.ts` stores everything under one key;
  `audio.ts` synthesises music and sounds; `ui.ts`, `paint.ts`, `face.ts`,
  `numpad.ts` and `parts.ts` are small helpers.
- `src/games/<id>/`: one folder per game. The rules (`sim.ts`, `garden.ts`,
  `quiz.ts`) know neither DOM nor canvas and take their random numbers from
  outside; `view.ts` or `draw.ts` only draws; `index.ts` connects both with
  input, sound and saving and exports a `Game` (see `core/app.ts`).
- `src/overview.ts`: the start page. `src/main.ts` lists the games.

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
