type Props = Record<string, unknown>;

/** Builds an element: `el('button', { class: 'big', onclick }, 'Los')`. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: (Node | string | null)[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on'))
      e.addEventListener(k.slice(2), v as EventListenerOrEventListenerObject);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v !== undefined && v !== null)
      e.setAttribute(k, String(v));
  }
  for (const c of children) if (c !== null) e.append(c);
  return e;
}

/**
 * Selects the main button of a result page, but only after a moment: keys still
 * being pressed from the game must not skip the result. Neither may a finger
 * that was already down when the button appeared below it.
 */
export function offer(button: HTMLElement): void {
  let aimed = false;
  button.addEventListener('pointerdown', () => (aimed = true));
  button.addEventListener(
    'click',
    e => {
      // Keys and screen readers click without a pointer.
      if (!aimed && e.detail !== 0) e.stopImmediatePropagation();
    },
    { capture: true }
  );
  setTimeout(() => {
    if (button.isConnected) button.focus({ preventScroll: true });
  }, 900);
}

/** A canvas that fills its parent and stays sharp. Returns a stop function. */
export function fit(
  canvas: HTMLCanvasElement,
  changed: (w: number, h: number, dpr: number) => void
): () => void {
  const measure = (): void => {
    const box = canvas.parentElement!.getBoundingClientRect();
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = Math.max(1, Math.round(box.width));
    const h = Math.max(1, Math.round(box.height));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    changed(w, h, dpr);
  };
  const seen = new ResizeObserver(measure);
  seen.observe(canvas.parentElement!);
  measure();
  return () => seen.disconnect();
}

/**
 * Calls `step` 60 times per game second and `draw` once per picture. Long
 * breaks are not made up for.
 */
export function loop(step: () => void, draw: () => void): () => void {
  let last = performance.now();
  let rest = 0;
  let id = requestAnimationFrame(function frame(now) {
    id = requestAnimationFrame(frame);
    rest = Math.min(rest + (now - last) / 1000, 0.1);
    last = now;
    while (rest >= 1 / 60) {
      step();
      rest -= 1 / 60;
    }
    draw();
  });
  return () => cancelAnimationFrame(id);
}

export type Move = 'left' | 'right' | 'up' | 'down';
const KEYS: Record<string, Move> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  KeyA: 'left',
  KeyD: 'right',
  KeyW: 'up',
  KeyS: 'down',
  Space: 'up'
};
export const moveOf = (e: KeyboardEvent): Move | undefined => KEYS[e.code];

/**
 * Swipes and taps. A swipe counts as soon as it is long enough, not only when
 * the finger is lifted, and one touch can hold several swipes. Returns a stop
 * function; `area` may outlive the game.
 */
export function swipes(
  area: HTMLElement,
  move: (m: Move) => void,
  tap: (x: number, y: number) => void
): () => void {
  const off = new AbortController();
  const { signal } = off;
  let id = -1;
  let x = 0;
  let y = 0;
  let swiped = false;
  area.addEventListener(
    'pointerdown',
    e => {
      if (id >= 0 || (e.target as Element).closest('button')) return;
      id = e.pointerId;
      area.setPointerCapture(id);
      x = e.clientX;
      y = e.clientY;
      swiped = false;
    },
    { signal }
  );
  area.addEventListener(
    'pointermove',
    e => {
      if (e.pointerId !== id) return;
      const dx = e.clientX - x;
      const dy = e.clientY - y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 28) return;
      if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'right' : 'left');
      else move(dy > 0 ? 'down' : 'up');
      x = e.clientX;
      y = e.clientY;
      swiped = true;
    },
    { signal }
  );
  area.addEventListener(
    'pointerup',
    e => {
      if (e.pointerId !== id) return;
      id = -1;
      if (!swiped) {
        const box = area.getBoundingClientRect();
        tap((x - box.left) / box.width, (y - box.top) / box.height);
      }
    },
    { signal }
  );
  area.addEventListener(
    'pointercancel',
    e => {
      if (e.pointerId === id) id = -1;
    },
    { signal }
  );
  return () => off.abort();
}
