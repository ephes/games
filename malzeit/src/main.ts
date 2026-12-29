import type { App, Game } from './core/app.ts';
import { Audio } from './core/audio.ts';
import { openDisk, Store } from './core/save.ts';
import { Trainer } from './core/tasks.ts';
import { overview } from './overview.ts';

// Every folder in `games/` is a game; there is no list to keep.
const GAMES = Object.values(
  import.meta.glob<Game>('./games/*/index.ts', {
    eager: true,
    import: 'default'
  })
).sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));

const store = new Store(openDisk());
const audio = new Audio();
audio.set(store.now.music, store.now.sound);
const root = document.getElementById('app')!;
let leave = (): void => {};

const app: App = {
  store,
  audio,
  trainer: () =>
    new Trainer(
      () => store.now,
      () => store.now.facts,
      store.answered
    ),
  exit: () => {
    location.hash = '';
  }
};

function show(): void {
  leave();
  root.replaceChildren();
  const game = GAMES.find(g => `#${g.id}` === location.hash);
  document.title = game ? `${game.title} – Malzeit!` : 'Malzeit!';
  root.className = game ? `game ${game.id}` : 'overview';
  scrollTo(0, 0);
  leave = game ? game.mount(root, app) : overview(root, app, GAMES);
}

for (const e of ['pointerup', 'keydown'])
  document.addEventListener(e, audio.unlock, true);
addEventListener('hashchange', show);
addEventListener('storage', () => store.reload());
// Pictures are painted with this font, so wait for it, but not for ever.
void Promise.race([
  document.fonts.load('700 20px Fraunces').catch(() => {}),
  new Promise(done => setTimeout(done, 2500))
]).then(show);
