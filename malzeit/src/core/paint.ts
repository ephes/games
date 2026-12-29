/** Small helpers for drawing on a canvas. */
export type Ctx = CanvasRenderingContext2D;
export const TAU = Math.PI * 2;

export const FONT = 'Fraunces, Georgia, serif';

export function circle(c: Ctx, x: number, y: number, r: number): void {
  c.beginPath();
  c.arc(x, y, Math.max(0, r), 0, TAU);
}

export function oval(
  c: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  turn = 0
): void {
  c.beginPath();
  c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), turn, 0, TAU);
}

export function box(
  c: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number | number[] = 0
): void {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}

export function poly(c: Ctx, ...pts: number[]): void {
  c.beginPath();
  c.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i]!, pts[i + 1]!);
  c.closePath();
}

/** Left to right gradient, for round things seen from the side. */
export function across(
  c: Ctx,
  x0: number,
  x1: number,
  ...stops: string[]
): CanvasGradient {
  const g = c.createLinearGradient(x0, 0, x1, 0);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
}

export function down(
  c: Ctx,
  y0: number,
  y1: number,
  ...stops: string[]
): CanvasGradient {
  const g = c.createLinearGradient(0, y0, 0, y1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
}

export function label(
  c: Ctx,
  text: string,
  x: number,
  y: number,
  size: number,
  color: string,
  weight = 700
): void {
  // WebKit may keep what it first draws of a text: nothing, if that was
  // unseen. Then the text would stay away later on, too.
  if (!c.globalAlpha) return;
  // Tiny font sizes are rounded by some browsers, so scale instead.
  c.save();
  c.translate(x, y);
  c.scale(size / 100, size / 100);
  c.font = `${weight} 100px ${FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = color;
  c.fillText(text, 0, 6);
  c.restore();
}

/** The same random number for the same input, for decoration. */
export function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}
