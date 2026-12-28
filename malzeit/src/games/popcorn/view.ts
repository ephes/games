import { type Face, faceOf } from '../../core/face.ts';
import {
  box,
  circle,
  type Ctx,
  down,
  hash,
  label,
  oval,
  poly,
  TAU
} from '../../core/paint.ts';
import { type Climb, FLOOR, FLOORS, type Pad, RADIUS, WIDTH } from './sim.ts';

/** Colours of the sky by floor; in between they blend. */
const SKY: [number, string, string][] = [
  [0, '#ffd48f', '#ffeec9'],
  [4, '#ffd48f', '#ffeec9'],
  [5.2, '#f3a77e', '#ffd9a0'],
  [9, '#e88a86', '#fcc79a'],
  [10.5, '#8fcbe8', '#dff2f6'],
  [14, '#5f9fd6', '#bfe3f2'],
  [16, '#2b2f6e', '#6a5aa8'],
  [24, '#17163f', '#3a2f72']
];
export const ZONES = [
  { from: 0, name: 'Küche' },
  { from: 5, name: 'Über den Dächern' },
  { from: 10, name: 'In den Wolken' },
  { from: 15, name: 'Zwischen den Sternen' }
];
export const zoneOf = (floor: number): string =>
  ZONES.filter(z => floor >= z.from).at(-1)!.name;

function mix(a: string, b: string, t: number): string {
  const p = (s: string, i: number): number => parseInt(s.slice(i, i + 2), 16);
  return `rgb(${[1, 3, 5]
    .map(i => Math.round(p(a, i) + (p(b, i) - p(a, i)) * t))
    .join()})`;
}
function sky(floor: number): [string, string] {
  let i = 0;
  while (i < SKY.length - 2 && SKY[i + 1]![0] <= floor) i++;
  const a = SKY[i]!;
  const b = SKY[i + 1]!;
  const t = Math.min(1, Math.max(0, (floor - a[0]) / (b[0] - a[0])));
  return [mix(a[1], b[1], t), mix(a[2], b[2], t)];
}

export function popcorn(
  c: Ctx,
  r: number,
  face: Face,
  time: number,
  stretch: number
): void {
  c.save();
  c.scale(1 - stretch * 0.12, 1 + stretch * 0.14);
  const puffs = [
    [-0.62, -0.42, 0.52],
    [0.6, -0.46, 0.54],
    [-0.72, 0.28, 0.46],
    [0.72, 0.26, 0.47],
    [0, -0.72, 0.56],
    [-0.3, 0.55, 0.46],
    [0.34, 0.55, 0.45]
  ] as const;
  c.fillStyle = '#c98a2c';
  for (const [x, y, s] of puffs) {
    circle(c, x * r, y * r + r * 0.05, s * r + r * 0.1);
    c.fill();
  }
  c.fillStyle = '#fff8e4';
  for (const [x, y, s] of puffs) {
    circle(c, x * r, y * r, s * r);
    c.fill();
  }
  circle(c, 0, 0, r * 0.75);
  c.fill();
  c.fillStyle = 'rgba(255, 214, 120, 0.55)';
  for (const [x, y] of [
    [-0.75, -0.6],
    [0.8, -0.1],
    [0.1, -1.05]
  ] as const) {
    oval(c, x * r, y * r, r * 0.14, r * 0.09, 0.5);
    c.fill();
  }
  faceOf(c, r * 1.02, face, time);
  c.restore();
}

function caramel(c: Ctx, time: number): void {
  c.save();
  c.rotate(Math.sin(time * 2) * 0.25);
  c.fillStyle = '#d9822b';
  box(c, -0.27, -0.22, 0.54, 0.44, 0.12);
  c.fill();
  c.fillStyle = '#f7bd62';
  box(c, -0.2, -0.17, 0.32, 0.13, 0.06);
  c.fill();
  c.fillStyle = '#fff3c9';
  for (const s of [-1, 1]) {
    poly(c, s * 0.25, 0, s * 0.48, -0.19, s * 0.48, 0.19);
    c.fill();
  }
  c.restore();
}

function ground(c: Ctx, floor: number): void {
  const w = WIDTH + 40;
  if (floor >= FLOORS) {
    c.fillStyle = '#f4ecc9';
    c.beginPath();
    c.ellipse(0, 3.4, 8.5, 3.4, 0, 0, TAU);
    c.fill();
    c.fillStyle = '#ddd0a0';
    for (const [x, y, r] of [
      [-3, 1.2, 0.8],
      [2.4, 0.9, 0.55],
      [0, 2.4, 1.1],
      [4.6, 2, 0.7]
    ] as const) {
      oval(c, x, y, r, r * 0.4);
      c.fill();
    }
    return;
  }
  if (floor < 5) {
    c.fillStyle = down(c, 0, 0.7, '#d99a5b', '#a4632f');
    box(c, -w / 2, 0, w, 0.6);
    c.fill();
    c.fillStyle = 'rgba(80, 40, 20, 0.3)';
    box(c, -w / 2, 0.6, w, 0.16);
    c.fill();
  } else if (floor < 10) {
    c.fillStyle = '#b7472f';
    box(c, -w / 2, 0, w, 0.5);
    c.fill();
    c.fillStyle = '#d65f3f';
    for (let x = -w / 2; x < w / 2; x += 1) {
      c.beginPath();
      c.arc(x + 0.5, 0.42, 0.5, 0, Math.PI);
      c.fill();
    }
  } else if (floor < 15) {
    c.fillStyle = '#ffffff';
    for (let x = -26; x <= 26; x++) {
      circle(c, x * 1.15, 0.62, 0.62 + hash(x + floor) * 0.16);
      c.fill();
    }
    c.fillStyle = 'rgba(120, 170, 210, 0.25)';
    box(c, -w / 2, 0.95, w, 0.3, 0.15);
    c.fill();
  } else {
    // A ring of a planet.
    c.fillStyle = '#e8b4d2';
    box(c, -w / 2, 0, w, 0.24);
    c.fill();
    c.fillStyle = '#b583cf';
    box(c, -w / 2, 0.24, w, 0.18);
    c.fill();
    c.fillStyle = '#ffd98f';
    box(c, -w / 2, 0.46, w, 0.1);
    c.fill();
  }
  c.save();
  c.fillStyle = '#fffaf0';
  box(c, -1.35, 0.12, 2.7, 0.62, 0.31);
  c.fill();
  label(c, floor === 0 ? 'Start' : `Etage ${floor}`, 0, 0.42, 0.42, '#3a1f3d');
  c.restore();
}

function step(c: Ctx, p: Pad): void {
  const w = p.w;
  switch (p.kind) {
    case 'cloth': {
      const sag = p.dip * 0.22;
      const shape = (): void => {
        c.beginPath();
        c.moveTo(-w, 0);
        c.quadraticCurveTo(0, sag * 2, w, 0);
        c.lineTo(w, 0.44);
        c.quadraticCurveTo(0, 0.44 + sag * 2, -w, 0.44);
        c.closePath();
      };
      shape();
      c.fillStyle = '#fffaf0';
      c.fill();
      c.save();
      shape();
      c.clip();
      c.fillStyle = 'rgba(216, 64, 47, 0.75)';
      for (let i = 0; i < 6; i++)
        c.fillRect(-w + (i * 2 * w) / 6, -0.1, w / 6, 1.2);
      c.fillStyle = 'rgba(216, 64, 47, 0.45)';
      c.fillRect(-w, 0.15 + sag, w * 2, 0.14);
      c.restore();
      c.strokeStyle = '#d8402f';
      c.lineWidth = 0.07;
      shape();
      c.stroke();
      break;
    }
    case 'spoon':
      c.translate(0, p.dip * 0.14);
      c.fillStyle = down(c, 0, 0.42, '#efc084', '#a8703a');
      box(c, -w, 0, w * 1.4, 0.24, 0.12);
      c.fill();
      oval(c, w * 0.62, 0.17, w * 0.5, 0.24);
      c.fill();
      c.fillStyle = 'rgba(110, 62, 24, 0.35)';
      oval(c, w * 0.62, 0.12, w * 0.36, 0.11);
      c.fill();
      break;
    case 'chip':
      c.lineWidth = 0.06;
      for (const s of p.broken ? [-1, 1] : [0]) {
        c.save();
        if (s) {
          c.translate(s * p.broken * 1.3, p.broken ** 2 * 11);
          c.rotate(s * p.broken * 3);
        }
        c.fillStyle = '#ffcf4a';
        c.strokeStyle = '#d99a1c';
        c.beginPath();
        const from = s > 0 ? 0 : -w;
        const to = s < 0 ? 0 : w;
        c.moveTo(from, 0.04);
        c.quadraticCurveTo((from + to) / 2, 0.22, to, 0.04);
        c.lineTo(to, 0.24);
        c.quadraticCurveTo((from + to) / 2, 0.44, from, 0.24);
        c.closePath();
        c.fill();
        c.stroke();
        c.restore();
      }
      break;
    case 'pudding': {
      const s = 1 - p.dip * 0.35;
      c.translate(0, 0.95);
      c.scale(1 + p.dip * 0.16, s);
      c.fillStyle = down(c, -0.95, 0, '#fff3c4', '#f1cf83');
      c.beginPath();
      c.moveTo(-w, 0);
      c.quadraticCurveTo(-w * 0.86, -0.92, -w * 0.62, -0.95);
      c.lineTo(w * 0.62, -0.95);
      c.quadraticCurveTo(w * 0.86, -0.92, w, 0);
      c.fill();
      c.fillStyle = '#b5532a';
      c.beginPath();
      c.moveTo(-w * 0.66, -0.95);
      c.lineTo(w * 0.66, -0.95);
      c.quadraticCurveTo(w * 0.86, -0.7, w * 0.62, -0.5);
      c.quadraticCurveTo(w * 0.45, -0.75, w * 0.25, -0.62);
      c.quadraticCurveTo(0, -0.2, -w * 0.2, -0.64);
      c.quadraticCurveTo(-w * 0.45, -0.75, -w * 0.62, -0.42);
      c.quadraticCurveTo(-w * 0.86, -0.7, -w * 0.66, -0.95);
      c.fill();
      break;
    }
    case 'plate': {
      const paint = (): void => {
        c.fillStyle = '#d9cdbb';
        oval(c, 0, 0.17, w, 0.22);
        c.fill();
        c.fillStyle = '#fffaf0';
        oval(c, 0, 0.09, w, 0.2);
        c.fill();
        c.strokeStyle = '#2f7f93';
        c.lineWidth = 0.08;
        oval(c, 0, 0.09, w * 0.9, 0.15);
        c.stroke();
      };
      if (p.broken) {
        for (const s of [-1, 1]) {
          c.save();
          c.translate(s * p.broken * 1.6, p.broken ** 2 * 12);
          c.rotate(s * p.broken * 2.4);
          c.beginPath();
          c.rect(s < 0 ? -w : 0, -0.5, w, 1.2);
          c.clip();
          paint();
          c.restore();
        }
        break;
      }
      c.translate(0, p.dip * 0.16);
      if (p.answer !== undefined) {
        c.fillStyle = '#3a1f3d';
        for (const s of [-0.5, 0.5]) c.fillRect(s - 0.03, 0.2, 0.06, 0.35);
        c.fillStyle = '#fffaf0';
        box(c, -1.02, 0.45, 2.04, 1.3, 0.28);
        c.fill();
        c.strokeStyle = '#2f7f93';
        c.lineWidth = 0.1;
        c.stroke();
        label(c, String(p.answer), 0, 1.09, 1.12, '#3a1f3d');
      }
      paint();
    }
  }
}

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

export class View {
  private w = 1;
  private h = 1;
  private u = 1;
  /** Height at the lower edge of the picture. */
  private low = -3;
  private bits: Bit[] = [];
  private time = 0;
  private mood: { face: Face; until: number } = { face: 'froh', until: 0 };
  calm = false;
  zoom = 1;
  /** Whether the way so far is shown at the side. */
  scale = true;

  size(w: number, h: number): void {
    this.w = w;
    this.h = h;
    // At least as much height as one bounce and the plates above need.
    this.u = Math.min(w / (WIDTH + 0.4), h / 10.5) * this.zoom;
  }
  /** Column of the world under a place on the screen, from 0 to 1. */
  column(x: number): number {
    return (x * this.w - this.w / 2) / this.u + WIDTH / 2;
  }
  jumpTo(c: Climb, below = 3): void {
    this.low = c.y - below;
  }
  feel(face: Face, secs: number): void {
    this.mood = { face, until: this.time + secs };
  }
  burst(x: number, y: number, colors: string[], n: number): void {
    for (let i = 0; i < n; i++)
      this.bits.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 9,
        vy: Math.random() * 9 + 1,
        life: 1,
        color: colors[i % colors.length]!
      });
  }

  draw(c: Ctx, climb: Climb, dpr: number): void {
    this.time += 1 / 60;
    const u = this.u;
    const tall = this.h / u;
    // Keeps the popcorn in the lower part, and the ground it can fall to.
    const base = Math.min(climb.floor, FLOORS) * FLOOR;
    const want = Math.max(
      climb.y - tall * 0.5,
      Math.min(base - 2.2, climb.y - tall * 0.28)
    );
    this.low += (want - this.low) * 0.09;
    const y = (v: number): number => this.h - (v - this.low) * u;
    const cx = this.w / 2;
    const floor = (this.low + tall / 2) / FLOOR;

    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const [top, bottom] = sky(floor);
    c.fillStyle = down(c, 0, this.h, top, bottom);
    c.fillRect(0, 0, this.w, this.h);
    this.scenery(c);

    const put = (x: number, v: number, paint: () => void): void => {
      const py = y(v);
      if (py < -4 * u || py > this.h + 6 * u) return;
      c.save();
      c.translate(cx + (x - WIDTH / 2) * u, py);
      c.scale(u, u);
      paint();
      c.restore();
    };
    for (const p of climb.pads)
      if (p.kind === 'ground')
        put(WIDTH / 2, p.y, () => ground(c, Math.round(p.y / FLOOR)));
    for (const p of climb.pads)
      if (p.kind !== 'ground') put(climb.at(p), p.y, () => step(c, p));
    for (const s of climb.candy)
      if (!s.gone) put(s.x, s.y, () => caramel(c, this.time + s.x));

    const face: Face =
      this.mood.until > this.time
        ? this.mood.face
        : climb.vy > 16
          ? 'jubelt'
          : climb.vy < -11
            ? 'staunt'
            : 'froh';
    put(climb.x, climb.y + RADIUS, () => {
      c.rotate(climb.vx * 0.025);
      popcorn(
        c,
        RADIUS * 0.92,
        face,
        this.time,
        Math.max(-1, Math.min(1, climb.vy / 14))
      );
    });

    this.bits = this.bits.filter(b => b.life > 0);
    for (const b of this.bits) {
      b.x += b.vx / 60;
      b.y += b.vy / 60;
      b.vy -= 14 / 60;
      b.life -= 0.018;
      put(b.x, b.y, () => {
        c.globalAlpha = Math.max(0, Math.min(1, b.life * 2));
        c.fillStyle = b.color;
        circle(c, 0, 0, 0.13);
        c.fill();
      });
    }
    if (this.scale) this.progress(c, climb);
  }

  /** Slim scale at the side, from the pot to the moon. */
  private progress(c: Ctx, climb: Climb): void {
    const x = this.w - 16;
    const y0 = this.h - 26;
    const y1 = Math.min(150, this.h * 0.3);
    c.fillStyle = 'rgba(255, 250, 240, 0.6)';
    box(c, x - 3, y1, 6, y0 - y1, 3);
    c.fill();
    const t = Math.min(1, climb.y / (FLOORS * FLOOR));
    c.fillStyle = '#d8402f';
    box(c, x - 3, y0 - (y0 - y1) * t, 6, (y0 - y1) * t, 3);
    c.fill();
    c.fillStyle = '#fff3b8';
    circle(c, x, y1 - 6, 9);
    c.fill();
    c.fillStyle = '#fff8e4';
    circle(c, x, y0 - (y0 - y1) * t, 7);
    c.fill();
  }

  private scenery(c: Ctx): void {
    const u = this.u;
    const deep = this.low * 0.55;
    // Things far behind move more slowly than the steps.
    const far = (v: number): number => this.h - (v - deep) * u;
    const cols = Math.ceil(this.w / (u * 5)) + 1;
    const slot = 4.6;
    const first = Math.floor(deep / slot) - 1;
    for (let r = first; r < first + this.h / u / slot + 3; r++) {
      // Which floor of the real world this part of the background belongs to.
      const floor = (r * slot) / 0.55 / FLOOR;
      for (let k = 0; k < cols; k++) {
        const n = r * 31 + k * 7;
        const px = (k + 0.2 + hash(n) * 0.5) * u * 5 - u * 1.5;
        const py = far(r * slot + hash(n + 3) * 2);
        c.save();
        c.translate(px, py);
        c.scale(u, u);
        if (r < 0) {
          c.restore();
          continue;
        }
        if (floor < 5) shelf(c, n);
        else if (floor < 10) {
          if (hash(n + 5) < 0.5) roof(c, n);
        } else if (floor < 15) {
          if (hash(n + 5) < 0.75) cloud(c, n);
        } else space(c, n, this.calm ? 0 : this.time);
        c.restore();
      }
    }
  }
}

function shelf(c: Ctx, n: number): void {
  c.globalAlpha = 0.38;
  c.fillStyle = '#c08848';
  box(c, 0, 0, 3.6, 0.18, 0.06);
  c.fill();
  for (let i = 0; i < 4; i++) {
    const k = hash(n + i * 5);
    const h = 0.6 + k * 0.7;
    c.fillStyle = ['#d8402f', '#5d8a3a', '#fffaf0', '#8fc4cf', '#f2b6a0'][
      Math.floor(k * 5)
    ]!;
    box(c, 0.2 + i * 0.85, -h, 0.6, h, 0.12);
    c.fill();
    c.fillStyle = 'rgba(58, 31, 61, 0.35)';
    box(c, 0.25 + i * 0.85, -h - 0.12, 0.5, 0.16, 0.05);
    c.fill();
  }
}
function roof(c: Ctx, n: number): void {
  c.globalAlpha = 0.5;
  const w = 2.4 + hash(n) * 1.4;
  c.fillStyle = '#f8dcb8';
  box(c, 0, -1.6, w, 1.6);
  c.fill();
  c.fillStyle = '#a53e33';
  poly(c, -0.3, -1.5, w / 2, -2.9, w + 0.3, -1.5);
  c.fill();
  c.fillStyle = '#ffe58c';
  for (let i = 0; i < 2; i++) {
    box(c, 0.35 + i * (w - 1.3), -1.15, 0.6, 0.75, 0.08);
    c.fill();
  }
  c.fillStyle = 'rgba(255, 255, 255, 0.5)';
  oval(c, w / 2, 0.08, w * 0.75, 0.4);
  c.fill();
}
function cloud(c: Ctx, n: number): void {
  c.globalAlpha = 0.6;
  c.fillStyle = '#ffffff';
  const s = 0.6 + hash(n + 8) * 0.7;
  for (const [x, r] of [
    [0, 0.6],
    [0.8, 0.9],
    [1.7, 0.75],
    [2.4, 0.5]
  ] as const) {
    circle(c, x * s, -r * s * 0.4, r * s);
    c.fill();
  }
}
function space(c: Ctx, n: number, time: number): void {
  for (let i = 0; i < 6; i++) {
    c.globalAlpha = 0.55 + Math.sin(time * 2 + n + i * 2) * 0.35;
    c.fillStyle = '#fff6cf';
    circle(
      c,
      hash(n + i * 11) * 5,
      hash(n + i * 17) * -4.4,
      0.04 + hash(i + n) * 0.06
    );
    c.fill();
  }
  if (hash(n + 21) > 0.24) return;
  c.globalAlpha = 0.85;
  const col = ['#f2a65a', '#9fd0c4', '#e58fb0'][Math.floor(hash(n + 2) * 3)]!;
  c.fillStyle = col;
  circle(c, 1.4, -1.5, 0.75);
  c.fill();
  c.strokeStyle = '#ffe9b8';
  c.lineWidth = 0.12;
  c.beginPath();
  c.ellipse(1.4, -1.5, 1.25, 0.3, -0.3, -0.15, Math.PI + 0.15);
  c.stroke();
}
