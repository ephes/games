# Adding a game

A game is one folder, `src/games/<id>/`. Nothing else has to change: the
overview, the tests and the browser check find the folder by themselves. If a
game needs something from the shared part that is missing, write it in the
game's folder first; it can move to `src/core/` later.

## Files

| File            | Purpose                                                                                                   |
| --------------- | --------------------------------------------------------------------------------------------------------- |
| `index.ts`      | Input, sound, HTML around the picture, saving. Exports the `Game` as default.                             |
| `sim.ts`        | The rules, without DOM, canvas, clock or `Math.random`; random numbers come in from outside.              |
| `view.ts`       | Draws the rules, never changes them.                                                                      |
| `style.css`     | Styles of this game only, imported by `index.ts`. Start selectors with `.<id>` unless the class is yours. |
| `rules.test.ts` | Tests of the rules. An automatic player should finish every level with several seeds.                     |
| `browser.ts`    | `play(page)`, a short round for `npm run test:browser`.                                                   |

`src/games/popcorn/` is a good one to copy from for a game on canvas,
`src/games/garten/` for one that is mostly HTML.

## Smallest `index.ts`

```ts
import type { App, Game } from '../../core/app.ts';
import { el, fit, loop } from '../../core/ui.ts';
import './style.css';

interface Progress {
  best: number;
}
/** The save may be damaged or from another version, so check everything. */
const readProgress = (d: Record<string, unknown>): Progress => ({
  best: typeof d.best === 'number' && d.best > 0 ? Math.floor(d.best) : 0
});

function mount(root: HTMLElement, app: App): () => void {
  const { audio, store } = app;
  let progress = store.game('beispiel', readProgress);
  const trainer = app.trainer();
  const canvas = el('canvas', { 'aria-hidden': 'true' });
  const panel = el('div', { class: 'panelwrap' });
  root.append(canvas, panel);

  const task = trainer.next(); // { a, b, result, key }
  // trainer.answer(task, value, { ms, typed }) grades and saves the fact.
  // progress = store.update('beispiel', readProgress, p => void p.best++);

  const unfit = fit(canvas, (w, h, dpr) => {});
  const stop = loop(
    () => {}, // 60 times per game second
    () => {} // after the steps, at most 60 times a second
  );
  return () => {
    // Everything that would outlive the game: loop, sizes, timers, song and
    // listeners on document, window or `root`.
    stop();
    unfit();
    audio.play(null);
  };
}

const beispiel: Game = {
  id: 'beispiel', // the name of the folder
  order: 60, // place on the overview; the games so far use 10 to 50
  title: 'Beispiel',
  about: 'Ein Satz für die Übersicht.',
  cover(ctx, w, h) {},
  mount
};
export default beispiel;
```

## What the shared part offers

- `core/tasks.ts`: `Trainer` picks tasks from the chosen tables and brings
  missed ones back after 3 or 4 tasks. `choices(task, n, rnd)` makes plausible
  wrong answers. `trainer.thinkTime(task)` says how many seconds a child
  should get at least.
- `core/save.ts`: `store.game(id, check)` reads and `store.update(id, check,
edit)` changes the progress of a game, safely with two open tabs. What is
  already on the screen may be older: follow the `storage` event, and compare
  before booking. Save a result before celebrating it.
- `core/audio.ts`: `play(song)`, `hush(paused)` and sounds such as `right`,
  `wrong`, `coin`, `jump`, `whoosh`, `fanfare`. All of it is synthesised. A `Song` is
  chords and a tune; its `beat` (`groove`, `bounce`, `soft`, `sneak`, `clock`)
  chooses the band in `core/band.ts` that plays bass, drums and chords to it.
- `core/ui.ts`: `el`, `fit`, `loop`, `swipes` (one swipe is one move, however
  long it is), `moveOf` for arrow keys and WASD, `away` to pause when the page is
  hidden or loses the focus, `offer` for the main button of a result page.
- `core/paint.ts`: circles, boxes, gradients, labels. `core/face.ts`: the face
  all figures share. `core/numpad.ts`: digits to tap or type.
  `core/parts.ts`: the list "Schau noch mal hin" for the end of a round.
- `src/styles.css`: `panelwrap` and `panel`, `go`, `quiet`, `hud`, `question`,
  `note`, `choices`, `sums`, `count`, `round`, `help touchonly` and
  `help keysonly`.

## What makes a game belong here

- The calculation is the move itself, not a quiz window that interrupts.
  Knowing the answer makes the child faster, richer or braver in the game.
- After a mistake the solution is shown and the child goes on soon after. A
  task counts as wrong once at most. Nothing already won is taken away, apart
  from what is being carried or risked at the moment.
- There is time to think. Pressure, if any, comes from the game world and the
  child can wait it out or choose an easier way.
- Understood within seconds: a title (`h1`) with one sentence, one big button, and the
  first task comes at once. No shop, currency or daily gift that is needed
  before the fun starts.
- Everything that matters moves in `step`, not while drawing. Only decoration such
  as confetti may count pictures: it gets slower where fewer are drawn.
- Works with a finger, with the keyboard, upright and sideways, from 320 pixels
  width. Pauses when the page is hidden or loses the focus.
- Looks like the same kitchen: cream, tomato red, butter yellow, warm ink, soft
  round shapes, checked cloth, the shared face. Its own idea, its own song.
- Words a child in second grade can read, in German, with `·` for times.
- Own ideas, names, graphics, sounds and texts only.

## Before you hand it over

```bash
npm run lint
npm run format:check
npx vitest run src/games/<id>
npm run test:browser -- <id>
```

`npm run dev -- --port <free port>` starts it for playing; in this mode
`window.<id>` may offer the rules to tools (see `import.meta.env.DEV` in the
other games). Play it with a finger-sized window and with the keyboard, and
look at pictures of every state. Leave `README.md`, `CHANGELOG.md` and
`src/core/` to whoever brings the games together, and name what should go
there.
