# Malzeit!

Browser games for practising multiplication tables, in German, for children
from second grade on. They run on phones, tablets and computers. There are no
ads, no accounts and no network requests: everything is stored in the browser.

## Play

Needs Node.js 24 or 26. Once: `npm ci`. Then:

```bash
npm start
```

This opens <http://localhost:5275>. For a phone or tablet in the same network
run `npm run dev -- --host` and open the address it prints.

## The games

On the start page a child chooses the tables to practise. All games share one
memory: facts that were wrong come back after a few tasks and more often later,
and the tablecloth at the bottom of the page shows what is already known.

| Game         | What to do                                                              | Finger                           | Keyboard                    |
| ------------ | ----------------------------------------------------------------------- | -------------------------------- | --------------------------- |
| Rolle, Kloß! | A dumpling rolls along a table and over cakes; take the right plate     | Swipe                            | Arrow keys                  |
| Naschgarten  | Sow beds in rows, water them or wait for rain, count, sell, buy more    | Tap                              | 1 to 6 for the beds, digits |
| Popcorn      | Bounce from the pot to the moon; the right plate throws you a floor up  | Tap a plate, then hold and steer | Left and right, up to jump  |
| Krümelklau   | Lead ants to the right biscuit and home, away from cat and lemonade     | Tap where to walk, or drag       | Arrow keys                  |
| Eieruhr      | As many results as possible in 100 seconds, or a whole table for a seal | Number pad                       | Digits, Enter               |

Escape pauses or goes back. Music and sounds can be switched off on the start
page. Progress lives in the browser's local storage under the key `malzeit`;
clearing the site data starts again from nothing.

## Development

TypeScript, Vite and Vitest, as in `../platformer_js`. The structure and the
rules are in [AGENTS.md](AGENTS.md), how to add a game in
[docs/NEW_GAME.md](docs/NEW_GAME.md), changes in [CHANGELOG.md](CHANGELOG.md),
the origin of the font in [CREDITS.md](CREDITS.md).

```bash
npm run lint          # types
npm run test:run      # rules of all games
npm run test:browser  # plays every game in Chromium
npm run build         # into dist/
```

`npm run test:browser -- popcorn` checks a single game. The browser check needs `npx playwright install chromium` once.
