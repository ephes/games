import type { App, Game } from '../../core/app.ts';
import type { Song } from '../../core/audio.ts';
import { missedList } from '../../core/parts.ts';
import type { Trainer } from '../../core/tasks.ts';
import { el, fit, loop, offer } from '../../core/ui.ts';
import { LEVELS, NEST, Raid } from './sim.ts';
import { View } from './view.ts';
import './style.css';

const SONG: Song = {
  bpm: 104,
  chords: [
    [2, 5, 9],
    [7, 11, 14],
    [0, 4, 7],
    [9, 12, 16],
    [2, 5, 9],
    [7, 11, 14],
    [0, 4, 7],
    [0, 4, 7]
  ],
  // prettier-ignore
  tune: [
    14, null, 14, 17, 21, null, 17, null,
    19, null, 19, 17, 14, null, 11, null,
    12, null, 16, 19, 24, null, 19, null,
    21, null, null, 16, 21, null, null, null,
    14, null, 14, 17, 21, null, 17, null,
    23, null, 21, 19, 17, null, 14, null,
    12, null, 16, 19, 16, null, 14, null,
    12, null, null, null, 12, null, null, null
  ],
  voice: 'triangle',
  beat: 'sneak'
};

interface Progress {
  /** Stars for each blanket, 0 while it was never finished. */
  stars: number[];
  /** All ants that ever moved in. */
  colony: number;
}
export const readProgress = (d: Record<string, unknown>): Progress => {
  const list: unknown[] = Array.isArray(d.stars) ? d.stars : [];
  return {
    stars: LEVELS.map((_, i) =>
      [1, 2, 3].includes(list[i] as number) ? (list[i] as number) : 0
    ),
    colony:
      typeof d.colony === 'number' && Number.isFinite(d.colony) && d.colony > 0
        ? Math.floor(d.colony)
        : 0
  };
};
const starline = (n: number): string => '★'.repeat(n) + '☆'.repeat(3 - n);

function mount(root: HTMLElement, app: App): () => void {
  const { audio, store } = app;
  let progress = store.game('kruemel', readProgress);
  const view = new View();
  let trainer: Trainer = app.trainer();
  const open = (): number => {
    const n = progress.stars.indexOf(0);
    return n < 0 ? LEVELS.length - 1 : n;
  };
  let level = open();
  let raid = new Raid(level, trainer);
  view.level(level);
  let state: 'title' | 'play' | 'pause' | 'end' = 'title';

  const canvas = el('canvas', { 'aria-hidden': 'true' });
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const question = el('div', { class: 'question', role: 'status' });
  const note = el('div', { class: 'note', role: 'status' });
  const loot = el('span', { class: 'count loot' });
  const team = el('span', { class: 'count' });
  const hud = el(
    'div',
    { class: 'hud', hidden: true },
    el(
      'div',
      { class: 'hudrow' },
      loot,
      el(
        'div',
        { class: 'hudright' },
        team,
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
  function say(text: string, ms = 1800, look = ''): void {
    note.textContent = text;
    note.className = `note show ${look}`;
    clearTimeout(timer);
    timer = window.setTimeout(() => note.classList.remove('show'), ms);
  }
  function ask(text: string, look = ''): void {
    question.textContent = text;
    question.className = `question ${text ? 'show' : ''} ${look}`;
  }
  const askNow = (): void => ask(`${raid.task.a} · ${raid.task.b}`);
  function hudNow(): void {
    loot.textContent = `${raid.brought} / ${raid.level.goal}`;
    team.textContent = `${raid.ants} ${raid.ants === 1 ? 'Ameise' : 'Ameisen'}`;
  }

  function title(): void {
    state = 'title';
    hud.hidden = true;
    audio.play(SONG);
    audio.hush(false);
    const last = open();
    level = Math.min(level, last);
    const picks = LEVELS.map((l, i) =>
      el(
        'button',
        {
          type: 'button',
          class: 'choice',
          disabled: i > last,
          'aria-pressed': String(i === level),
          onclick: () => {
            level = i;
            raid = new Raid(level, trainer);
            view.level(level);
            picks.forEach((b, k) =>
              b.setAttribute('aria-pressed', String(k === level))
            );
          }
        },
        el('b', {}, l.name),
        el(
          'small',
          {},
          i > last
            ? 'noch zu'
            : progress.stars[i]
              ? starline(progress.stars[i]!)
              : `${l.goal} Kekse`
        )
      )
    );
    const go = el(
      'button',
      { type: 'button', class: 'go', onclick: () => begin(level) },
      'Los geht’s'
    );
    panel.replaceChildren(
      el(
        'section',
        { class: 'panel' },
        el('h1', {}, 'Krümelklau'),
        el(
          'p',
          {},
          'Trag den Keks mit dem richtigen Ergebnis ins Nest. Wenn die Limo kippt, ab ins Nest oder unter einen Becher!'
        ),
        el('div', { class: 'choices places' }, ...picks),
        go,
        progress.colony
          ? el(
              'p',
              { class: 'help' },
              `In deinem Volk leben ${progress.colony} Ameisen.`
            )
          : null,
        el(
          'p',
          { class: 'help touchonly' },
          'Tippe, wohin die Ameise laufen soll, oder zieh sie mit dem Finger.'
        ),
        el(
          'p',
          { class: 'help keysonly' },
          'Laufe mit den Pfeiltasten oder klicke das Ziel an.'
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

  function begin(n: number): void {
    audio.unlock();
    level = n;
    trainer = app.trainer();
    raid = new Raid(level, trainer);
    raid.events = [];
    view.level(level);
    held.clear();
    state = 'play';
    panel.replaceChildren();
    hud.hidden = false;
    askNow();
    say('Hol den Keks mit dem richtigen Ergebnis!', 3500);
    hudNow();
    (document.activeElement as HTMLElement | null)?.blur();
  }

  function pause(): void {
    if (state !== 'play') return;
    state = 'pause';
    audio.hush(true);
    const on = el(
      'button',
      { type: 'button', class: 'go', onclick: () => resume() },
      'Weiterkrabbeln'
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

  function end(): void {
    state = 'end';
    const stars = raid.stars;
    progress = store.update('kruemel', readProgress, p => {
      p.stars[level] = Math.max(p.stars[level]!, stars);
      p.colony += raid.ants;
    });
    hud.hidden = true;
    audio.fanfare();
    const more = level < LEVELS.length - 1;
    const next = el(
      'button',
      {
        type: 'button',
        class: 'go',
        onclick: () => begin(more ? level + 1 : level)
      },
      more ? `Weiter: ${LEVELS[level + 1]!.name}` : 'Noch einmal'
    );
    panel.replaceChildren(
      el(
        'section',
        { class: 'panel' },
        el('h2', {}, 'Alle Kekse im Nest!'),
        el(
          'p',
          {
            class: 'stars',
            role: 'img',
            'aria-label': `${stars} von 3 Sternen`
          },
          starline(stars)
        ),
        el(
          'dl',
          { class: 'sums' },
          el(
            'div',
            {},
            el('dt', {}, 'Neu im Volk'),
            el('dd', {}, `${raid.ants} Ameisen`)
          ),
          el(
            'div',
            {},
            el('dt', {}, 'Volk'),
            el('dd', {}, `${progress.colony} Ameisen`)
          ),
          el(
            'div',
            {},
            el('dt', {}, 'Falsche Kekse'),
            el('dd', {}, String(raid.mistakes))
          ),
          el(
            'div',
            {},
            el('dt', {}, 'Vom Kater erwischt'),
            el('dd', {}, `${raid.caught} Mal`)
          ),
          el(
            'div',
            {},
            el('dt', {}, 'Nass geworden'),
            el('dd', {}, `${raid.washed} Mal`)
          )
        ),
        missedList(trainer),
        next,
        el(
          'button',
          { type: 'button', class: 'quiet', onclick: () => title() },
          'Andere Decke'
        )
      )
    );
    offer(next);
  }

  let streak = 0;
  function react(): void {
    for (const e of raid.events.splice(0)) {
      switch (e.is) {
        case 'task':
          askNow();
          break;
        case 'pick':
          audio.right(streak);
          ask(`${raid.task.a} · ${raid.task.b} = ${raid.task.result}`, 'good');
          if (!raid.caught)
            say('Richtig! Schnell ins Nest, der Kater wacht auf!', 2600);
          view.burst(raid, ['#f5c878', '#93c83e', '#fff8e4'], 14);
          break;
        case 'wrong':
          streak = 0;
          audio.wrong();
          ask(`${e.task.a} · ${e.task.b} = ${e.task.result}`, 'learn');
          say(`Zerbröselt! Such die ${e.task.result}.`, 2800);
          view.burst(e.at, ['#d9983f', '#f5c878'], 18);
          break;
        case 'home':
          streak = e.clean ? streak + 1 : 0;
          audio.fanfare();
          view.burst(NEST, ['#ffd36b', '#d8402f', '#93c83e', '#fff8e4'], 26);
          if (e.clean) say('Eine Ameise läuft jetzt mit!');
          break;
        case 'sugar':
          audio.coin(raid.sugar);
          break;
        case 'warn':
          audio.clink();
          say(
            'Die Limo kippt! Ab ins Nest oder unter einen Becher!',
            5600,
            'alarm'
          );
          break;
        case 'flood':
          audio.whoosh();
          break;
        case 'washed':
          audio.squash();
          say(
            raid.ants
              ? 'Platsch! Die Limo hat euch ins Nest gespült.'
              : 'Platsch! Zurück ins Nest gespült.',
            2600
          );
          ask(`${raid.task.a} · ${raid.task.b}`);
          break;
        case 'cat':
          audio.meow();
          break;
        case 'caught':
          audio.bump();
          audio.meow();
          ask(`${raid.task.a} · ${raid.task.b}`);
          view.burst(raid, ['#e8954a', '#fff0d6', '#f5c878'], 16);
          say('Erwischt! Der Keks liegt wieder an seinem Platz.', 2800);
          break;
        case 'bump':
          audio.bump();
          say('Autsch, ein Käfer!');
          break;
        case 'done':
          end();
      }
    }
  }

  // --- Steering -----------------------------------------------------------------

  const held = new Set<string>();
  const DIRS: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0],
    KeyA: [-1, 0],
    ArrowRight: [1, 0],
    KeyD: [1, 0],
    ArrowUp: [0, -1],
    KeyW: [0, -1],
    ArrowDown: [0, 1],
    KeyS: [0, 1]
  };
  const keydown = (e: KeyboardEvent): void => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (state === 'play') pause();
      else if (state === 'pause') resume();
      else if (e.code === 'Escape') app.exit();
      return;
    }
    if (state !== 'play' || !(e.code in DIRS)) return;
    e.preventDefault();
    held.add(e.code);
    raid.aim = null;
  };
  const keyup = (e: KeyboardEvent): void => void held.delete(e.code);
  let finger = -1;
  let spot = { x: 0, y: 0 };
  const point = (e: PointerEvent): void => {
    if (e.type === 'pointerdown') {
      if (state !== 'play') return;
      finger = e.pointerId;
      canvas.setPointerCapture(finger);
    }
    if (e.pointerId !== finger) return;
    const b = root.getBoundingClientRect();
    spot = { x: e.clientX - b.left, y: e.clientY - b.top };
    raid.aim = view.at(spot.x, spot.y);
  };
  // The ant still walks to where the finger was last.
  const lift = (e: PointerEvent): void => {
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
    view.size(w, h, h < 520 ? 84 : 128);
    view.draw(ctx, raid, dpr);
  });
  const stop = loop(
    () => {
      if (state !== 'play') return;
      raid.dx = raid.dy = 0;
      for (const k of held) {
        raid.dx += DIRS[k]![0];
        raid.dy += DIRS[k]![1];
      }
      // The blanket may move under a resting finger.
      if (finger >= 0) raid.aim = view.at(spot.x, spot.y);
      raid.step();
      react();
      hudNow();
    },
    () => {
      if (state !== 'pause') view.draw(ctx, raid, dpr);
    }
  );
  title();
  if (import.meta.env.DEV)
    Object.assign(window, { kruemel: { raid: () => raid, view } });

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

const kruemel: Game = {
  id: 'kruemel',
  order: 40,
  title: 'Krümelklau',
  about:
    'Ameisen plündern ein Picknick. Hol den richtigen Keks, bevor der Kater aufwacht und die Limo kommt.',
  cover(c, w, h) {
    let n = 0.3;
    const raid = new Raid(
      1,
      {
        next: () => ({ a: 4, b: 9, result: 36, key: '4x9' }),
        answer: () => true
      },
      () => (n = (n * 7.13 + 0.37) % 1)
    );
    // A small scene in the middle of the blanket.
    raid.things = [{ x: 3.6, y: 9.5, r: 1.5, look: 3 }];
    raid.cups = [{ x: 16, y: 13.4 }];
    raid.grains = [
      { x: 7, y: 8.4 },
      { x: 13.4, y: 8 }
    ];
    raid.biscuits = [];
    raid.ants = 5;
    raid.x = 11.4;
    raid.y = 10.6;
    raid.turn = -0.25;
    raid.carrying = { x: 0, y: 0, value: 36, gone: true, stale: false };
    raid.trail = Array.from({ length: 60 }, (_, i) => ({
      x: 11.4 - i * 0.13,
      y: 10.6 + i * 0.035 + Math.sin(i / 9) * 0.5
    }));
    const view = new View();
    view.level(1);
    view.size(w, h, 0);
    view.draw(c, raid, c.getTransform().a);
  },
  mount
};
export default kruemel;
