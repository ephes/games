import { el } from './ui.ts';

export interface Numpad {
  root: HTMLElement;
  /** Shows what is typed; place it where the answer belongs. */
  display: HTMLElement;
  clear(): void;
  /** Physical keys; returns whether the key was used. */
  key(e: KeyboardEvent): boolean;
}

/**
 * Digits for typing a result. The right number counts at once; anything else
 * only when the child confirms it, so that a slip can be corrected.
 */
export function numpad(
  result: () => number,
  done: (value: number) => void,
  tap: () => void
): Numpad {
  let typed = '';
  const display = el('span', { class: 'typed' });
  const show = (): void => {
    display.textContent = typed || '?';
    display.classList.toggle('empty', !typed);
  };
  const enter = (): void => {
    if (!typed) return;
    const v = Number(typed);
    typed = '';
    done(v);
  };
  const press = (k: string): void => {
    tap();
    if (k === 'ok') {
      enter();
      return;
    }
    if (k === 'del') typed = typed.slice(0, -1);
    else if (typed.length < 3) typed = typed === '0' ? k : typed + k;
    show();
    if (Number(typed) === result() && typed) enter();
  };
  const button = (k: string, label: string, name = label): HTMLElement =>
    el(
      'button',
      {
        type: 'button',
        class: `key ${k === 'ok' ? 'ok' : ''}`,
        'aria-label': name,
        onpointerdown: (e: Event) => {
          // At once, not only when the finger is lifted.
          e.preventDefault();
          press(k);
        },
        onclick: (e: Event) => {
          // Only clicks from the keyboard or a screen reader get here alone.
          if ((e as MouseEvent).detail === 0) press(k);
        }
      },
      label
    );
  const root = el(
    'div',
    { class: 'numpad' },
    ...['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(k => button(k, k)),
    button('del', '←', 'Löschen'),
    button('0', '0'),
    button('ok', 'OK')
  );
  show();
  return {
    root,
    display,
    clear: () => {
      typed = '';
      show();
    },
    key: e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return false;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('del');
      else if (e.key === 'Enter' && typed) press('ok');
      else return false;
      e.preventDefault();
      return true;
    }
  };
}
