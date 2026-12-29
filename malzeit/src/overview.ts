import type { App, Game } from './core/app.ts';
import { boxOf, rowLevel } from './core/tasks.ts';
import { el } from './core/ui.ts';

const KNOWN = [
  'noch nicht dran gewesen',
  'wackelt noch',
  'wird besser',
  'klappt meistens',
  'kannst du',
  'kannst du auswendig'
];

/** The first page: choose tables, choose a game, see what already sits. */
export function overview(
  root: HTMLElement,
  app: App,
  games: Game[]
): () => void {
  const { store, audio } = app;

  // --- Tables ------------------------------------------------------------------
  const plates = el('div', { class: 'plates' });
  const upTo = el('div', {
    class: 'upto',
    role: 'group',
    'aria-label': 'Malnehmen bis'
  });
  const cloth = el('div', { class: 'cloth' });
  const about = el('p', { class: 'cellnote', role: 'status' });

  function toggle(row: number): void {
    store.change(s => {
      const has = s.rows.includes(row);
      if (has && s.rows.length === 1) return;
      s.rows = has
        ? s.rows.filter(r => r !== row)
        : [...s.rows, row].sort((a, b) => a - b);
    });
    audio.pop();
    refresh();
  }
  function choose(rows: number[]): void {
    store.change(s => (s.rows = rows));
    audio.pop();
    refresh();
  }

  function refresh(): void {
    const s = store.now;
    const focused = (document.activeElement as HTMLElement | null)?.dataset.key;
    plates.replaceChildren(
      ...Array.from({ length: 12 }, (_, i) => {
        const row = i + 1;
        const level = Math.round(rowLevel(s.facts, row, s.upTo) * 100);
        return el(
          'button',
          {
            type: 'button',
            class: 'plate',
            'data-key': `row${row}`,
            'aria-pressed': String(s.rows.includes(row)),
            'aria-label': `${row}er-Reihe, ${level} Prozent geschafft`,
            style: `--level:${level}`,
            onclick: () => toggle(row)
          },
          String(row)
        );
      })
    );
    upTo.replaceChildren(
      ...([10, 12] as const).map(n =>
        el(
          'button',
          {
            type: 'button',
            'data-key': `upto${n}`,
            'aria-pressed': String(s.upTo === n),
            onclick: () => {
              store.change(x => (x.upTo = n));
              audio.pop();
              refresh();
            }
          },
          `mal 1 bis ${n}`
        )
      )
    );
    const size = s.upTo === 12 || s.rows.some(r => r > 10) ? 12 : 10;
    cloth.style.setProperty('--n', String(size + 1));
    const cells: HTMLElement[] = [el('span', { class: 'head' }, '·')];
    for (let b = 1; b <= size; b++)
      cells.push(el('span', { class: 'head' }, String(b)));
    for (let a = 1; a <= size; a++) {
      cells.push(el('span', { class: 'head' }, String(a)));
      for (let b = 1; b <= size; b++) {
        const box = boxOf(s.facts, a, b);
        cells.push(
          el(
            'button',
            {
              type: 'button',
              class: `cell b${box}`,
              'data-key': `c${a}x${b}`,
              tabindex: -1,
              'aria-label': `${a} mal ${b}: ${KNOWN[box]}`,
              onclick: () => {
                about.textContent = `${a} · ${b} = ${a * b}: ${KNOWN[box]}`;
              }
            },
            box ? String(a * b) : ''
          )
        );
      }
    }
    cloth.replaceChildren(...cells);
    if (focused)
      root.querySelector<HTMLElement>(`[data-key="${focused}"]`)?.focus({
        preventScroll: true
      });
  }

  // --- Sound -------------------------------------------------------------------
  const switchFor = (
    key: 'music' | 'sound',
    label: string
  ): HTMLButtonElement => {
    const b = el(
      'button',
      {
        type: 'button',
        class: 'switch',
        'aria-pressed': String(store.now[key]),
        onclick: () => {
          store.change(s => (s[key] = !s[key]));
          audio.set(store.now.music, store.now.sound);
          b.setAttribute('aria-pressed', String(store.now[key]));
          audio.pop();
        }
      },
      label
    );
    return b;
  };

  // --- Games -------------------------------------------------------------------
  const paint: (() => void)[] = [];
  const cards = games.map(g => {
    const c = el('canvas', { 'aria-hidden': 'true' });
    paint.push(() => {
      const w = c.clientWidth;
      const h = c.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(2, devicePixelRatio || 1);
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      const ctx = c.getContext('2d')!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.cover(ctx, w, h);
    });
    return el(
      'a',
      { class: 'card', href: `#${g.id}` },
      c,
      el(
        'span',
        { class: 'cardtext' },
        el('b', {}, g.title),
        el('span', {}, g.about)
      )
    );
  });

  root.append(
    el(
      'header',
      {},
      el(
        'div',
        { class: 'headbox' },
        el('h1', {}, 'Malzeit!'),
        el('p', {}, 'Spiele zum Einmaleins, frisch vom Küchentisch.')
      ),
      el(
        'div',
        { class: 'switches' },
        switchFor('music', 'Musik'),
        switchFor('sound', 'Töne')
      )
    ),
    el(
      'main',
      {},
      el(
        'section',
        { class: 'rows' },
        el('h2', {}, 'Welche Reihen kommen auf den Tisch?'),
        plates,
        el(
          'div',
          { class: 'rowtools' },
          el(
            'button',
            {
              type: 'button',
              class: 'quiet',
              onclick: () => choose([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
            },
            'Alle bis 10'
          ),
          el(
            'button',
            {
              type: 'button',
              class: 'quiet',
              onclick: () => choose([2, 5, 10])
            },
            'Nur die leichten'
          ),
          upTo
        )
      ),
      el('section', { class: 'cards' }, ...cards),
      el(
        'section',
        { class: 'progress' },
        el('h2', {}, 'Deine Tischdecke'),
        el(
          'p',
          {},
          'Jede richtige Antwort webt ein Karo dichter. Tippe auf ein Karo, um die Aufgabe zu sehen.'
        ),
        cloth,
        about
      )
    )
  );
  refresh();
  const repaint = (): void => paint.forEach(p => p());
  repaint();
  const seen = new ResizeObserver(repaint);
  seen.observe(root);
  // The font may come late.
  document.fonts.addEventListener('loadingdone', repaint);
  addEventListener('storage', refresh);
  return () => {
    seen.disconnect();
    document.fonts.removeEventListener('loadingdone', repaint);
    removeEventListener('storage', refresh);
  };
}
