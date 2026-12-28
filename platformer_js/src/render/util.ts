export type Ctx = CanvasRenderingContext2D;

export function makeCanvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return [c, c.getContext('2d')!];
}

/** Small seeded generator: scenery must look the same on every visit. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Repeatable noise from -1 to 1 for a point. */
export function noise(x: number, y: number): number {
  const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}

export const lerp = (a: number, b: number, t: number): number =>
  a + (b - a) * t;
export const clamp = (v: number, lo: number, hi: number): number =>
  v < lo ? lo : v > hi ? hi : v;

const glows = new Map<string, HTMLCanvasElement>();

/** Soft round glow, cached per colour. `rgb` is "r,g,b". */
export function glow(rgb: string): HTMLCanvasElement {
  let c = glows.get(rgb);
  if (!c) {
    const [canvas, g] = makeCanvas(128, 128);
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, `rgba(${rgb},1)`);
    grad.addColorStop(0.25, `rgba(${rgb},0.55)`);
    grad.addColorStop(0.6, `rgba(${rgb},0.14)`);
    grad.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    c = canvas;
    glows.set(rgb, c);
  }
  return c;
}

export function drawGlow(
  g: Ctx,
  rgb: string,
  x: number,
  y: number,
  r: number,
  alpha: number
): void {
  if (alpha <= 0) return;
  const old = g.globalAlpha;
  g.globalAlpha = Math.min(1, alpha);
  g.drawImage(glow(rgb), x - r, y - r, r * 2, r * 2);
  g.globalAlpha = old;
}

export function ellipse(
  g: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  rot = 0
): void {
  g.beginPath();
  g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, Math.PI * 2);
  g.fill();
}
