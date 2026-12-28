import type { App, Game } from '../../core/app.ts';
import type { Song } from '../../core/audio.ts';
import { missedList } from '../../core/parts.ts';
import type { Trainer } from '../../core/tasks.ts';
import { el, fit, loop, offer } from '../../core/ui.ts';
import { Climb, FLOORS, type Teacher } from './sim.ts';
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
  /** Mistakes on the way that is not finished yet. */
  mistakes: number;
  sweets: number;
}
const count = (v: unknown, max = 1e9): number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0
    ? Math.min(max, Math.floor(v))
    : 0;
export const readProgress = (d: Record<string, unknown>): Progress => ({
  floor: count(d.floor, FLOORS - 1),
  moons: count(d.moons),
  best: d.best === 0 ? 0 : count(d.best) || -1,
  mistakes: count(d.mistakes),
  sweets: count(d.sweets)
});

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
  let climb = new Climb(dreamer, progress.floor);
  let state: 'title' | 'play' | 'pause' | 'end' = 'title';

  const canvas = el('canvas', { 'aria-hidden': 'true' });
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const question = el('div', { class: 'question', role: 'status' });
  const note = el('div', { class: 'note', role: 'status' });
  const sweets = el('span', { class: 'count sweets' });
  const where = el('span', { class: 'count' });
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
        sweets,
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
  const askNow = (): void => ask(`${climb.task.a} · ${climb.task.b}`);

  function title(): void {
    state = 'title';
    climb = new Climb(dreamer, progress.floor);
    view.jumpTo(climb);
    hud.hidden = true;
    audio.play(SONG);
    audio.hush(false);
    const { floor, moons, best } = progress;
    const go = el(
      'button',
      { type: 'button', class: 'go', onclick: () => begin(floor) },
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
          'Hüpf aus dem Topf bis zum Mond. Auf jeder Etage bringt dich der richtige Teller weiter.'
        ),
        moons
          ? el(
              'p',
              { class: 'help' },
              `Schon ${moons} Mal auf dem Mond gewesen, bestes Mal mit ${best < 0 ? 'einigen' : best} ${best === 1 ? 'Fehler' : 'Fehlern'}.`
            )
          : null,
        go,
        floor
          ? el(
              'button',
              { type: 'button', class: 'quiet', onclick: () => begin(0) },
              'Von vorn anfangen'
            )
          : null,
        el(
          'p',
          { class: 'help touchonly' },
          'Tippe auf einen Teller, dann springt das Popcorn hin. Danach folgt es deinem Finger.'
        ),
        el(
          'p',
          { class: 'help keysonly' },
          'Lenke mit den Pfeiltasten. Hoch springt zum Teller.'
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
    climb = new Climb(trainer, floor);
    if (floor === 0)
      save(p => {
        p.floor = 0;
        p.mistakes = 0;
      });
    view.jumpTo(climb);
    held.clear();
    state = 'play';
    panel.replaceChildren();
    hud.hidden = false;
    climb.events = [];
    askNow();
    say(
      floor ? zoneOf(floor) : 'Hüpf auf den Teller mit dem richtigen Ergebnis!',
      3500
    );
    hudNow();
    (document.activeElement as HTMLElement | null)?.blur();
  }
  function hudNow(): void {
    where.textContent = `Etage ${climb.floor}`;
    sweets.textContent = String(climb.sweets);
  }

  function pause(): void {
    if (state !== 'play') return;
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
          { type: 'button', class: 'quiet', onclick: () => title() },
          'Aufhören'
        ),
        el('p', { class: 'help' }, `Etage ${climb.floor} ist gespeichert.`)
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

  function end(): void {
    state = 'end';
    const mistakes = progress.mistakes;
    save(p => {
      p.moons++;
      p.best = p.best < 0 ? mistakes : Math.min(p.best, mistakes);
      p.floor = 0;
      p.mistakes = 0;
    });
    hud.hidden = true;
    audio.fanfare();
    const again = el(
      'button',
      { type: 'button', class: 'go', onclick: () => begin(0) },
      'Noch mal hoch'
    );
    panel.replaceChildren(
      el(
        'section',
        { class: 'panel' },
        el('h2', {}, 'Du bist auf dem Mond!'),
        el(
          'dl',
          { class: 'sums' },
          el('div', {}, el('dt', {}, 'Etagen'), el('dd', {}, String(FLOORS))),
          el(
            'div',
            {},
            el('dt', {}, 'Danebengehüpft'),
            el('dd', {}, `${mistakes} Mal`)
          ),
          el(
            'div',
            {},
            el('dt', {}, 'Karamell heute'),
            el('dd', {}, String(climb.sweets))
          )
        ),
        missedList(trainer),
        again,
        el(
          'button',
          { type: 'button', class: 'quiet', onclick: () => app.exit() },
          'Zurück zur Übersicht'
        )
      )
    );
    offer(again);
  }

  let streak = 0;
  function react(): void {
    for (const e of climb.events.splice(0)) {
      switch (e.is) {
        case 'bounce':
          audio.jump();
          break;
        case 'spring':
          audio.squash();
          audio.whoosh();
          break;
        case 'break':
          audio.bump();
          break;
        case 'sweet':
          audio.coin(climb.sweets);
          view.burst(climb.x, climb.y, ['#f7bd62', '#fff3c9'], 6);
          save(p => p.sweets++);
          break;
        case 'right': {
          streak = e.clean ? streak + 1 : 0;
          audio.right(streak - 1);
          if (e.clean) audio.whoosh();
          view.burst(
            climb.x,
            climb.y,
            ['#ffd36b', '#93c83e', '#fff8e4', '#d8402f'],
            e.clean ? 30 : 10
          );
          view.feel('jubelt', 1);
          const next = e.floor + 1;
          save(p => (p.floor = Math.min(next, FLOORS - 1)));
          if (next < FLOORS && zoneOf(next) !== zoneOf(e.floor)) {
            say(zoneOf(next), 2600);
            audio.fanfare();
          } else if (next === FLOORS) {
            ask('');
            say('Nur noch ein paar Sprünge bis zum Mond!', 4000);
          } else if (streak >= 3) say(`${streak} in Folge!`);
          break;
        }
        case 'wrong':
          streak = 0;
          audio.wrong();
          audio.clink();
          view.feel('taumelt', 1.4);
          ask(`${e.task.a} · ${e.task.b} = ${e.task.result}`, 'learn');
          say(`Spring auf die ${e.task.result}.`, 2600);
          save(p => p.mistakes++);
          break;
        case 'task':
          askNow();
          break;
        case 'moon':
          end();
      }
    }
  }

  // --- Steering -----------------------------------------------------------------

  const held = new Set<string>();
  const SIDE: Record<string, number> = {
    ArrowLeft: -1,
    KeyA: -1,
    ArrowRight: 1,
    KeyD: 1
  };
  const keydown = (e: KeyboardEvent): void => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (state === 'play') pause();
      else if (state === 'pause') resume();
      else if (e.code === 'Escape') app.exit();
      return;
    }
    if (state !== 'play') return;
    if (['ArrowUp', 'KeyW', 'Space'].includes(e.code)) {
      e.preventDefault();
      if (!e.repeat) climb.jump();
      return;
    }
    if (!(e.code in SIDE)) return;
    e.preventDefault();
    climb.aim = null;
    held.add(e.code);
  };
  const keyup = (e: KeyboardEvent): void => void held.delete(e.code);
  let finger = -1;
  const point = (e: PointerEvent): void => {
    if (e.type === 'pointerdown') {
      if (state !== 'play' || (e.target as Element).closest('button')) return;
      finger = e.pointerId;
      canvas.setPointerCapture(finger);
      climb.jump();
    }
    if (e.pointerId !== finger) return;
    const b = root.getBoundingClientRect();
    climb.aim = view.column((e.clientX - b.left) / b.width);
  };
  const lift = (e: PointerEvent): void => {
    // It stays below the place touched last, so tapping is enough as well.
    if (e.pointerId === finger) finger = -1;
  };
  canvas.addEventListener('pointerdown', point);
  canvas.addEventListener('pointermove', point);
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  document.addEventListener('keydown', keydown);
  document.addEventListener('keyup', keyup);
  const hidden = (): void => {
    held.clear();
    if (document.hidden) pause();
  };
  document.addEventListener('visibilitychange', hidden);
  addEventListener('blur', hidden);

  let dpr = 1;
  const unfit = fit(canvas, (w, h, d) => {
    dpr = d;
    view.size(w, h);
    view.jumpTo(climb);
    view.draw(ctx, climb, dpr);
  });
  const stop = loop(
    () => {
      if (state === 'title') {
        // Bounces on the spot behind the title.
        climb.aim = 5 + Math.sin(climb.time) * 0.6;
        climb.step();
        climb.events = [];
      } else if (state === 'play') {
        climb.steer = [...held].reduce((n, k) => n + SIDE[k]!, 0);
        climb.step();
        climb.arrived();
        react();
        hudNow();
      }
    },
    () => {
      if (state !== 'pause') view.draw(ctx, climb, dpr);
    }
  );
  title();
  if (import.meta.env.DEV)
    Object.assign(window, { popcorn: { climb: () => climb } });

  return () => {
    stop();
    unfit();
    clearTimeout(timer);
    audio.play(null);
    document.removeEventListener('keydown', keydown);
    document.removeEventListener('keyup', keyup);
    document.removeEventListener('visibilitychange', hidden);
    removeEventListener('blur', hidden);
  };
}

const popcorn: Game = {
  id: 'popcorn',
  order: 30,
  title: 'Popcorn',
  about:
    'Hüpf aus dem Topf bis zum Mond. Der richtige Teller schießt dich nach oben.',
  cover(c, w, h) {
    const task = { a: 7, b: 8, result: 56, key: '7x8' };
    let n = 0;
    const climb = new Climb(
      { next: () => task, answer: () => true },
      11,
      () => (n = (n + 0.37) % 1)
    );
    climb.vy = 8;
    climb.x = 5;
    const view = new View();
    view.calm = true;
    view.scale = false;
    view.zoom = 1.5;
    view.size(w, h);
    view.jumpTo(climb, 1);
    climb.y += 4.3;
    view.draw(c, climb, c.getTransform().a);
  },
  mount
};
export default popcorn;
