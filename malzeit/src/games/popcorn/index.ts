import type { App, Game } from '../../core/app.ts';
import type { Song } from '../../core/audio.ts';
import { missedList } from '../../core/parts.ts';
import type { Trainer } from '../../core/tasks.ts';
import { away, el, fit, loop, moveOf, offer } from '../../core/ui.ts';
import { album, NAMES } from './friends.ts';
import { Climb, FLOORS, JAR, type Teacher } from './sim.ts';
import { View, zoneOf } from './view.ts';
import './style.css';

const SONG: Song = {
  bpm: 132,
  chords: [
    [0, 4, 7],
    [5, 9, 12],
    [7, 11, 14],
    [0, 4, 7],
    [9, 12, 16],
    [5, 9, 12],
    [7, 11, 14],
    [0, 4, 7]
  ],
  // prettier-ignore
  tune: [
    12, null, 16, null, 19, null, 16, null,
    17, null, 21, null, 17, null, null, null,
    19, null, 14, null, 19, 21, 23, null,
    24, null, null, 19, 16, null, null, null,
    21, null, 24, null, 21, null, 16, null,
    17, null, 21, 19, 17, null, null, null,
    14, null, 17, null, 19, null, 23, null,
    24, null, 19, null, 12, null, null, null
  ],
  voice: 'triangle',
  beat: 'bounce'
};

interface Progress {
  /** Floor to go on from; 0 is the pot. */
  floor: number;
  moons: number;
  /** Fewest mistakes on a whole way, or -1. */
  best: number;
  /** Where the way that is not finished yet began, and the mistakes on it. */
  from: number;
  mistakes: number;
  /** The floors whose friends are along on this way, and the caramel. */
  crew: number[];
  jar: number;
  /** For every floor: 1 once its friend came along, 2 once it is golden. */
  friends: number[];
  /** Most right answers in a row without a landing. */
  chain: number;
  /** Has steered a caramel flight before. */
  steered: boolean;
}
const count = (v: unknown, max = 1e9): number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0
    ? Math.min(max, Math.floor(v))
    : 0;
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
export const readProgress = (d: Record<string, unknown>): Progress => {
  const floor = count(d.floor, FLOORS - 1);
  const friends = list(d.friends);
  return {
    floor,
    moons: count(d.moons),
    best: d.best === 0 ? 0 : count(d.best) || -1,
    from: count(d.from, floor),
    mistakes: count(d.mistakes),
    crew: [...new Set(list(d.crew))].filter(
      (f): f is number =>
        Number.isInteger(f) && Number(f) >= 0 && Number(f) < floor
    ),
    jar: count(d.jar, JAR - 1),
    friends: NAMES.map((_, i) => count(friends[i], 2)),
    chain: count(d.chain, FLOORS),
    steered: d.steered === true
  };
};

/** Hops along behind the title; nothing it does counts. */
const dreamer: Teacher = {
  next: () => ({ a: 6, b: 7, result: 42, key: '6x7' }),
  answer: () => true
};

function mount(root: HTMLElement, app: App): () => void {
  const { audio, store } = app;
  let progress = store.game('popcorn', readProgress);
  const save = (edit: (p: Progress) => void): void => {
    progress = store.update('popcorn', readProgress, edit);
  };

  const view = new View();
  view.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let trainer: Trainer = app.trainer();
  let climb = new Climb(dreamer, progress.floor, Math.random, progress);
  let state: 'title' | 'play' | 'pause' | 'end' = 'title';
  /** Pictures for which everything stands still when something pops. */
  let hold = 0;
  /** Pictures until the result covers the party on the moon. */
  let party = 0;
  /** Mistakes on the way, once the moon is reached and saved. */
  let slips = -1;
  const touch = matchMedia('(pointer: coarse)').matches;

  const canvas = el('canvas', { 'aria-hidden': 'true' });
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const question = el('div', { class: 'question', role: 'status' });
  const note = el('div', { class: 'note', role: 'status' });
  const jar = el('span', { class: 'count jar' });
  const where = el('span', { class: 'count crew' });
  const hud = el(
    'div',
    { class: 'hud', hidden: true },
    el(
      'div',
      { class: 'hudrow' },
      where,
      el(
        'div',
        { class: 'hudright' },
        jar,
        el(
          'button',
          {
            class: 'round',
            type: 'button',
            'aria-label': 'Pause',
            onclick: () => pause()
          },
          el('i', { class: 'pauseicon' })
        )
      )
    ),
    question,
    note
  );
  const panel = el('div', { class: 'panelwrap' });
  root.append(canvas, hud, panel);

  let timer = 0;
  function say(text: string, ms = 1800): void {
    note.textContent = text;
    note.classList.add('show');
    clearTimeout(timer);
    timer = window.setTimeout(() => note.classList.remove('show'), ms);
  }
  function ask(text: string, look = ''): void {
    question.textContent = text;
    question.className = `question ${text ? 'show' : ''} ${look}`;
  }
  /** Finds out how far down the task and the note reach. */
  const measure = (): void => {
    // Sideways the note stands beside the task instead of below it.
    const below = getComputedStyle(note).position === 'absolute' ? 0 : 46;
    view.top = question.offsetTop + question.offsetHeight + below;
  };
  const askNow = (): void => {
    ask(`${climb.task.a} · ${climb.task.b}`);
    measure();
  };

  /** All friends in a picture; empty places show what is still to be found. */
  function book(): HTMLElement {
    const n = progress.friends.filter(Boolean).length;
    const gold = progress.friends.filter(f => f > 1).length;
    const picture = el('canvas', { 'aria-hidden': 'true' });
    const box = el('div', { class: 'bookpicture' }, picture);
    const paint = (w: number, h: number, dpr: number): void => {
      const c = picture.getContext('2d')!;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      album(c, w, h, progress.friends);
    };
    unbook();
    unbook = fit(picture, paint);
    return el(
      'div',
      { class: 'book' },
      el(
        'h3',
        {},
        n
          ? `${n} von ${FLOORS} Freunden${gold ? `, ${gold} golden` : ''}`
          : `${FLOORS} Freunde warten auf dich`
      ),
      box
    );
  }
  let unbook = (): void => {};

  /** Back into the pot. */
  const reset = (p: Progress): void => {
    p.floor = p.from = 0;
    p.mistakes = 0;
    p.crew = [];
    p.jar = 0;
  };
  /** Goes on from where the way is now; another tab may have climbed on. */
  function goOn(): void {
    save(p => {
      if (!p.floor) reset(p);
    });
    begin(progress.floor);
  }
  function startOver(): void {
    save(reset);
    begin(0);
  }
  /** The lowest floor whose friend was never met, or -1. */
  const lacking = (): number => progress.friends.indexOf(0);
  /** Goes straight to the floor of a friend; all others below come along. */
  function fetchFriend(floor: number): void {
    save(p => {
      p.floor = p.from = floor;
      p.mistakes = 0;
      p.crew = p.friends.flatMap((f, i) => (f && i < floor ? [i] : []));
      p.jar = 0;
    });
    begin(floor);
  }

  function title(): void {
    state = 'title';
    climb = new Climb(dreamer, progress.floor, Math.random, progress);
    view.jumpTo(climb);
    hud.hidden = true;
    audio.play(SONG);
    audio.hush(false);
    const { floor, moons, best } = progress;
    const lack = lacking();
    const go = el(
      'button',
      { type: 'button', class: 'go', onclick: goOn },
      floor ? `Weiter ab Etage ${floor}` : 'Los geht’s'
    );
    panel.replaceChildren(
      el(
        'section',
        { class: 'panel' },
        el('h1', {}, 'Popcorn'),
        el(
          'p',
          {},
          'Rechne richtig, dann macht es Popp! So kommst du mit deinen Freunden vom Topf bis zum Mond.'
        ),
        moons
          ? el(
              'p',
              { class: 'help' },
              `Schon ${moons} Mal auf dem Mond gewesen, bestes Mal mit ${best < 0 ? 'einigen' : best} ${best === 1 ? 'Fehler' : 'Fehlern'}.`
            )
          : null,
        go,
        moons && lack > 0 && lack !== floor
          ? el(
              'button',
              {
                type: 'button',
                class: 'quiet',
                onclick: () => fetchFriend(lack)
              },
              `${NAMES[lack]!} fehlt noch: ab Etage ${lack}`
            )
          : null,
        book(),
        floor
          ? el(
              'button',
              { type: 'button', class: 'quiet', onclick: startOver },
              'Von vorn anfangen'
            )
          : null,
        el(
          'p',
          { class: 'help touchonly' },
          'Tippe auf den richtigen Teller. Ein volles Karamellglas holt verlorene Freunde oder macht einen golden.'
        ),
        el(
          'p',
          { class: 'help keysonly' },
          'Pfeil links, hoch und rechts sind die drei Teller. Ein volles Karamellglas holt verlorene Freunde oder macht einen golden.'
        ),
        el(
          'button',
          { type: 'button', class: 'quiet', onclick: () => app.exit() },
          'Zurück zur Übersicht'
        )
      )
    );
    go.focus({ preventScroll: true });
  }

  function begin(floor: number): void {
    audio.unlock();
    trainer = app.trainer();
    climb = new Climb(trainer, floor, Math.random, progress);
    view.jumpTo(climb);
    held.clear();
    state = 'play';
    slips = -1;
    panel.replaceChildren();
    hud.hidden = false;
    climb.events = [];
    askNow();
    say(floor ? zoneOf(floor) : 'Welcher Teller ist richtig?', 3500);
    hudNow();
    (document.activeElement as HTMLElement | null)?.blur();
  }
  function hudNow(): void {
    where.textContent = String(climb.crew.length);
    jar.textContent = `${climb.jar}/${JAR}`;
    jar.style.setProperty('--full', `${(climb.jar / JAR) * 100}%`);
  }

  function pause(): void {
    if (state !== 'play') return;
    const top = climb.floor === FLOORS;
    state = 'pause';
    audio.hush(true);
    const on = el(
      'button',
      { type: 'button', class: 'go', onclick: () => resume() },
      'Weiterhüpfen'
    );
    panel.replaceChildren(
      el(
        'section',
        { class: 'panel' },
        el('h2', {}, 'Pause'),
        on,
        el(
          'button',
          {
            type: 'button',
            class: 'quiet',
            onclick: () => (top ? end() : title())
          },
          'Aufhören'
        ),
        el(
          'p',
          { class: 'help' },
          top
            ? 'Alle Etagen sind geschafft.'
            : `Etage ${climb.floor} ist gespeichert.`
        )
      )
    );
    on.focus();
  }
  function resume(): void {
    held.clear();
    state = 'play';
    audio.hush(false);
    panel.replaceChildren();
  }

  /** Saves a finished climb, once, however the child leaves it. */
  function arrive(): void {
    if (slips >= 0 || state === 'title' || climb.floor < FLOORS) return;
    const { mistakes, from } = progress;
    slips = mistakes;
    save(p => {
      p.moons++;
      // Only a way that began in the pot can be the best.
      if (!from) p.best = p.best < 0 ? mistakes : Math.min(p.best, mistakes);
      reset(p);
    });
  }

  function end(): void {
    arrive();
    state = 'end';
    party = 0;
    hud.hidden = true;
    const { crew } = climb;
    const lack = lacking();
    const again = el(
      'button',
      {
        type: 'button',
        class: 'go',
        onclick: () => {
          // Unless another tab is on its way up by now.
          store.reload();
          const { floor } = store.game('popcorn', readProgress);
          if (lack > 0 && !floor) fetchFriend(lack);
          else goOn();
        }
      },
      lack > 0 ? `${NAMES[lack]!} holen` : 'Noch mal hoch'
    );
    panel.replaceChildren(
      el(
        'section',
        { class: 'panel' },
        el('h2', {}, 'Du bist auf dem Mond!'),
        el(
          'dl',
          { class: 'sums' },
          el(
            'div',
            {},
            el('dt', {}, 'Freunde dabei'),
            el('dd', {}, `${crew.length} von ${FLOORS}`)
          ),
          el(
            'div',
            {},
            el('dt', {}, 'Danebengehüpft'),
            el('dd', {}, `${slips} Mal`)
          ),
          el(
            'div',
            {},
            el('dt', {}, 'Rekord ohne Landung'),
            el('dd', {}, String(progress.chain))
          )
        ),
        again,
        book(),
        missedList(trainer),
        el(
          'button',
          { type: 'button', class: 'quiet', onclick: () => app.exit() },
          'Zurück zur Übersicht'
        )
      )
    );
    offer(again);
  }

  /** Friends and caramel, as the climb has them now. */
  const keep = (): void =>
    save(p => {
      p.crew = [...climb.crew];
      p.jar = climb.jar;
      p.friends = p.friends.map((f, i) => Math.max(f, climb.friends[i]!));
    });

  /** What happens on the way to the ears, the eyes and the disk. */
  function react(): void {
    for (const e of climb.events.splice(0)) {
      switch (e.is) {
        case 'bounce':
          if (view.nudge) {
            view.nudge = false;
            say('Gelandet. Denk in Ruhe nach.', 2600);
          }
          audio.jump();
          break;
        case 'sweet':
          audio.coin(climb.jar);
          view.burst(climb.x, climb.y + 0.5, ['#f7bd62', '#fff3c9'], 4);
          break;
        case 'flight':
          ask('');
          audio.fanfare();
          say(
            climb.floor === FLOORS
              ? 'Auf zum Mond!'
              : !progress.steered
                ? `Lenke mit ${touch ? 'dem Finger' : 'den Pfeilen'}!`
                : climb.behind.length
                  ? `Fang Karamell für ${NAMES[climb.behind[0]!]!}!`
                  : 'Karamellflug!',
            2600
          );
          break;
        case 'flown':
          audio.whoosh();
          view.pop(climb.x, climb.y, 24);
          say(
            e.got === e.of
              ? 'Alles Karamell gefangen!'
              : `${e.got} Karamell! ${climb.floor < FLOORS ? zoneOf(climb.floor) : ''}`,
            2200
          );
          keep();
          if (climb.steered) save(p => (p.steered = true));
          break;
        case 'jar': {
          const name = NAMES[e.friend]!;
          keep();
          audio.pop();
          audio.fanfare();
          view.pop(climb.x, climb.y, 30);
          if (e.does === 'fetch') {
            view.fetched(e.friend, climb);
            say(`${name} ist wieder da!`, 2600);
          } else if (e.does === 'gild') {
            view.glow(e.friend);
            say(`Karamell macht ${name} golden!`, 2600);
          } else say('Glas voll, und alle sind golden!', 2600);
          break;
        }
        case 'right': {
          const i = e.floor;
          const met = progress.friends[i]! > 0;
          const name = NAMES[i]!;
          hold = view.calm ? 0 : 4;
          audio.bump();
          audio.pop();
          audio.right(Math.max(0, climb.chain - 1));
          audio.whoosh();
          view.pop(e.plate.x, e.plate.y, e.air ? 40 : 24);
          if (climb.chain > 1)
            view.shout(e.plate.x, e.plate.y, `${climb.chain}×`);
          view.feel('jubelt', 1);
          save(p => {
            p.floor = Math.min(i + 1, FLOORS - 1);
            p.chain = Math.max(p.chain, climb.chain);
          });
          keep();
          // Told once per way, until it was done for the first time.
          view.nudge = i === 0 && !progress.chain;
          if (view.nudge) say('Du schwebst! Tippe schon jetzt.', 9000);
          else if (!e.friend) say(`${name} bleibt hier. Karamell hilft!`, 2600);
          else if (climb.chain > 1) say(`${climb.chain} ohne Landung!`);
          else if (e.air) say('Im Flug! Dafür gibt es Karamell.');
          else if (!met) say(`${name} ist dabei!`);
          break;
        }
        case 'wrong':
          audio.wrong();
          audio.clink();
          view.feel('taumelt', 1.4);
          ask(`${e.task.a} · ${e.task.b} = ${e.task.result}`, 'learn');
          view.nudge = false;
          say(`Spring auf die ${e.task.result}.`, 2600);
          save(p => p.mistakes++);
          break;
        case 'task':
          askNow();
          break;
        case 'moon':
          arrive();
          state = 'end';
          party = 170;
          hud.hidden = true;
          audio.fanfare();
          view.pop(climb.x, climb.y, 60);
      }
    }
  }

  // --- Steering -----------------------------------------------------------------

  const held = new Set<string>();
  const COLUMN = { left: 0, up: 1, right: 2, down: -1 };
  const keydown = (e: KeyboardEvent): void => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (state === 'play') pause();
      else if (state === 'pause') resume();
      else if (party) end();
      else if (e.code === 'Escape') app.exit();
      return;
    }
    const move = moveOf(e);
    if (state !== 'play' || !move) return;
    e.preventDefault();
    if (move === 'left' || move === 'right') held.add(e.code);
    if (climb.flying) climb.aim = null;
    else if (!e.repeat) climb.pick(COLUMN[move]);
  };
  const keyup = (e: KeyboardEvent): void => void held.delete(e.code);
  let finger = -1;
  const point = (e: PointerEvent): void => {
    if (e.type === 'pointerdown') {
      if (state !== 'play' || (e.target as Element).closest('button')) return;
      finger = e.pointerId;
      canvas.setPointerCapture(finger);
    }
    if (e.pointerId !== finger) return;
    const x = view.column(e.clientX - root.getBoundingClientRect().left);
    if (climb.flying) climb.aim = x;
    else if (e.type === 'pointerdown')
      climb.pick(Math.max(0, Math.min(2, Math.round((x - 1.75) / 3.25))));
  };
  const lift = (e: PointerEvent): void => {
    // It stays in the column touched last, so tapping is enough as well.
    if (e.pointerId === finger) finger = -1;
  };
  canvas.addEventListener('pointerdown', point);
  canvas.addEventListener('pointermove', point);
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  document.addEventListener('keydown', keydown);
  document.addEventListener('keyup', keyup);
  const unaway = away(() => {
    held.clear();
    pause();
  });

  /** Another tab has saved. */
  const elsewhere = (): void => {
    if (state !== 'title') return;
    progress = store.game('popcorn', readProgress);
    title();
  };
  addEventListener('storage', elsewhere);

  let dpr = 1;
  const unfit = fit(canvas, (w, h, d) => {
    dpr = d;
    view.size(w, h);
    if (!hud.hidden) measure();
    view.jumpTo(climb);
    view.draw(ctx, climb, dpr);
  });
  const stop = loop(
    () => {
      if (state === 'pause' || (hold && hold--)) return;
      if (state === 'play')
        climb.steer = [...held].reduce(
          (n, code) => n + (['ArrowLeft', 'KeyA'].includes(code) ? -1 : 1),
          0
        );
      climb.step();
      if (state === 'play') {
        react();
        hudNow();
      } else {
        climb.events = [];
        if (party % 14 === 13)
          view.burst(
            1 + Math.random() * 8,
            climb.base + 4 + Math.random() * 5,
            ['#ffd36b', '#ff8f6b', '#93c83e', '#fff8e4', '#cfd3ff'],
            22
          );
        if (party && !--party) end();
      }
    },
    () => {
      if (state !== 'pause') view.draw(ctx, climb, dpr, hold > 0);
    }
  );
  title();
  if (import.meta.env.DEV)
    Object.assign(window, { popcorn: { climb: () => climb, view } });

  return () => {
    arrive();
    stop();
    unfit();
    unbook();
    clearTimeout(timer);
    audio.play(null);
    document.removeEventListener('keydown', keydown);
    document.removeEventListener('keyup', keyup);
    removeEventListener('storage', elsewhere);
    unaway();
  };
}

const popcorn: Game = {
  id: 'popcorn',
  order: 30,
  title: 'Popcorn',
  about:
    'Lass es poppen! Mit jeder richtigen Antwort fliegen mehr Freunde mit zum Mond.',
  cover(c, w, h) {
    const task = { a: 7, b: 8, result: 56, key: '7x8' };
    const climb = new Climb(
      { next: () => task, answer: () => true },
      11,
      () => 0.37,
      {
        crew: [0, 1, 7, 2, 9, 10, 4],
        jar: 0,
        friends: [1, 1, 1, 0, 1, 0, 0, 2]
      }
    );
    climb.x = 5;
    climb.y += 0.6;
    const view = new View();
    view.calm = true;
    view.scale = false;
    view.zoom = 1.35;
    view.size(w, h);
    view.jumpTo(climb, 0.7);
    view.draw(c, climb, c.getTransform().a, true);
  },
  mount
};
export default popcorn;
