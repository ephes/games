import type { App, Game } from '../../core/app.ts';
import type { Song } from '../../core/audio.ts';
import { numpad } from '../../core/numpad.ts';
import { missedList } from '../../core/parts.ts';
import type { Trainer } from '../../core/tasks.ts';
import { el, fit, loop } from '../../core/ui.ts';
import { Exam, SECONDS, Sprint } from './quiz.ts';
import { type Look, seal, View } from './view.ts';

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
  voice: 'triangle'
};

interface Progress {
  best: number;
  /** Best seal for each table, 1 to 3. */
  seals: Record<string, number>;
}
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
    best:
      typeof d.best === 'number' && Number.isFinite(d.best) && d.best > 0
        ? Math.min(999, Math.floor(d.best))
        : 0,
    seals
  };
};
const RANK = ['', 'Bronze', 'Silber', 'Gold'];

function badge(rank: number, text: string, size: number): HTMLCanvasElement {
  const dpr = Math.min(2, devicePixelRatio || 1);
  const c = el('canvas', {
    class: 'seal',
    role: 'img',
    'aria-label': `Siegel in ${RANK[rank]}`,
    width: Math.round(size * dpr),
    height: Math.round(size * 1.35 * dpr),
    style: `width:${size}px;height:${size * 1.35}px`
  });
  const x = c.getContext('2d')!;
  x.scale(dpr, dpr);
  x.translate(size / 2, size / 2);
  seal(x, size / 2, rank, text);
  return c;
}

function mount(root: HTMLElement, app: App): () => void {
  const { audio, store } = app;
  let progress = store.game('eieruhr', readProgress);
  const save = (edit: (p: Progress) => void): void =>
    store.change(s => {
      const own = s.games.eieruhr;
      progress = readProgress(
        typeof own === 'object' && own !== null ? { ...own } : {}
      );
      edit(progress);
      s.games.eieruhr = progress;
    });
  const view = new View();
  let trainer: Trainer = app.trainer();
  let quiz: Sprint | Exam | null = null;
  let state: 'title' | 'ready' | 'play' | 'pause' | 'end' = 'title';
  /** Seconds before the clock starts. */
  let ready = 0;

  const canvas = el('canvas', { 'aria-hidden': 'true' });
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const pad = numpad(
    () => (state === 'play' && quiz && !quiz.look ? quiz.task.result : -1),
    v => typed(v),
    () => audio.tick()
  );
  const text = el('span', {});
  const ask = el('div', { class: 'ask', role: 'status' }, text, pad.display);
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

  function look(): Look {
    if (quiz instanceof Exam)
      return {
        left: null,
        sign: `${quiz.row}er-Reihe`,
        eggs: quiz.solved,
        slots: quiz.total
      };
    return {
      left: quiz ? quiz.left : SECONDS,
      sign: '',
      eggs: quiz ? quiz.right : 0,
      slots: 10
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
    pad.display.hidden = learn;
    pad.root.classList.toggle('off', learn);
    pad.clear();
  }
  function hudNow(): void {
    clock.textContent =
      quiz instanceof Exam
        ? `${quiz.solved} von ${quiz.total}`
        : `${Math.ceil(quiz?.left ?? SECONDS)} Sekunden`;
  }

  function title(): void {
    state = 'title';
    quiz = null;
    view.clear();
    hud.hidden = true;
    card.hidden = true;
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
        el('p', {}, 'Wie viele Aufgaben schaffst du, bis es klingelt?'),
        go,
        progress.best
          ? el('p', { class: 'help' }, `Dein Rekord: ${progress.best} Aufgaben`)
          : null,
        el('h3', {}, 'Oder ganz ohne Uhr: ein Siegel für jede Reihe'),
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
    view.clear();
    panel.replaceChildren();
    hud.hidden = false;
    card.hidden = false;
    measure();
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
    text.textContent = 'Gleich geht’s los!';
    ask.classList.remove('learn');
    pad.display.hidden = true;
    pad.root.classList.add('off');
  }
  function exam(row: number): void {
    trainer = app.trainer();
    quiz = new Exam(row, store.now.upTo, trainer);
    state = 'play';
    start();
    show();
  }

  function typed(v: number): void {
    if (state !== 'play' || !quiz) return;
    const ok = quiz.answer(v);
    if (ok === null) return;
    if (ok) {
      audio.right(Math.min(7, quiz.right % 8));
      const l = look();
      view.lay(l.eggs, l.slots);
    } else {
      audio.wrong();
      view.feel('taumelt', 1.6);
    }
    if (quiz.done) end();
    else show();
    hudNow();
  }

  function pause(): void {
    if (state !== 'play' && state !== 'ready') return;
    const before = state;
    state = 'pause';
    audio.hush(true);
    // Nobody shall think on while the clock stands still.
    card.hidden = true;
    const resume = (): void => {
      state = before;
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

  function end(): void {
    if (!quiz) return;
    state = 'end';
    hud.hidden = true;
    card.hidden = true;
    measure();
    const q = quiz;
    const parts: (Node | null)[] = [];
    if (q instanceof Exam) {
      const rank = q.seal;
      save(p => {
        p.seals[q.row] = Math.max(p.seals[q.row] ?? 0, rank);
      });
      audio.fanfare();
      parts.push(
        el(
          'h2',
          {},
          'Die ',
          el('span', { class: 'nobreak' }, `${q.row}er-Reihe`),
          ' sitzt!'
        ),
        badge(rank, String(q.row), 128),
        el(
          'p',
          {},
          rank === 3
            ? 'Alles auf Anhieb richtig. Das gibt Gold!'
            : `Siegel in ${RANK[rank]}. ${
                q.wrong === 1
                  ? 'Einmal hast du dich vertan.'
                  : `${q.wrong} Mal hast du dich vertan.`
              }`
        )
      );
    } else {
      const old = progress.best;
      const record = q.right > old;
      if (record) save(p => (p.best = Math.max(p.best, q.right)));
      view.ring();
      audio.clink();
      if (record) audio.fanfare();
      parts.push(
        el('h2', {}, record && old ? 'Neuer Rekord!' : 'Ring, ring!'),
        el('p', { class: 'result' }, String(q.right)),
        el(
          'p',
          {},
          `${q.right === 1 ? 'Aufgabe' : 'Aufgaben'} in ${SECONDS} Sekunden.${
            !record && old ? ` Dein Rekord ist ${old}.` : ''
          }`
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
        missedList(trainer),
        again,
        other
      )
    );
    // Digits typed on after the bell must not start anything.
    other.focus({ preventScroll: true });
  }

  const keydown = (e: KeyboardEvent): void => {
    if (e.code === 'Escape') {
      if (state === 'play' || state === 'ready') pause();
      else if (state === 'pause') onResume();
      else if (state === 'end') title();
      else app.exit();
      return;
    }
    if (state === 'play' && quiz && !quiz.look) pad.key(e);
  };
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
  function measure(): void {
    const top = 58;
    const side = wide > high;
    const c = card.hidden ? null : card.getBoundingClientRect();
    view.size(wide, high, {
      x: 0,
      y: top,
      w: c && side ? c.left - root.getBoundingClientRect().left : wide,
      h: (c && !side ? c.top - root.getBoundingClientRect().top : high) - top
    });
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
      if (state === 'ready') {
        const before = Math.ceil(ready);
        ready -= 1 / 60;
        if (Math.ceil(ready) !== before) audio.tick();
        if (ready <= 0) {
          state = 'play';
          audio.play(SONG);
          show();
        }
        return;
      }
      if (state !== 'play' || !quiz) return;
      const waited = quiz.look > 0;
      quiz.step(1 / 60);
      if (quiz.done) {
        end();
        return;
      }
      if (waited && !quiz.look) show();
      hudNow();
      if (quiz instanceof Sprint) {
        const s = Math.ceil(quiz.left);
        if (s !== second && s <= 10 && !quiz.look) audio.tick();
        second = s;
      }
    },
    () => {
      if (state !== 'pause') view.draw(ctx, look(), dpr);
    }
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

export const eieruhr: Game = {
  id: 'eieruhr',
  title: 'Eieruhr',
  about:
    'Tippe in 100 Sekunden so viele Ergebnisse, wie du schaffst, oder hol dir Siegel für ganze Reihen.',
  cover(c, w, h) {
    const view = new View();
    view.size(w, h, { x: 0, y: 0, w, h });
    view.draw(
      c,
      { left: 63, sign: '', eggs: 7, slots: 10 },
      c.getTransform().a
    );
  },
  mount
};
