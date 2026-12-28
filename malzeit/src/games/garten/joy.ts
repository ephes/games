import {
  box,
  circle,
  type Ctx,
  hash,
  label,
  oval,
  poly,
  TAU
} from '../../core/paint.ts';
import { fruit } from './draw.ts';

/** What moves in front of the garden, and the picture after a harvest. */

interface Coin {
  x: number;
  y: number;
  toX: number;
  toY: number;
  /** Below zero it still waits. */
  t: number;
  bend: number;
}

export class Weather {
  /** Seconds the shower goes on. */
  left = 0;
  private strength = 0;
  private coins: Coin[] = [];
  private time = 0;

  get busy(): boolean {
    return this.left > 0 || this.strength > 0 || this.coins.length > 0;
  }
  pay(x: number, y: number, toX: number, toY: number, n: number): void {
    for (let i = 0; i < Math.min(n, 14); i++)
      this.coins.push({
        x: x + (hash(i) - 0.5) * 50,
        y: y + (hash(i + 20) - 0.5) * 24,
        toX,
        toY,
        t: -i * 0.05,
        bend: (hash(i + 40) - 0.5) * 160
      });
  }

  draw(c: Ctx, w: number, h: number, dt: number): void {
    this.time += dt;
    this.left = Math.max(0, this.left - dt);
    this.strength = Math.max(
      0,
      Math.min(1, this.strength + (this.left > 0.8 ? dt : -dt) * 1.4)
    );
    c.clearRect(0, 0, w, h);
    if (this.strength > 0) this.rain(c, w, h);
    this.coins = this.coins.filter(k => (k.t += dt * 1.5) < 1);
    for (const k of this.coins) {
      const q = Math.max(0, k.t) ** 2 * (3 - 2 * Math.max(0, k.t));
      const arc = Math.sin(q * Math.PI);
      const x = k.x + (k.toX - k.x) * q + k.bend * arc;
      const y = k.y + (k.toY - k.y) * q - 40 * arc;
      c.fillStyle = '#d99a1c';
      circle(c, x, y, 10);
      c.fill();
      c.fillStyle = '#ffd36b';
      circle(c, x, y, 7);
      c.fill();
    }
  }

  private rain(c: Ctx, w: number, h: number): void {
    c.globalAlpha = this.strength;
    c.fillStyle = 'rgba(60, 90, 130, 0.2)';
    c.fillRect(0, 0, w, h);
    // Clouds come in from both sides.
    const u = Math.min(w / 11, 52);
    for (const [cx, s, tone] of [
      [0.14, -1, '#b9c8d6'],
      [0.86, 1, '#b9c8d6'],
      [0.36, -1, '#d6e0e8'],
      [0.66, 1, '#d6e0e8']
    ] as const) {
      const x = w * cx + s * (1 - this.strength) * w * 0.5;
      c.fillStyle = tone;
      for (const [dx, dy, r] of [
        [-1.3, 0.1, 0.65],
        [-0.55, -0.15, 0.95],
        [0.4, -0.05, 1.05],
        [1.3, 0.12, 0.7]
      ] as const) {
        circle(c, x + dx * u, dy * u - u * 0.45, r * u);
        c.fill();
      }
    }
    c.strokeStyle = 'rgba(232, 246, 255, 0.8)';
    c.lineWidth = 2.2;
    c.lineCap = 'round';
    c.beginPath();
    const n = Math.round((w * h) / 7000);
    for (let i = 0; i < n; i++) {
      const v = 0.9 + hash(i + 7) * 0.7;
      const y = ((hash(i + 3) + this.time * v) % 1) * (h + 40) - 20;
      const x = hash(i) * (w + 80) - y * 0.12;
      c.moveTo(x, y);
      c.lineTo(x - 2.6, y + 20);
    }
    c.stroke();
    c.fillStyle = 'rgba(232, 246, 255, 0.55)';
    for (let i = 0; i < n / 5; i++) {
      const q = (this.time * 2.4 + hash(i)) % 1;
      const k = Math.floor(this.time * 2.4 + hash(i));
      oval(
        c,
        hash(i + k * 13) * w,
        h * (0.35 + hash(i * 3 + k * 7) * 0.65),
        3 + q * 9,
        (3 + q * 9) * 0.35
      );
      c.globalAlpha = this.strength * (1 - q);
      c.fill();
    }
    c.globalAlpha = 1;
  }
}

/** Mole Moritz, who does the digging; one unit is about his height. */
export function mole(c: Ctx, time: number, happy: boolean): void {
  const hop = happy ? Math.abs(Math.sin(time * 6)) * 0.07 : 0;
  c.save();
  c.translate(0, -hop);
  c.fillStyle = '#5b4a63';
  oval(c, 0, -0.36, 0.31, 0.38);
  c.fill();
  c.fillStyle = '#3b8ea5';
  box(c, -0.24, -0.33, 0.48, 0.3, 0.08);
  c.fill();
  for (const s of [-1, 1]) {
    c.fillStyle = '#3b8ea5';
    c.save();
    c.translate(s * 0.17, -0.3);
    c.rotate(s * -0.12);
    box(c, -0.035, -0.17, 0.07, 0.2, 0.02);
    c.fill();
    c.restore();
    c.fillStyle = '#f2b6a0';
    c.save();
    c.translate(s * 0.31, happy ? -0.55 : -0.27);
    c.rotate(s * (happy ? -0.6 + Math.sin(time * 9) * 0.2 : 0.5));
    oval(c, 0, 0, 0.09, 0.12);
    c.fill();
    c.restore();
    oval(c, s * 0.13, 0.01, 0.12, 0.05);
    c.fill();
    c.fillStyle = '#ffffff';
    circle(c, s * 0.1, -0.58, 0.055);
    c.fill();
    c.fillStyle = '#3a1f3d';
    circle(c, s * 0.1, -0.575, 0.032);
    c.fill();
  }
  c.fillStyle = '#f2b6a0';
  oval(c, 0, -0.48, 0.13, 0.095);
  c.fill();
  c.fillStyle = '#e8605e';
  oval(c, 0, -0.52, 0.06, 0.045);
  c.fill();
  c.strokeStyle = '#3a1f3d';
  c.lineWidth = 0.018;
  c.lineCap = 'round';
  c.beginPath();
  c.arc(0, -0.47, 0.06, 0.3, Math.PI - 0.3);
  c.stroke();
  // Straw hat.
  c.fillStyle = '#e0a93c';
  oval(c, 0, -0.68, 0.38, 0.075);
  c.fill();
  c.fillStyle = '#f5cd6a';
  c.beginPath();
  c.ellipse(0, -0.69, 0.22, 0.17, 0, Math.PI, TAU);
  c.fill();
  c.fillStyle = '#d8402f';
  box(c, -0.22, -0.735, 0.44, 0.05, 0.02);
  c.fill();
  c.restore();
}

/** Moritz with a full basket; `t` are the seconds since the harvest. */
export function feast(
  c: Ctx,
  w: number,
  h: number,
  crop: string,
  n: number,
  t: number
): void {
  const u = Math.min(w / 2.5, h / 1.25);
  c.save();
  box(c, 0, 0, w, h, 18);
  c.clip();
  c.fillStyle = '#ffe08a';
  c.fillRect(0, 0, w, h);
  c.save();
  c.translate(w / 2, h * 0.62);
  c.rotate(t * 0.35);
  c.fillStyle = '#ffd05a';
  for (let i = 0; i < 12; i++) {
    c.beginPath();
    c.moveTo(0, 0);
    c.arc(0, 0, w + h, (i / 12) * TAU, ((i + 0.5) / 12) * TAU);
    c.fill();
  }
  c.restore();
  c.fillStyle = '#93c83e';
  oval(c, w / 2, h * 1.12, w * 0.75, h * 0.3);
  c.fill();

  const ease = (x: number): number => {
    const q = Math.min(1, Math.max(0, x));
    return 1 + 2.4 * (q - 1) ** 3 + 1.4 * (q - 1) ** 2;
  };
  c.save();
  c.translate(w / 2 - u * 0.62, h * 0.92);
  c.scale(u * ease(t * 2.4), u * ease(t * 2.4));
  mole(c, t, true);
  c.restore();

  // The basket fills up.
  const shown = Math.min(1, Math.max(0, (t - 0.15) / 0.9));
  c.save();
  c.translate(w / 2 + u * 0.32, h * 0.92);
  c.scale(u, u);
  c.strokeStyle = '#9a6231';
  c.lineWidth = 0.05;
  c.beginPath();
  c.ellipse(0, -0.36, 0.42, 0.46, 0, Math.PI, TAU);
  c.stroke();
  const heap = [5, 4, 3].flatMap((k, row) =>
    Array.from({ length: k }, (_, i) => [
      (i - (k - 1) / 2) * 0.19,
      -0.4 - row * 0.13
    ])
  );
  heap.forEach(([x, y], i) => {
    const q = shown * (heap.length + 2) - i;
    if (q <= 0) return;
    const drop = Math.max(0, 1 - q / 2) ** 2;
    c.save();
    c.translate(x!, y! - drop * 0.9);
    c.rotate((hash(i) - 0.5) * 1.1);
    c.scale(0.3, 0.3);
    fruit(c, crop);
    c.restore();
  });
  c.fillStyle = '#c98d52';
  poly(c, -0.52, -0.38, 0.52, -0.38, 0.4, 0, -0.4, 0);
  c.fill();
  c.fillStyle = '#a8713a';
  for (let y = 0; y < 3; y++)
    for (let x = 0; x < 6; x++)
      if ((x + y) % 2) {
        const half = 0.5 - y * 0.035;
        c.fillRect(-half + (x * half) / 3, -0.32 + y * 0.105, half / 3, 0.09);
      }
  c.fillStyle = '#dca566';
  box(c, -0.56, -0.43, 1.12, 0.09, 0.04);
  c.fill();
  c.restore();

  // Confetti in the colours of the garden.
  for (let i = 0; i < 40; i++) {
    const s = t - 0.1 - hash(i + 60) * 0.35;
    if (s < 0) continue;
    const x = w / 2 + (hash(i) - 0.5) * w * 1.1 * Math.min(1, s * 2.2);
    const y =
      h * (0.55 - Math.sin(Math.min(1, s * 1.6) * 1.57) * 0.6) +
      s * s * h * 0.35 * (0.6 + hash(i + 9));
    c.save();
    c.translate(x, y);
    c.rotate(s * 6 + i);
    c.fillStyle = ['#d8402f', '#5d8a3a', '#fffaf0', '#8b5fa3', '#3b8ea5'][
      i % 5
    ]!;
    c.fillRect(-4, -2.5, 8, 5);
    c.restore();
  }
  const count = String(Math.round(n * shown));
  c.save();
  // Beside the basket where the picture is wide, else above it.
  if (w > h * 2) c.translate(w / 2 + u * 1.3, h * 0.45);
  else c.translate(w / 2, h * 0.17);
  c.scale(1 + (shown >= 1 ? Math.max(0, 1.35 - t) * 0.6 : 0), 1);
  label(c, count, 0, 0, Math.min(h * 0.24, 64), '#3a1f3d');
  c.restore();
  c.restore();
}
