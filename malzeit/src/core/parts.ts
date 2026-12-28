import type { Trainer } from './tasks.ts';
import { el } from './ui.ts';

/** The tasks to look at again after a round, each with its answer. */
export function missedList(t: Trainer): HTMLElement | null {
  const list = [...t.missed.values()].slice(-4);
  if (!list.length) return null;
  return el(
    'div',
    { class: 'missed' },
    el('h3', {}, 'Schau noch mal hin'),
    el(
      'ul',
      {},
      ...list.map(m =>
        el('li', {}, `${m.a} · ${m.b} = `, el('b', {}, String(m.result)))
      )
    )
  );
}
