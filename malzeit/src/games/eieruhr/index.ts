import type { App, Game } from '../../core/app.ts';
import type { Song } from '../../core/audio.ts';
import { numpad } from '../../core/numpad.ts';
import { missedList } from '../../core/parts.ts';
import type { Trainer } from '../../core/tasks.ts';
import { el, fit, loop, offer } from '../../core/ui.ts';
import { animal, bigEgg } from './animals.ts';
import {
  cracksOf,
  dozens,
  friendsOf,
  KINDS,
  missing,
  nameOf,
  PAINTS,
  sizeOf
} from './brood.ts';
import { Exam, SECONDS, Sprint } from './quiz.ts';
import { type Look, seal, View } from './view.ts';
import './style.css';

const SONG: Song = {
  bpm: 126,
  chords: [
    [0, 4, 7],
    [0, 4, 7],
    [5, 9, 12],
    [7, 11, 14]
  ],
  // prettier-ignore
  tune: [
    12, null, null, null, 7, null, null, null,
    12, null, 16, null, 7, null, null, null,
    17, null, null, null, 9, null, null, null,
    14, null, 11, null, 7, null, null, null
  ],
  voice: 'triangle',
  beat: 'clock'
};
/** For the last stretch: the same tune, quicker and a tone higher. */
const FAST: Song = {
  ...SONG,
  bpm: 152,
  chords: SONG.chords.map(c => c.map(n => n + 2)),
  tune: SONG.tune.map(n => (n === null ? null : n + 2))
};
const STRETCH = 20;
/** Seconds everybody dances before the result is shown. */
const PARTY = 3.6;
/** Seconds the clock stands when somebody hatches. */
const GREET = 1.5;

interface Progress {
  best: number;
  /** Best seal for each table, 1 to 3. */
  seals: Record<string, number>;
  /** All chicks so far; `brood.ts` says who hatched with them. */
  chicks: number;
}
const count = (v: unknown, most: number): number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0
    ? Math.min(most, Math.floor(v))
    : 0;
export const readProgress = (d: Record<string, unknown>): Progress => {
  const seals: Record<string, number> = {};
  const from =
    typeof d.seals === 'object' && d.seals !== null
      ? (d.seals as Record<string, unknown>)
      : {};
  for (let r = 1; r <= 12; r++) {
    const s = from[r];
    if (s === 1 || s === 2 || s === 3) seals[r] = s;
  }
  return {
    best: count(d.best, 999),
    seals,
    chicks: count(d.chicks, 999999)
  };
};
const RANK = ['', 'Bronze', 'Silber', 'Gold'];

/** A small picture between HTML; `draw` gets 0, 0 in the middle of its foot. */
function picture(
  w: number,
  h: number,
  name: string,
  cls: string,
  draw: (c: CanvasRenderingContext2D) => void
): HTMLCanvasElement {
  const dpr = Math.min(2, devicePixelRatio || 1);
  const c = el('canvas', {
    class: cls,
    role: 'img',
    'aria-label': name,
    width: Math.round(w * dpr),
    height: Math.round(h * dpr),
    style: `width:${w}px;height:${h}px`
  });
  const x = c.getContext('2d')!;
  x.scale(dpr, dpr);
  x.translate(w / 2, h);
  draw(x);
  return c;
}
const badge = (rank: number, text: string, size: number): HTMLCanvasElement =>
  picture(size, size * 1.35, `Siegel in ${RANK[rank]}`, 'seal', x => {
    x.translate(0, -size * 0.85);
    seal(x, size / 2, rank, text);
  });
/** Friend number `n`, or its egg while nobody knows who is inside. */
const portrait = (n: number, size: number, cracks = -1): HTMLCanvasElement =>
  picture(
    size,
    size * 1.05,
    cracks < 0 ? nameOf(n) : 'Ein geheimnisvolles Ei',
    'portrait',
    x => {
      x.translate(0, -size * 0.04);
      if (cracks < 0) animal(x, size * 0.36, n, 'froh', 1);
      else {
        x.translate(0, -size * 0.38);
        bigEgg(x, size * 0.38, n, cracks);
      }
    }
  );

function mount(root: HTMLElement, app: App): () => void {
  const { audio, store } = app;
  let progress = store.game('eieruhr', readProgress);
  const save = (edit: (p: Progress) => void): void => {
    progress = store.update('eieruhr', readProgress, edit);
  };

  const view = new View();
  let trainer: Trainer = app.trainer();
  let quiz: Sprint | Exam | null = null;
  let state: 'title' | 'ready' | 'play' | 'pause' | 'party' | 'end' = 'title';
  /** Seconds before the clock starts. */
  let ready = 0;
  /** Seconds the party goes on. */
  let party = 0;
  /** The record and the chicks before this round. */
  let old = 0;
  let before = 0;

  const canvas = el('canvas', { 'aria-hidden': 'true' });
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const pad = numpad(
    () => (state === 'play' && quiz && !quiz.look ? quiz.task.result : -1),
    v => typed(v),
    () => audio.tick()
  );
  const text = el('span', {});
  /** The own answer beside the solution, crossed out. */
  const slip = el('s', { hidden: true });
  const ask = el(
    'div',
    { class: 'ask', role: 'status' },
    text,
    slip,
    pad.display
  );
  const card = el('div', { class: 'quizcard', hidden: true }, ask, pad.root);
  const clock = el('span', { class: 'count' });
  const hud = el(
    'div',
    { class: 'hud', hidden: true },
    el(
      'div',
      { class: 'hudrow' },
      clock,
      el(
        'div',
        { class: 'hudright' },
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
    )
  );
  const panel = el('div', { class: 'panelwrap' });
  root.append(canvas, card, hud, panel);

  view.heard = who => {
    if (who === 'chick') audio.pop();
    else {
      audio.whoosh();
      audio.fanfare();
      if (quiz instanceof Sprint) quiz.hold(GREET);
    }
  };

  function look(): Look {
    if (quiz instanceof Exam)
      return {
        left: null,
        sign: `${quiz.row}er-Reihe`,
        count: quiz.solved,
        below: `von ${quiz.total}`,
        record: false
      };
    const right = quiz?.right ?? 0;
    const record = old > 0 && right > old;
    return {
      // While counting down, the timer is wound up.
      left:
        state === 'ready' ? SECONDS * (1 - ready / 3) : (quiz?.left ?? SECONDS),
      sign: '',
      count: right,
      below: record ? 'Rekord!' : old ? `Rekord ${old}` : '',
      record
    };
  }
  function show(): void {
    if (!quiz) return;
    const { task } = quiz;
    const learn = quiz.look > 0;
    ask.classList.toggle('learn', learn);
    text.textContent = learn
      ? `${task.a} · ${task.b} = ${task.result}`
      : `${task.a} · ${task.b} = `;
    slip.hidden = !learn;
    slip.textContent = String(quiz.given);
    pad.display.hidden = learn;
    pad.root.classList.toggle('off', learn);
    pad.clear();
  }
  function hudNow(): void {
    // In an exam there is no clock, and the slate counts.
    clock.style.visibility = quiz instanceof Exam ? 'hidden' : '';
    if (!(quiz instanceof Sprint)) return;
    const s = Math.ceil(quiz.left);
    clock.textContent = s === 1 ? '1 Sekunde' : `${s} Sekunden`;
    // The clock stands: nobody loses time by looking.
    clock.classList.toggle('held', quiz.held || quiz.look > 0);
  }

  /** All twelve: who has hatched already, and the eggs of the others. */
  function album(): HTMLElement {
    const n = friendsOf(progress.chicks);
    // Those with a hat take the place of those without.
    const at = (i: number): number =>
      i + Math.max(0, Math.floor((n - 1 - i) / KINDS.length)) * KINDS.length;
    return el(
      'div',
      { class: 'album' },
      ...KINDS.map((_, i) =>
        i < n
          ? portrait(at(i), 44)
          : portrait(i, 44, i === n ? cracksOf(progress.chicks) : 0)
      )
    );
  }
  function title(): void {
    state = 'title';
    quiz = null;
    old = progress.best;
    view.begin(progress.chicks);
    hud.hidden = true;
    card.hidden = true;
    panel.classList.remove('low');
    measure();
    audio.play(SONG);
    audio.hush(false);
    const go = el(
      'button',
      { type: 'button', class: 'go', onclick: () => sprint() },
      `${SECONDS} Sekunden`
    );
    panel.replaceChildren(
      el(
        'section',
        { class: 'panel' },
        el('h1', {}, 'Eieruhr'),
        el(
          'p',
          {},
          'Jedes Ergebnis ein Küken. Und wer schlüpft aus dem bunten Ei?'
        ),
        go,
        progress.best
          ? el('p', { class: 'help' }, `Dein Rekord: ${progress.best} Aufgaben`)
          : null,
        album(),
        el('h3', {}, 'Ohne Uhr: Siegel sammeln'),
        el(
          'div',
          { class: 'tables' },
          ...Array.from({ length: 12 }, (_, i) => {
            const rank = progress.seals[i + 1];
            return el(
              'button',
              {
                type: 'button',
                class: 'table',
                'aria-label': `${i + 1}er-Reihe${rank ? `, ${RANK[rank]}` : ''}`,
                onclick: () => exam(i + 1)
              },
              rank ? badge(rank, String(i + 1), 40) : String(i + 1)
            );
          })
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

  function start(): void {
    audio.unlock();
    old = progress.best;
    before = progress.chicks;
    view.begin(before);
    panel.replaceChildren();
    panel.classList.remove('low');
    hud.hidden = false;
    card.hidden = false;
    measure(true);
    hudNow();
    (document.activeElement as HTMLElement | null)?.blur();
  }
  function sprint(): void {
    trainer = app.trainer();
    quiz = new Sprint(trainer);
    state = 'ready';
    ready = 3;
    audio.play(null);
    start();
    text.textContent = '3';
    audio.tick();
    ask.classList.remove('learn');
    slip.hidden = true;
    pad.display.hidden = true;
    pad.root.classList.add('off');
  }
  function exam(row: number): void {
    trainer = app.trainer();
    quiz = new Exam(row, store.now.upTo, trainer);
    state = 'play';
    audio.play(SONG);
    start();
    view.dance(SONG.bpm);
    show();
  }

  function typed(v: number): void {
    if (state !== 'play' || !quiz) return;
    const ok = quiz.answer(v);
    if (ok === null) return;
    if (ok) {
      // The notes climb until the big egg opens.
      const size = sizeOf(friendsOf(progress.chicks));
      audio.right(Math.min(7, size - missing(progress.chicks)));
      save(p => void p.chicks++);
      view.lay();
      if (quiz instanceof Sprint && old && quiz.right === old + 1) {
        view.crowned();
        audio.clink();
      }
    } else {
      audio.wrong();
      view.feel('taumelt', 1.6);
    }
    if (quiz.done) celebrate();
    else show();
    hudNow();
  }

  function pause(): void {
    if (state !== 'play' && state !== 'ready') return;
    const was = state;
    state = 'pause';
    audio.hush(true);
    // Nobody shall think on while the clock stands still.
    card.hidden = true;
    const resume = (): void => {
      state = was;
      audio.hush(false);
      card.hidden = false;
      panel.replaceChildren();
    };
    onResume = resume;
    const on = el(
      'button',
      { type: 'button', class: 'go', onclick: resume },
      'Weiterrechnen'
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
  let onResume = (): void => {};

  /** Saves the result, then the bell rings and everybody dances. */
  function celebrate(): void {
    const q = quiz;
    // Before the party: the child may leave while it goes on.
    if (q instanceof Exam)
      save(p => {
        p.seals[q.row] = Math.max(p.seals[q.row] ?? 0, q.seal);
      });
    else if (q && q.right > old)
      save(p => (p.best = Math.max(p.best, q.right)));
    hud.hidden = true;
    card.hidden = true;
    if (!q?.right) {
      // Nothing to dance about, and no fuss either.
      end();
      return;
    }
    state = 'party';
    party = 0;
    view.ring();
    measure(true);
  }
  /** Who hatched in this round and how far the next egg is. */
  function hatched(): HTMLElement {
    const from = friendsOf(before);
    const to = friendsOf(progress.chicks);
    const n = missing(progress.chicks);
    const paint = dozens(to);
    return el(
      'div',
      { class: 'hatched' },
      ...Array.from({ length: Math.min(3, to - from) }, (_, i) =>
        portrait(to - Math.min(3, to - from) + i, 48)
      ),
      portrait(to, 48, cracksOf(progress.chicks)),
      el(
        'p',
        {},
        paint > dozens(from)
          ? `Alle zwölf sind da! Die Eieruhr ist jetzt ${PAINTS[paint]}.`
          : `Noch ${n === 1 ? 'ein' : n} Küken, dann schlüpft jemand!`
      )
    );
  }

  function end(): void {
    if (!quiz) return;
    state = 'end';
    const q = quiz;
    const parts: (Node | null)[] = [];
    if (q instanceof Exam) {
      const rank = q.seal;
      audio.fanfare();
      const row = el('span', { class: 'nobreak' }, `${q.row}er-Reihe`);
      parts.push(
        el(
          'div',
          { class: 'score' },
          badge(rank, String(q.row), 84),
          el(
            'div',
            {},
            // "It sits" only if it does.
            el('h2', {}, 'Die ', row, rank > 1 ? ' sitzt!' : ' ist geschafft!'),
            el(
              'p',
              {},
              rank === 3
                ? 'Alles auf Anhieb richtig: Gold!'
                : rank === 2
                  ? 'Fast alles auf Anhieb: Silber!'
                  : 'Bronze! Noch einmal üben, dann sitzt sie.'
            )
          )
        )
      );
    } else {
      const record = q.right > old;
      if (record) audio.fanfare();
      const sums = q.right === 1 ? 'Aufgabe' : 'Aufgaben';
      parts.push(
        el('h2', {}, record && old ? 'Neuer Rekord!' : 'Ring, ring!'),
        q.right
          ? el(
              'div',
              { class: 'score' },
              el('b', { class: 'result' }, String(q.right)),
              el(
                'p',
                {},
                !record && old
                  ? `${sums}. Dein Rekord ist ${old}.`
                  : `${sums} in ${SECONDS} Sekunden.`
              )
            )
          : el(
              'p',
              {},
              'Lass dir ruhig Zeit. Schon das erste Ergebnis ist ein Küken.'
            )
      );
    }
    const again = el(
      'button',
      {
        type: 'button',
        class: 'go',
        onclick: () => (q instanceof Exam ? exam(q.row) : sprint())
      },
      'Noch einmal'
    );
    const other = el(
      'button',
      { type: 'button', class: 'quiet', onclick: () => title() },
      'Etwas anderes'
    );
    panel.replaceChildren(
      el(
        'section',
        { class: 'panel' },
        ...parts,
        hatched(),
        missedList(trainer),
        el('div', { class: 'actions' }, again, other)
      )
    );
    panel.classList.add('low');
    measure(true);
    offer(again);
  }

  const keydown = (e: KeyboardEvent): void => {
    if (e.code === 'Escape') {
      if (state === 'play' || state === 'ready') pause();
      else if (state === 'pause') onResume();
      else if (state === 'party') end();
      else if (state === 'end') title();
      else app.exit();
      return;
    }
    if (e.code === 'Enter' || e.code === 'Space') skip();
    if (state === 'play' && quiz && !quiz.look) pad.key(e);
  };
  /** Ends the party early, but not with what was still being typed. */
  const skip = (): void => {
    if (state === 'party' && party > 1.5) end();
  };
  canvas.addEventListener('pointerdown', skip);
  document.addEventListener('keydown', keydown);
  const hidden = (): void => {
    if (document.hidden) pause();
  };
  document.addEventListener('visibilitychange', hidden);
  addEventListener('blur', pause);

  let dpr = 1;
  let wide = 1;
  let high = 1;
  /** Finds out how much of the picture the card leaves. */
  function measure(glide = false): void {
    const top = hud.hidden ? 0 : 58;
    const side = wide > high;
    const over = !card.hidden
      ? card
      : state === 'end'
        ? panel.firstElementChild
        : null;
    const c = over?.getBoundingClientRect();
    const all = root.getBoundingClientRect();
    view.size(
      wide,
      high,
      {
        x: 0,
        y: top,
        // At least a bit, should the result fill the whole screen.
        w: Math.max(120, c && side ? c.left - all.left : wide),
        h: Math.max(120, (c && !side ? c.top - all.top : high) - top)
      },
      glide
    );
  }
  const unfit = fit(canvas, (w, h, d) => {
    dpr = d;
    wide = w;
    high = h;
    measure();
    view.draw(ctx, look(), dpr);
  });
  let second = 0;
  const stop = loop(
    () => {
      if (state !== 'pause') view.step();
      if (state === 'ready') {
        const last = Math.ceil(ready);
        ready -= 1 / 60;
        if (Math.ceil(ready) !== last) {
          audio.tick();
          text.textContent = String(Math.ceil(ready));
        }
        if (ready <= 0) {
          state = 'play';
          audio.play(SONG);
          view.dance(SONG.bpm);
          show();
        }
        return;
      }
      if (state === 'party') {
        const last = Math.floor(party * 5);
        party += 1 / 60;
        if (
          quiz instanceof Sprint &&
          party < 1.6 &&
          last !== Math.floor(party * 5)
        )
          audio.clink();
        if (party >= PARTY) end();
        return;
      }
      if (state !== 'play' || !quiz) return;
      const waited = quiz.look > 0;
      quiz.step(1 / 60);
      if (quiz.done) {
        audio.clink();
        celebrate();
        return;
      }
      if (waited && !quiz.look) show();
      hudNow();
      if (quiz instanceof Sprint) {
        if (quiz.left <= STRETCH) {
          audio.play(FAST);
          view.dance(FAST.bpm);
        }
        const s = Math.ceil(quiz.left);
        if (s !== second && s <= 10 && !quiz.look) audio.tick();
        second = s;
      }
    },
    () => view.draw(ctx, look(), dpr)
  );
  title();
  if (import.meta.env.DEV)
    Object.assign(window, { eieruhr: { quiz: () => quiz } });

  return () => {
    stop();
    unfit();
    audio.play(null);
    document.removeEventListener('keydown', keydown);
    document.removeEventListener('visibilitychange', hidden);
    removeEventListener('blur', pause);
  };
}

const eieruhr: Game = {
  id: 'eieruhr',
  order: 50,
  title: 'Eieruhr',
  about:
    'Jedes richtige Ergebnis ist ein Küken. Wie viele schlüpfen, bis es klingelt, und wer sitzt im bunten Ei?',
  cover(c, w, h) {
    const view = new View();
    view.size(w, h, { x: 0, y: 0, w, h });
    view.begin(7);
    view.draw(
      c,
      { left: 63, sign: '', count: 27, below: '', record: false },
      c.getTransform().a
    );
  },
  mount
};
export default eieruhr;
