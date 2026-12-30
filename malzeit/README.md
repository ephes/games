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

| Game          | What to do                                                                                                                                  | Finger                                    | Keyboard                                                                |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | ----------------------------------------------------------------------- |
| Rolle, Kloß!  | Roll along set tables, each with its own twist; right answers make the dumpling grow, the third one a giant that hunts golden pots          | Swipe, tap a plate                        | Arrow keys, 1 to 3 for the plates                                       |
| Naschgarten   | Pick the cloud with the right result, choose small or big beds, count, sell, pull out giants with friends                                   | Tap                                       | 1 to 6 for the beds, arrows for the clouds, 1 and 2 at the rope, digits |
| Popcorn       | The right plate shoots you a floor up; answer while you float, collect 24 friends and caramel                                               | Tap a plate; steer in caramel flights     | Left, up, right for the plates; left and right to steer                 |
| Krümelklau    | Pile up the right biscuits and carry them home; stand still in the light of the cat, dress it up, carry it away                             | Tap where to walk, or drag                | Arrow keys                                                              |
| Eieruhr       | Every result hatches a chick, after five the first animal, then every tenth; 100 seconds, or a whole table for a seal                       | Number pad                                | Digits, Enter                                                           |
| Wal in Sicht! | Buy a ship, sail out, let down the boat, load the harpoon and hit the whale with the right result; from 8 years on, with a note for parents | Hold beside the ship, tap boat and whales | Left and right, Space, 1 to 3 for the whales; right mouse button loads  |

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
