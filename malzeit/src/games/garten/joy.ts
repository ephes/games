import {
  box,
  circle,
  type Ctx,
  hash,
  oval,
  poly,
  TAU
} from '../../core/paint.ts';
import { fruit } from './draw.ts';

/** What moves in front of the garden: clouds, rain, fruit and coins. */

export interface Spot {
  x: number;
  y: number;
}
export interface Area extends Spot {
  w: number;
  h: number;
}
interface Job {
  /** Seconds; below zero it still waits. */
  t: number;
  secs: number;
  draw(c: Ctx, t: number, q: number): void;
  end?(): void;
}

export const smooth = (q: number): number => {
  const x = Math.min(1, Math.max(0, q));
  return x * x * (3 - 2 * x);
};
/** Overshoots a little before it settles at 1. */
export const spring = (q: number): number => {
  const x = Math.min(1, Math.max(0, q)) - 1;
  return 1 + 2.7 * x ** 3 + 1.7 * x ** 2;
};

/** A cloud about 3.6 units wide around 0, 0. */
export function cloud(c: Ctx, tone: string): void {
  c.fillStyle = tone;
  for (const [dx, dy, r] of [
    [-1.15, 0.12, 0.62],
    [-0.45, -0.2, 0.85],
    [0.45, -0.1, 0.92],
    [1.2, 0.14, 0.6]
  ] as const) {
    circle(c, dx, dy, r);
    c.fill();
  }
  box(c, -1.6, 0, 3.2, 0.74, 0.37);
  c.fill();
}

export class Front {
  /** Seconds the big shower goes on. */
  left = 0;
  private strength = 0;
  /** Seconds the rainbow stays, counted down after the shower. */
  private bow = 0;
  private jobs: Job[] = [];
  private time = 0;

  add(
    wait: number,
    secs: number,
    draw: (c: Ctx, t: number, q: number) => void,
    end?: () => void
  ): void {
    this.jobs.push({ t: -wait, secs, draw, ...(end && { end }) });
  }

  /** Something thrown from one place to another. */
  toss(
    from: Spot,
    to: Spot,
    o: { wait?: number; secs?: number; high?: number; size: number },
    paint: (c: Ctx) => void,
    end?: () => void
  ): void {
    const high = o.high ?? 60;
    this.add(
      o.wait ?? 0,
      o.secs ?? 0.6,
      (c, t, q) => {
        const e = q * q * (2 - q);
        c.save();
        c.translate(
          from.x + (to.x - from.x) * e,
          from.y + (to.y - from.y) * e - Math.sin(q * Math.PI) * high
        );
        c.rotate(Math.sin(t * 9 + from.x) * 0.4);
        const s = o.size * (1 + Math.sin(Math.min(1, q * 3) * Math.PI) * 0.3);
        c.scale(s, s);
        paint(c);
        c.restore();
      },
      end
    );
  }

  coins(from: Spot, to: Spot, n: number): void {
    for (let i = 0; i < Math.min(n, 14); i++)
      this.toss(
        {
          x: from.x + (hash(i) - 0.5) * 50,
          y: from.y + (hash(i + 20) - 0.5) * 24
        },
        to,
        { wait: i * 0.05, secs: 0.7, high: 40 + hash(i + 40) * 60, size: 20 },
        c => {
          c.fillStyle = '#d99a1c';
          circle(c, 0, 0, 0.5);
          c.fill();
          c.fillStyle = '#ffd36b';
          circle(c, 0, 0, 0.35);
          c.fill();
        }
      );
  }

  /** The chosen cloud sails over a bed and rains there. */
  pour(from: Spot, to: Area, u: number, wet: () => void): void {
    const over = { x: to.x + to.w / 2, y: to.y + Math.min(4, to.h * 0.05) };
    const big = Math.max(u, to.w / 4.4);
    let done = false;
    this.add(0, 2.1, (c, t) => {
      const e = smooth(t / 0.55);
      if (t > 0.55 && !done) {
        done = true;
        wet();
      }
      const x = from.x + (over.x - from.x) * e;
      const y = from.y + (over.y - from.y) * e;
      const fade = Math.min(1, (2.1 - t) / 0.35);
      c.save();
      c.globalAlpha = fade;
      if (t > 0.5) {
        c.strokeStyle = 'rgba(214, 240, 255, 0.95)';
        c.lineWidth = 3;
        c.lineCap = 'round';
        c.beginPath();
        const high = to.h - 10;
        const n = Math.round(to.w / 6);
        for (let i = 0; i < n; i++) {
          const fall = (t - 0.5) * (1.5 + hash(i)) + hash(i + 5) - 1;
          if (fall < 0) continue;
          const dy = (fall % 1) * high;
          const dx = to.x + 6 + hash(i + 31) * (to.w - 12);
          c.moveTo(dx, over.y + dy);
          c.lineTo(dx - 1.5, over.y + dy + 13);
        }
        c.stroke();
      }
      c.translate(x, y);
      const s = (u + (big - u) * e) * (1 + Math.sin(t * 12) * 0.02);
      c.scale(s, s);
      cloud(c, t > 0.5 ? '#c3d4e2' : '#fffaf0');
      c.restore();
    });
  }

  draw(c: Ctx, w: number, h: number, dt: number): void {
    this.time += dt;
    const before = this.left;
    this.left = Math.max(0, this.left - dt);
    if (before > 0 && this.left < 1.2) this.bow = Math.max(this.bow, 6);
    this.strength = Math.max(
      0,
      Math.min(1, this.strength + (this.left > 0.8 ? dt : -dt) * 1.4)
    );
    this.bow = Math.max(0, this.bow - dt);
    if (this.strength > 0) this.rain(c, w, h);
    const ended: Job[] = [];
    this.jobs = this.jobs.filter(j => {
      j.t += dt;
      if (j.t < 0) return true;
      if (j.t < j.secs) {
        j.draw(c, j.t, j.t / j.secs);
        return true;
      }
      ended.push(j);
      return false;
    });
    for (const j of ended) j.end?.();
  }

  /** Whether a rainbow is to be seen; it belongs behind the garden. */
  get colourful(): boolean {
    return this.bow > 0;
  }
  rainbow(c: Ctx, w: number, horizon: number): void {
    const left = this.bow;
    const seen = Math.min(1, (6 - left) / 0.8, left / 1.2);
    if (seen <= 0) return;
    c.save();
    c.beginPath();
    c.rect(0, 0, w, horizon);
    c.clip();
    c.globalAlpha = 0.75 * seen;
    const wide = Math.min(w * 0.49, 420);
    const band = Math.max(5, horizon * 0.032);
    c.lineWidth = band + 0.5;
    ['#d8402f', '#f0832a', '#ffd36b', '#93c83e', '#3b8ea5', '#8b5fa3'].forEach(
      (tone, i) => {
        c.strokeStyle = tone;
        c.beginPath();
        c.ellipse(
          w / 2,
          horizon * 1.05,
          wide - i * band,
          horizon * 0.62 - i * band,
          0,
          Math.PI,
          Math.PI * (1 + smooth((6 - left) / 1.4))
        );
        c.stroke();
      }
    );
    c.restore();
  }

  private rain(c: Ctx, w: number, h: number): void {
    c.save();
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
      c.save();
      c.translate(w * cx + s * (1 - this.strength) * w * 0.5, -u * 0.35);
      c.scale(u, u);
      cloud(c, tone);
      c.restore();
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
    c.restore();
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

/** A basket about one unit wide, standing at 0, 0; `full` goes from 0 to 1. */
export function basket(c: Ctx, crop: string, full: number): void {
  c.strokeStyle = '#9a6231';
  c.lineWidth = 0.05;
  c.beginPath();
  c.ellipse(0, -0.36, 0.42, 0.46, 0, Math.PI, TAU);
  c.stroke();
  let i = 0;
  [5, 4, 3].forEach((k, row) => {
    for (let x = 0; x < k; x++, i++) {
      const q = full * 14 - i;
      if (q <= 0) continue;
      c.save();
      c.translate((x - (k - 1) / 2) * 0.19, -0.4 - row * 0.13);
      c.rotate((hash(i) - 0.5) * 1.1);
      const s = 0.3 * Math.min(1, q);
      c.scale(s, s);
      fruit(c, crop);
      c.restore();
    }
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
}
