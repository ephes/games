import type { App, Game } from '../../core/app.ts';
import { missedList } from '../../core/parts.ts';
import type { Trainer } from '../../core/tasks.ts';
import { away, el, fit, loop, offer, moveOf, swipes } from '../../core/ui.ts';
import type { Song } from '../../core/audio.ts';
import { buy, type Progress, readProgress } from './progress.ts';
import {
  GROW,
  hurts,
  type Item,
  type Lane,
  type Mode,
  Run,
  type Table,
  type Teacher,
  type Twist
} from './sim.ts';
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
/** The same tune in a hurry, for the giant. */
const GIANT: Song = { ...SONG, bpm: 156, beat: 'clock' };

/** What is new on a table, said when it begins. */
const TWISTS: Record<Twist, string> = {
  apples: 'Weich den Äpfeln aus!',
  lake: 'Bleib auf den Keksen!',
  moon: 'Federleicht: Spring über alles!'
};
/** What needs no more words after that. */
const TOLD = { apples: 'apple', lake: 'lake', moon: 'block' } as const;
const welcome = (t: Table): string =>
  [`${THEMES[t.look]!.name}!`, ...t.twists.map(w => TWISTS[w])].join(' ');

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

  const touch = matchMedia('(pointer: coarse)').matches;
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
  /** Three dumplings, one larger than the other: what is left to grow. */
  const grown = el('div', { class: 'grown', role: 'img' });
  /** The golden pots of a giant, where the task was. */
  const goal = el('div', { class: 'goal', role: 'img' });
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
    grown,
    goal,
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
    const free = run.giant && !question.classList.contains('show');
    const key = `${run.hearts} ${run.peas} ${run.size} ${Math.floor(run.dist)} ${run.pots} ${free}`;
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
    grown.setAttribute('aria-label', `${run.size} von ${GROW} gewachsen`);
    grown.replaceChildren(
      ...Array.from({ length: GROW }, (_, i) =>
        el('i', { class: i < run.size ? 'full' : '' })
      )
    );
    grown.classList.toggle('giant', run.giant);
    goal.classList.toggle('show', free);
    if (run.giant) {
      goal.setAttribute('aria-label', `${run.pots} von ${run.potsOf} Kannen`);
      goal.replaceChildren(
        ...Array.from({ length: run.potsOf }, (_, i) =>
          el('i', { class: i < run.pots ? 'full' : '' })
        )
      );
    }
    peas.textContent = String(run.peas);
    metres.textContent = `${Math.floor(run.dist)} m`;
  }

  let noteTimer = 0;
  /** Said when its game time has come. */
  let later: { at: number; text: string } | null = null;
  /** No hints before this time, so that the last words can be read. */
  let quiet = 0;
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
    // As long as "10 · 5 = 50" it would touch the dumplings at the side.
    const long = text.length > 10 ? 'long' : '';
    question.className = `question ${text ? 'show' : ''} ${look} ${long}`;
  }

  // --- Screens ---------------------------------------------------------------

  function title(): void {
    state = 'title';
    run = dream();
    view.reset(run);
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
      save(p => buy(p, s));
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
          'Wische zur Seite, hoch und runter. Vollgas: Tipp auf den Teller!'
        ),
        el(
          'p',
          { class: 'help keysonly' },
          'Pfeiltasten: zur Seite, springen, platt machen. Vollgas zum Teller: 1, 2 oder 3.'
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

  /** `size` is how far it had grown in the run before. */
  function begin(size = 0): void {
    audio.unlock();
    audio.play(SONG);
    audio.hush(false);
    trainer = app.trainer();
    mode = progress.mode;
    run = new Run(mode, trainer);
    run.size = size;
    look = run.table.look;
    banked = 0;
    bestBefore = progress.best[mode];
    state = 'play';
    leaving = 0;
    later = null;
    quiet = 0;
    shown = '';
    view.reset(run);
    panel.replaceChildren();
    root.classList.remove('titled');
    hud.hidden = false;
    ask('');
    measure();
    // First of all how to steer, before anything stands in the way.
    if (known.size) say(welcome(run.table));
    else say(touch ? '← → Wische zur Seite!' : '← → Roll zur Seite!', 2100);
    known.add('steer');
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
    const { size } = run;
    const again = el(
      'button',
      { type: 'button', class: 'go', onclick: () => begin(size) },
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
          run.toppled
            ? el(
                'div',
                {},
                el('dt', {}, 'Umgerollt'),
                el('dd', {}, String(run.toppled))
              )
            : null,
          el('div', {}, el('dt', {}, 'Erbsen'), el('dd', {}, `+${got}`))
        ),
        size
          ? el(
              'p',
              { class: 'help' },
              `Du bist schon gewachsen und bleibst so groß. Noch ${size === GROW - 1 ? 'eine richtige' : 'zwei richtige'} bis zum Riesenkloß!`
            )
          : null,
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
  /** Look of the table it is on. */
  let look = 0;
  /** Game time of the last clatter; dozens of dishes fall at once. */
  let clatter = 0;
  /** Obstacles already explained. */
  const known = new Set<string>();
  function hint(i: Item): string {
    if (i.kind === 'lake') return 'Kakao! Bleib auf den Keksen.';
    if (!hurts(i) || i.lane !== run.lane) return '';
    switch (i.kind) {
      case 'low':
        return '↑ Spring drüber!';
      case 'high':
        return '↓ Mach dich platt!';
      case 'apple':
        return '← → Weich dem Apfel aus!';
      case 'cake':
        return i.ramp ? 'Über das Brett geht es auf den Kuchen!' : '';
      case 'block':
        return '← → Weich aus!';
      default:
        return '';
    }
  }
  function explain(): void {
    // What stands behind the plates may be for a giant.
    if (run.giant || run.gate || later || run.time < quiet) return;
    for (const i of run.items) {
      if (i.gone || known.has(i.kind)) continue;
      if (i.z <= run.dist || i.z > run.dist + run.pace * 1.6) continue;
      const text = hint(i);
      if (!text) continue;
      known.add(i.kind);
      say(text);
      return;
    }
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
            say(
              touch
                ? 'Tippe auf den richtigen Teller oder roll hin!'
                : 'Roll zum Teller mit dem richtigen Ergebnis!',
              3500
            );
          else if (run.size === GROW - 1) say('Nur noch eine richtige!', 2500);
          else if (run.solved === 1)
            say(
              touch
                ? 'Weißt du es schon? Tipp auf den Teller!'
                : 'Weißt du es schon? 1, 2 oder 3 heißt Vollgas!',
              3000
            );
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
          if (run.size === 1 && run.solved === 1)
            say('Du wächst! Nach drei richtigen bist du riesig.', 2600);
          else if (e.streak >= 3) say(`${e.streak} in Folge!`);
          break;
        case 'giant':
          say('Riesenkloß! Roll die goldenen Kannen um!', 2600);
          audio.play(GIANT);
          audio.fanfare();
          clatter = 0;
          break;
        case 'smash':
          view.smash(run, e.item);
          if (run.time - clatter < 0.12) break;
          clatter = run.time;
          audio.bump();
          audio.clink();
          audio.coin(coins++);
          break;
        case 'pot':
          view.pot(run, e.item);
          audio.bump();
          audio.right(e.got - 1);
          break;
        case 'stomp':
          view.stomp();
          audio.bump();
          break;
        case 'bar':
          audio.coin(e.note);
          break;
        case 'puff':
          view.crumbs(run);
          audio.pop();
          break;
        case 'hop':
          view.bounce();
          audio.pop();
          break;
        case 'splash':
          view.splash(run);
          audio.squash();
          audio.whoosh();
          say('Platsch! Ein Schokokloß!');
          break;
        case 'dry':
          audio.clink();
          say('Trocken drüber! 8 Erbsen extra.');
          break;
        case 'bounce':
          view.bounce();
          audio.jump();
          audio.pop();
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
          audio.clink();
          say('Ein Herz zurück!');
          break;
        case 'stage':
          view.stage(look);
          look = e.table.look;
          audio.play(SONG);
          audio.squash();
          audio.fanfare();
          say(
            e.got === e.of
              ? `Alle ${e.of} Kannen! Dafür gibt es einen Topfdeckel.`
              : `${e.got} von ${e.of} Kannen, ${e.smashed} Teile umgerollt!`,
            2200
          );
          later = { at: run.time + 1.8, text: welcome(e.table) };
          quiet = later.at + 1.2;
          for (const w of e.table.twists) known.add(TOLD[w]);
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
    if (later && run.time >= later.at) {
      say(later.text, 2600);
      later = null;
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
      else if (e.code === 'Escape' && !e.repeat) {
        if (state === 'end') title();
        else if (state === 'title') app.exit();
      }
      return;
    }
    if (state !== 'play') return;
    const n = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
    if (n >= 0) run.take((n - 1) as Lane);
    const m = moveOf(e);
    if (!m) return;
    e.preventDefault();
    if (!e.repeat) move(m);
  };
  document.addEventListener('keydown', keys);
  const unaway = away(() => {
    pause();
    // The system may close a hidden page without a word.
    if (document.hidden && (state === 'play' || state === 'pause')) bank();
  });
  const unswipe = swipes(root, move, (x, y) => {
    const [px, py] = [x * size[0], y * size[1]];
    if (view.touched(px, py)) return move('up');
    const n = view.plateAt(px, py);
    if (state === 'play' && n >= 0 && run.take((n - 1) as Lane)) return;
    move(x < 0.36 ? 'left' : x > 0.64 ? 'right' : 'up');
  });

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
      if (state !== 'pause') view.step(run);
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
    unaway();
    clearTimeout(noteTimer);
    audio.play(null);
    document.removeEventListener('keydown', keys);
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
    view.step(run);
    view.draw(ctx, run, ctx.getTransform().a);
  },
  mount
};
export default kloss;
