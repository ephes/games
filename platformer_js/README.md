# Lampenfieber

A platform game for the browser. You are Docht, the last candle still burning
on the coast. Throw your flame, see what its light changes, then leap after it.
Six stages lead to the top of the lighthouse, where the Snuffer is waiting.

The version at <https://ephes.github.io/games/platformer/> is still the game
that was here before. How games are published: [site](../site/README.md).

## Play

Needs Node.js 24 or 26.

```bash
npm ci
npm run dev
```

Then open <http://localhost:5173>. To try it on a phone in the same network,
run `npm run dev -- --host`.

|        | Keyboard                    | Gamepad             | Touch                       |
| ------ | --------------------------- | ------------------- | --------------------------- |
| Run    | arrows, `A` `D`             | stick, cross        | drag on the left            |
| Jump   | space, `C`, `Z`\*, `K`      | A, Y                | arrow button                |
| Flame  | `X`, `J`, `L`, shift, enter | B, X, right buttons | flame button                |
| Aim    | hold a direction            | hold a direction    | swipe on the flame button   |
| Leap   | flame again                 | flame again         | tap the flame button again  |
| Recall | down and flame              | down and flame      | drag down and tap the flame |
| Pause  | escape, `P`                 | start               | pause button                |

\* On a German keyboard this key is labelled `Y`.

On the iPhone the game fills the screen when it is started from the home screen
(Share, then Add to Home Screen).

Progress is stored in the browser. The settings offer easier rules, separate
volumes and switches for shaking and flashes. The game speaks German and
English.

## Develop

```bash
npm run test:run       # rules, saves, and every stage replayed to its end
npm run test:browser   # plays all stages in Chromium, checks keys, gamepad, touch
npm run levels:solve   # finds new routes after a level was edited
npm run build          # type check and production build in dist/
npm run build:docs     # redraws docs/levels.svg
```

`npm run test:browser` needs Chromium once: `npx playwright install chromium`.

- [Game concept](docs/CONCEPT.md): rules, stages, feel and why it is built
  this way
- [Editing levels](docs/LEVELS.md) with LDtk
- [Map of all stages](docs/levels.svg) with the recorded routes
- [Credits](CREDITS.md)
- [Changelog](CHANGELOG.md)
