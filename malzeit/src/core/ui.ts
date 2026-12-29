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
 * Calls `step` 60 times per game second and `draw` whenever something moved.
 * So a fast screen does not draw the same picture twice, and what a view counts
 * per picture runs at the same speed everywhere. Long breaks are not made up
 * for.
 */
export function loop(step: () => void, draw: () => void): () => void {
  let last = performance.now();
  let rest = 0;
  let id = requestAnimationFrame(function frame(now) {
    id = requestAnimationFrame(frame);
    rest = Math.min(rest + (now - last) / 1000, 0.1);
    last = now;
    // A hair less than a step, or rounding would lose pictures at 60 Hz.
    if (rest < 1 / 60 - 1e-6) return;
    while (rest >= 1 / 60 - 1e-6) {
      step();
      rest -= 1 / 60;
    }
    draw();
  });
  return () => cancelAnimationFrame(id);
}

/**
 * Calls `gone` when the page is hidden or loses the focus, so that no danger
 * goes on while the child is elsewhere. Returns a stop function.
 */
export function away(gone: () => void): () => void {
  const hidden = (): void => {
    if (document.hidden) gone();
  };
  document.addEventListener('visibilitychange', hidden);
  addEventListener('blur', gone);
  return () => {
    document.removeEventListener('visibilitychange', hidden);
    removeEventListener('blur', gone);
  };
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
 * Reads swipes from the path of one finger that went down at `x`, `y`. A swipe
 * counts as soon as it is long enough. One touch can hold several, but only
 * after a turn: however far a finger slides, it is one move in that direction.
 */
export function stroke(
  x: number,
  y: number
): (x: number, y: number) => Move | undefined {
  let last: Move | undefined;
  return (toX, toY) => {
    const dx = toX - x;
    const dy = toY - y;
    const far = Math.max(Math.abs(dx), Math.abs(dy));
    const side = Math.abs(dx) > Math.abs(dy);
    const move: Move = side
      ? dx > 0
        ? 'right'
        : 'left'
      : dy > 0
        ? 'down'
        : 'up';
    // Going on in the same direction only moves the point to turn from.
    if (move !== last && far < 28) return undefined;
    x = toX;
    y = toY;
    if (move === last) return undefined;
    return (last = move);
  };
}

/** Swipes and taps on `area`, which may outlive the game. Returns a stop function. */
export function swipes(
  area: HTMLElement,
  move: (m: Move) => void,
  tap: (x: number, y: number) => void
): () => void {
  const off = new AbortController();
  const { signal } = off;
  let id = -1;
  let path = stroke(0, 0);
  let swiped = false;
  area.addEventListener(
    'pointerdown',
    e => {
      if (id >= 0 || (e.target as Element).closest('button')) return;
      id = e.pointerId;
      area.setPointerCapture(id);
      path = stroke(e.clientX, e.clientY);
      swiped = false;
    },
    { signal }
  );
  area.addEventListener(
    'pointermove',
    e => {
      if (e.pointerId !== id) return;
      const m = path(e.clientX, e.clientY);
      if (!m) return;
      swiped = true;
      move(m);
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
        tap(
          (e.clientX - box.left) / box.width,
          (e.clientY - box.top) / box.height
        );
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
