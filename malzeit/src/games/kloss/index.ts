import type { App, Game } from '../../core/app.ts';
import { missedList } from '../../core/parts.ts';
import type { Trainer } from '../../core/tasks.ts';
import { el, fit, loop, offer, moveOf, swipes } from '../../core/ui.ts';
import type { Song } from '../../core/audio.ts';
import { type Mode, Run, type Teacher } from './sim.ts';
import { SKINS, skinOf } from './skins.ts';
import { dumpling } from './things.ts';
import { THEMES, View } from './view.ts';
import './style.css';

const SONG: Song = {
  bpm: 118,
  chords: [
    [3, 7, 10],
    [3, 7, 10],
    [8, 12, 15],
    [3, 7, 10],
    [0, 3, 7],
    [5, 8, 12],
    [10, 14, 17],
    [3, 7, 10]
  ],
  // prettier-ignore
  tune: [
    15,
    null,
    19,
    15,
    22,
    null,
    19,
    null,
    15,
    17,
    19,
    null,
    22,
    null,
    null,
    null,
    24,
    null,
    20,
    null,
    24,
    27,
    24,
    null,
    22,
    null,
    19,
    null,
    15,
    null,
    null,
    null,
    19,
    null,
    15,
    19,
    24,
    null,
    19,
    null,
    20,
    19,
    17,
    null,
    20,
    null,
    null,
    null,
    22,
    null,
    26,
    22,
    29,
    null,
    26,
    null,
    27,
    null,
    null,
    22,
    27,
    null,
    null,
    null
  ],
  voice: 'triangle',
  beat: 'groove'
};

interface Progress {
  peas: number;
  owned: string[];
  skin: string;
  best: Record<Mode, number>;
  mode: Mode;
}
const num = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;

export function readProgress(d: Record<string, unknown>): Progress {
  const best = (d.best ?? {}) as Record<string, unknown>;
  const owned = Array.isArray(d.owned)
    ? SKINS.map(s => s.id).filter(id => (d.owned as unknown[]).includes(id))
    : [];
  if (!owned.includes(SKINS[0]!.id)) owned.unshift(SKINS[0]!.id);
  return {
    peas: num(d.peas),
    owned,
    skin: owned.includes(d.skin as string) ? (d.skin as string) : owned[0]!,
    best: { gemuetlich: num(best.gemuetlich), flott: num(best.flott) },
    mode: d.mode === 'flott' ? 'flott' : 'gemuetlich'
  };
}

/** Rolls along under the title, without tasks. */
const dreamer: Teacher = {
  next: () => ({ a: 1, b: 1, result: 1, key: '1x1' }),
  answer: () => true,
  thinkTime: () => 1e6
};
function dream(): Run {
  const run = new Run('gemuetlich', dreamer, () => 0.42);
  run.items = [];
  return run;
}

function mount(root: HTMLElement, app: App): () => void {
  const { audio, store } = app;
  let progress = store.game('kloss', readProgress);
  const save = (edit: (p: Progress) => void): void => {
    progress = store.update('kloss', readProgress, edit);
  };

  const view = new View(skinOf(progress.skin));
  view.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let run = dream();
  let trainer: Trainer = app.trainer();
  let state: 'title' | 'play' | 'pause' | 'end' = 'title';
  let leaving = 0;
  /** Peas of this run that are in the purse already. */
  let banked = 0;
  let bestBefore = 0;
  /** Mode of this run; another tab may choose a different one meanwhile. */
  let mode: Mode = progress.mode;
  let answers: number[] = [];

  const canvas = el('canvas', { 'aria-hidden': 'true' });
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const hearts = el('div', { class: 'hearts' });
  const peas = el('div', { class: 'count peas' });
  const metres = el('div', { class: 'count' });
  const question = el('div', { class: 'question', role: 'status' });
  const note = el('div', { class: 'note', role: 'status' });
  const hud = el(
    'div',
    { class: 'hud', hidden: true },
    el(
      'div',
      { class: 'hudrow' },
      hearts,
      el('div', { class: 'hudright' }, peas, metres, pauseButton())
    ),
    question,
    note
  );
  const panel = el('div', { class: 'panelwrap' });
  root.append(canvas, hud, panel);

  function pauseButton(): HTMLButtonElement {
    return el(
      'button',
      {
        class: 'round',
        type: 'button',
        'aria-label': 'Pause',
        onclick: () => pause()
      },
      el('i', { class: 'pauseicon' })
    );
  }

  let shown = '';
  function hudNow(): void {
    const key = `${run.hearts} ${run.peas} ${Math.floor(run.dist)}`;
    if (key === shown) return;
    shown = key;
    hearts.setAttribute(
      'aria-label',
      `${run.hearts} von ${run.rules.hearts} Herzen`
    );
    hearts.replaceChildren(
      ...Array.from({ length: run.rules.hearts }, (_, i) =>
        el('i', { class: i < run.hearts ? 'heart' : 'heart lost' })
      )
    );
    peas.textContent = String(run.peas);
    metres.textContent = `${Math.floor(run.dist)} m`;
  }

  let noteTimer = 0;
  function say(text: string, ms = 1500): void {
    note.textContent = text;
    note.classList.remove('show');
    void note.offsetWidth;
    note.classList.add('show');
    clearTimeout(noteTimer);
    noteTimer = window.setTimeout(() => note.classList.remove('show'), ms);
  }

  function ask(text: string, look = ''): void {
    question.textContent = text;
    question.className = `question ${text ? 'show' : ''} ${look}`;
  }

  // --- Screens ---------------------------------------------------------------

  function title(): void {
    state = 'title';
    run = dream();
    audio.play(SONG);
    audio.hush(false);
    hud.hidden = true;
    ask('');
    root.classList.add('titled');
    let at = SKINS.findIndex(s => s.id === progress.skin);
    const stage = el('canvas', { class: 'skin', width: 320, height: 300 });
    const name = el('strong');
    const action = el('button', { type: 'button', class: 'quiet' });
    const pose = (): void => {
      const s = SKINS[at]!;
      const c = stage.getContext('2d')!;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, 320, 300);
      const owned = progress.owned.includes(s.id);
      c.translate(160, 276);
      c.fillStyle = 'rgba(58, 31, 61, .2)';
      c.beginPath();
      c.ellipse(0, 0, 90, 16, 0, 0, 7);
      c.fill();
      c.globalAlpha = owned ? 1 : 0.55;
      dumpling(c, 96, { skin: s, roll: 0.6, face: 'froh', time: 1 });
      name.textContent = s.name;
      const enough = progress.peas >= s.price;
      action.hidden = owned;
      action.disabled = !enough;
      action.textContent = enough
        ? `Für ${s.price} Erbsen holen`
        : `${s.price} Erbsen, dir fehlen ${s.price - progress.peas}`;
      if (owned) view.skin = s;
    };
    const turn = (by: number): void => {
      at = (at + by + SKINS.length) % SKINS.length;
      audio.pop();
      const s = SKINS[at]!;
      if (progress.owned.includes(s.id)) save(p => (p.skin = s.id));
      pose();
    };
    action.addEventListener('click', () => {
      const s = SKINS[at]!;
      save(p => {
        if (p.peas < s.price || p.owned.includes(s.id)) return;
        p.peas -= s.price;
        p.owned.push(s.id);
        p.skin = s.id;
      });
      audio.fanfare();
      purse.textContent = String(progress.peas);
      pose();
    });
    const purse = el('span', { class: 'count peas' }, String(progress.peas));
    const mode = (m: Mode, label: string, text: string): HTMLButtonElement =>
      el(
        'button',
        {
          type: 'button',
          class: 'choice',
          'data-mode': m,
          'aria-pressed': String(progress.mode === m),
          onclick: () => {
            save(p => (p.mode = m));
            audio.pop();
            for (const b of modes.children)
              b.setAttribute(
                'aria-pressed',
                String((b as HTMLElement).dataset.mode === m)
              );
          }
        },
        el('b', {}, label),
        el('span', {}, text),
        el(
          'small',
          {},
          progress.best[m] ? `Rekord ${progress.best[m]} m` : 'Noch kein Rekord'
        )
      );
    const modes = el(
      'div',
      { class: 'choices' },
      mode('gemuetlich', 'Gemütlich', 'Viel Zeit, fünf Herzen'),
      mode('flott', 'Flott', 'Schnell, drei Herzen')
    );
    const go = el(
      'button',
      { type: 'button', class: 'go', onclick: () => begin() },
      'Losrollen'
    );
    panel.replaceChildren(
      el(
        'section',
        { class: 'panel titlepanel' },
        el('h1', {}, 'Rolle, Kloß!'),
        el(
          'div',
          { class: 'skins' },
          el(
            'button',
            {
              type: 'button',
              class: 'round',
              'aria-label': 'Voriger Kloß',
              onclick: () => turn(-1)
            },
            '‹'
          ),
          el('div', { class: 'skinbox' }, stage, name, action),
          el(
            'button',
            {
              type: 'button',
              class: 'round',
              'aria-label': 'Nächster Kloß',
              onclick: () => turn(1)
            },
            '›'
          )
        ),
        el('p', { class: 'purse' }, 'Deine Erbsen ', purse),
        modes,
        go,
        el(
          'p',
          { class: 'help touchonly' },
          'Wische nach links und rechts. Hoch zum Springen, runter zum Plattmachen.'
        ),
        el(
          'p',
          { class: 'help keysonly' },
          'Pfeiltasten: links, rechts, hoch zum Springen, runter zum Plattmachen.'
        ),
        el(
          'button',
          { type: 'button', class: 'quiet', onclick: () => app.exit() },
          'Zurück zur Übersicht'
        )
      )
    );
    pose();
    go.focus({ preventScroll: true });
  }

  function begin(): void {
    audio.unlock();
    audio.play(SONG);
    audio.hush(false);
    trainer = app.trainer();
    mode = progress.mode;
    run = new Run(mode, trainer);
    banked = 0;
    bestBefore = progress.best[mode];
    state = 'play';
    leaving = 0;
    shown = '';
    panel.replaceChildren();
    root.classList.remove('titled');
    hud.hidden = false;
    ask('');
    measure();
    say(THEMES[0]!.name);
    hudNow();
    (document.activeElement as HTMLElement | null)?.blur();
  }

  function pause(): void {
    if (state !== 'play' || run.over) return;
    state = 'pause';
    audio.hush(true);
    const on = el(
      'button',
      { type: 'button', class: 'go', onclick: () => resume() },
      'Weiterrollen'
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
            onclick: () => {
              bank();
              title();
            }
          },
          'Lauf beenden'
        )
      )
    );
    on.focus();
  }
  function resume(): void {
    state = 'play';
    audio.hush(false);
    panel.replaceChildren();
  }

  /** Puts what was collected since the last time into the purse. */
  function bank(): void {
    const m = Math.floor(run.dist);
    const got = run.peas - banked;
    banked = run.peas;
    save(p => {
      p.peas += got;
      p.best[mode] = Math.max(p.best[mode], m);
    });
  }

  function end(): void {
    state = 'end';
    const got = run.peas;
    const metres = Math.floor(run.dist);
    const first = bestBefore === 0;
    const record = metres > bestBefore;
    bank();
    if (record && !first) audio.fanfare();
    ask('');
    const next = SKINS.find(s => !progress.owned.includes(s.id));
    const again = el(
      'button',
      { type: 'button', class: 'go', onclick: () => begin() },
      'Noch mal'
    );
    panel.replaceChildren(
      el(
        'section',
        { class: 'panel' },
        el('h2', {}, record && !first ? 'Neuer Rekord!' : 'Ausgerollt!'),
        el(
          'dl',
          { class: 'sums' },
          el('div', {}, el('dt', {}, 'Strecke'), el('dd', {}, `${metres} m`)),
          el(
            'div',
            {},
            el('dt', {}, 'Richtig gerechnet'),
            el('dd', {}, String(trainer.right))
          ),
          el('div', {}, el('dt', {}, 'Erbsen'), el('dd', {}, `+${got}`))
        ),
        missedList(trainer),
        next
          ? el(
              'p',
              { class: 'help' },
              progress.peas >= next.price
                ? `Du kannst dir den ${next.name} holen!`
                : `Noch ${next.price - progress.peas} Erbsen bis zum ${next.name}.`
            )
          : null,
        again,
        el(
          'button',
          { type: 'button', class: 'quiet', onclick: () => title() },
          'Kloß aussuchen'
        )
      )
    );
    offer(again);
  }

  // --- Playing -----------------------------------------------------------------

  let coins = 0;
  /** Obstacles already explained. */
  const known = new Set<string>();
  function explain(): void {
    const next = run.items.find(
      i =>
        !i.gone &&
        !known.has(i.kind) &&
        i.lane === run.lane &&
        (i.kind === 'low' ||
          i.kind === 'high' ||
          (i.kind === 'cake' && i.ramp)) &&
        i.z > run.dist &&
        i.z < run.dist + run.speed * 1.6
    );
    if (!next) return;
    known.add(next.kind);
    say(
      next.kind === 'low'
        ? '↑ Spring drüber!'
        : next.kind === 'high'
          ? '↓ Mach dich platt!'
          : 'Über das Brett geht es auf den Kuchen!'
    );
  }
  function react(): void {
    for (const e of run.events.splice(0)) {
      switch (e.is) {
        case 'task': {
          const { a, b } = e.gate.task;
          answers = [...e.gate.answers];
          ask(`${a} · ${b}`);
          audio.pop();
          if (run.solved === 0 && trainer.wrong === 0)
            say('Roll zum Teller mit dem richtigen Ergebnis!', 3500);
          else if (run.solved === 2)
            say('Weißt du es schon? Hoch heißt Vollgas!', 3000);
          break;
        }
        case 'right':
          ask(question.textContent + ` = ${answers[e.lane + 1]}`, 'good');
          setTimeout(() => {
            if (!run.gate && run.lesson <= 0) ask('');
          }, 900);
          view.right(run, e.streak, answers, e.lane + 1);
          audio.right(e.streak - 1);
          audio.clink();
          if (e.streak >= 3) say(`${e.streak} in Folge!`);
          break;
        case 'wrong':
          ask(`${e.task.a} · ${e.task.b} = ${e.task.result}`, 'learn');
          view.wrong(run, answers, e.rightLane + 1);
          audio.wrong();
          if (!run.over) say('Merk es dir, die Aufgabe kommt wieder.', 3000);
          break;
        case 'pea':
          audio.coin(coins++);
          break;
        case 'hit':
          audio.bump();
          view.hit(run, e.item);
          if (e.shield) say('Der Deckel hat dich beschützt!');
          break;
        case 'heart':
          say('Ein Herz zurück!');
          break;
        case 'stage':
          view.stage();
          audio.fanfare();
          say(THEMES[e.stage % THEMES.length]!.name, 2200);
          break;
        case 'lid':
          say('Topfdeckel! Der hält einen Stoß ab.');
          audio.clink();
          break;
        case 'magnet':
          say('Erbsenmagnet!');
          audio.clink();
          break;
        case 'land':
          view.land();
          break;
        case 'climb':
          audio.whoosh();
          break;
        case 'bonk':
          audio.squash();
          break;
        case 'jump':
          audio.jump();
          break;
        case 'squash':
          audio.squash();
          break;
        case 'boost':
          audio.whoosh();
          break;
        case 'over':
          leaving = 150;
          audio.play(null);
      }
    }
    if (question.classList.contains('learn') && run.lesson <= 0 && !run.over)
      ask('');
  }

  function move(m: 'left' | 'right' | 'up' | 'down'): void {
    if (state !== 'play') return;
    if (run.lesson > 0 && run.lesson < 2.4) run.skipLesson();
    else if (m === 'left') run.steer(-1);
    else if (m === 'right') run.steer(1);
    else if (m === 'up') run.up();
    else run.down();
  }

  const keys = (e: KeyboardEvent): void => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (state === 'play') pause();
      else if (state === 'pause') resume();
      else if (state === 'title' && e.code === 'Escape') app.exit();
      return;
    }
    const m = moveOf(e);
    if (state !== 'play' || !m) return;
    e.preventDefault();
    if (!e.repeat) move(m);
  };
  const hidden = (): void => {
    if (!document.hidden) return;
    pause();
    // The system may close the page in the background without a word.
    if (state === 'play' || state === 'pause') bank();
  };
  document.addEventListener('keydown', keys);
  document.addEventListener('visibilitychange', hidden);
  const unswipe = swipes(root, move, x =>
    move(x < 0.36 ? 'left' : x > 0.64 ? 'right' : 'up')
  );

  let dpr = 1;
  let size: [number, number] = [1, 1];
  function measure(): void {
    const text = question.textContent;
    question.textContent = '0';
    view.size(...size, question.offsetTop + question.offsetHeight);
    question.textContent = text;
  }
  const unfit = fit(canvas, (w, h, d) => {
    dpr = d;
    size = [w, h];
    measure();
    view.draw(ctx, run, dpr);
  });
  const stop = loop(
    () => {
      if (state === 'title') {
        run.dist += 5 / 60;
        run.time += 1 / 60;
      } else if (state === 'play') {
        run.step();
        react();
        explain();
        hudNow();
        if (leaving > 0 && --leaving === 0) end();
      }
    },
    () => {
      if (state !== 'pause') view.draw(ctx, run, dpr);
    }
  );
  title();
  if (import.meta.env.DEV)
    Object.assign(window, { kloss: { run: () => run, view, begin } });

  return () => {
    if (state === 'play' || state === 'pause') bank();
    stop();
    unfit();
    unswipe();
    clearTimeout(noteTimer);
    audio.play(null);
    document.removeEventListener('keydown', keys);
    document.removeEventListener('visibilitychange', hidden);
  };
}

const kloss: Game = {
  id: 'kloss',
  order: 10,
  title: 'Rolle, Kloß!',
  about:
    'Ein Knödel rollt über den gedeckten Tisch. Nimm den Teller mit dem richtigen Ergebnis.',
  cover(ctx, w, h) {
    const view = new View(SKINS[0]!);
    const run = dream();
    view.calm = true;
    view.size(w, h, 0);
    run.dist = 64;
    run.gate = {
      z: 78,
      task: { a: 6, b: 7, result: 42, key: '6x7' },
      answers: [36, 42, 48],
      since: 0,
      decided: 0,
      boost: false
    };
    view.draw(ctx, run, ctx.getTransform().a);
  },
  mount
};
export default kloss;
