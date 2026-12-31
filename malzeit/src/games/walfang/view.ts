/** Draws the voyage and never changes it. */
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
import { FLIGHT, type Item, type Voyage, type Whale } from './sim.ts';

const INK = '#3a1f3d';
interface Look {
  sky: [string, string];
  sea: [string, string];
  foam: string;
  land?: 'palms' | 'ice';
  stars?: boolean;
}
/** In the order of `SEAS`. */
const SEA: Look[] = [
  { sky: ['#8fd0e8', '#fdeecb'], sea: ['#3f9fb8', '#1d5f86'], foam: '#d9f2ef' },
  {
    sky: ['#ffb27a', '#ffe9a8'],
    sea: ['#2fb5a5', '#157a86'],
    foam: '#e3fbe9',
    land: 'palms'
  },
  {
    sky: ['#a9b8e6', '#f3e4f2'],
    sea: ['#6c93c4', '#39568f'],
    foam: '#f3f8ff',
    land: 'ice'
  },
  {
    sky: ['#1b2250', '#5a4f9c'],
    sea: ['#2f4a8f', '#182a5c'],
    foam: '#c9d4ff',
    stars: true
  },
  {
    sky: ['#ffc2d1', '#fff0d9'],
    sea: ['#ef8f8a', '#b9546f'],
    foam: '#ffe9e4',
    land: 'palms'
  },
  { sky: ['#f7c955', '#fff3c4'], sea: ['#d99a2b', '#a3661a'], foam: '#fff3c4' },
  { sky: ['#b9c4c9', '#eef1ee'], sea: ['#7f979f', '#4f666f'], foam: '#f4f8f8' },
  {
    sky: ['#4b1f2f', '#f07a3c'],
    sea: ['#8f2f38', '#571d2c'],
    foam: '#ffc39a',
    stars: true
  },
  {
    sky: ['#a8e6b0', '#f4fbd0'],
    sea: ['#3aa66b', '#1f6f4d'],
    foam: '#e6ffe9',
    land: 'palms'
  },
  {
    sky: ['#d9b8f0', '#ffe3f1'],
    sea: ['#c77fd0', '#8b4fa3'],
    foam: '#ffeefc',
    land: 'ice'
  },
  {
    sky: ['#16323a', '#4f8f86'],
    sea: ['#2c6a66', '#153c42'],
    foam: '#c8fff0',
    stars: true,
    land: 'ice'
  },
  {
    sky: ['#0d0b2b', '#7a3f9c'],
    sea: ['#4b2f8a', '#221650'],
    foam: '#e7d4ff',
    stars: true
  }
];

/** What a place on the picture belongs to. */
export type Spot = 'boat' | 'sea' | 0 | 1 | 2;

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  size: number;
  color: string;
  star: boolean;
}

function star(c: Ctx, x: number, y: number, r: number, turn: number): void {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = turn + (i * TAU) / 10;
    const q = i % 2 ? r * 0.45 : r;
    c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  c.closePath();
  c.fill();
}
const ease = (t: number): number => {
  const q = Math.max(0, Math.min(1, t));
  return q * q * (3 - 2 * q);
};

export class View {
  w = 1;
  h = 1;
  calm = false;
  /** Only a picture: no arrow and no time running out. */
  cover = false;
  /** Room taken by the buttons below. */
  bottom = 90;
  sea = 0;
  /** Whales that blow at the same time. */
  pod = 1;
  own: Item[] = [];
  barrels = 0;
  /** Ships of the fleet: way from 0 to 1, stage and color of the sails. */
  fleet: { way: number; stage: number; color: number }[] = [];
  private time = 0;
  /** 1 while the pier needs room for the shop. */
  private shop = 1;
  private bits: Bit[] = [];

  size(w: number, h: number): void {
    this.w = w;
    this.h = h;
  }
  /** Takes over the state at once, without gliding there. */
  jumpTo(v: Voyage): void {
    this.shop = v.phase === 'pier' ? 1 : 0;
    this.bits = [];
  }

  // --- Places ------------------------------------------------------------------

  /** One unit of the ship scene; the ship is four long. */
  private get u(): number {
    return Math.min(this.w / 8.5, this.h / 8);
  }
  private get shipX(): number {
    return this.w * (this.w < 600 ? 0.4 : 0.36);
  }
  private get line(): number {
    return this.h * (0.66 - 0.16 * this.shop);
  }
  /** Size of a whale beside the rowing boat. */
  private get s(): number {
    return Math.min(this.w * 0.28, this.h * 0.3);
  }
  private get front(): number {
    return this.h * (this.h < 560 ? 0.6 : 0.58);
  }
  place(i: number): { x: number; y: number } {
    const sway = this.calm ? 0 : Math.sin(this.time * 0.9 + i * 2.1);
    return {
      x:
        this.w * (0.18 + 0.32 * i) +
        sway * this.s * 0.05 * (1 + Math.min(2, this.sea)),
      y: this.front + Math.sin(this.time * 1.7 + i) * this.s * 0.03
    };
  }
  spot(v: Voyage, x: number, y: number): Spot {
    if (v.phase === 'hunt') {
      for (const i of [0, 1, 2] as const) {
        const p = this.place(i);
        if (
          Math.abs(x - p.x) < this.w * 0.155 &&
          y > p.y - this.s * 1.25 &&
          y < p.y + this.s * 0.25
        )
          return i;
      }
      return y > this.front ? 'boat' : 'sea';
    }
    // The boat, the harpooner and the ship: small fingers need large places.
    const on =
      Math.abs(x - this.shipX) < this.u * 2.5 &&
      y > this.line - this.u * 2.4 &&
      y < this.line + this.u * 1.6;
    return on ? 'boat' : 'sea';
  }

  // --- Decoration ----------------------------------------------------------------

  stars(i: number): void {
    const p = this.place(i);
    this.spray(p.x, p.y - this.s * 0.7, 16, ['#ffd36b', '#fff3c9'], true);
  }
  splash(i: number): void {
    const p = this.place(i);
    this.spray(p.x, p.y, 22, ['#fff', '#bfe9f2'], false);
  }
  private spray(
    x: number,
    y: number,
    n: number,
    colors: string[],
    stars: boolean
  ): void {
    if (this.calm) n /= 3;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI;
      const v = this.s * (0.01 + Math.random() * 0.03);
      this.bits.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: -Math.sin(a) * v * 1.4,
        life: 1,
        size: this.s * (0.03 + Math.random() * 0.05),
        color: colors[i % colors.length]!,
        star: stars
      });
    }
  }

  // --- Picture --------------------------------------------------------------------

  draw(c: Ctx, v: Voyage, dpr: number): void {
    this.time += 1 / 60;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.shop += ((v.phase === 'pier' ? 1 : 0) - this.shop) * 0.08;
    if (v.phase === 'hunt') this.hunt(c, v);
    else this.ship(c, v);
    // Jumping into the boat and coming back: the picture closes like an eye.
    const eye =
      v.phase === 'jump'
        ? ease(v.t / 40)
        : v.phase === 'hunt' && v.t < 25
          ? 1 - ease(v.t / 25)
          : 0;
    if (eye > 0) {
      const far = Math.hypot(this.w, this.h) / 2;
      c.fillStyle = '#1d3f5c';
      c.beginPath();
      c.rect(0, 0, this.w, this.h);
      c.arc(this.w / 2, this.h / 2, far * (1 - eye), 0, TAU, true);
      c.fill();
    }
    for (const b of this.bits) {
      b.x += b.vx;
      b.y += b.vy;
      b.vy += this.s * 0.001;
      b.life -= 0.018;
      if (b.life <= 0) continue;
      c.globalAlpha = Math.min(1, b.life * 2);
      c.fillStyle = b.color;
      if (b.star) star(c, b.x, b.y, b.size * 1.5, b.life * 5);
      else {
        circle(c, b.x, b.y, b.size);
        c.fill();
      }
    }
    c.globalAlpha = 1;
    this.bits = this.bits.filter(b => b.life > 0);
  }

  private sky(c: Ctx, line: number, x: number): void {
    const look = SEA[this.sea]!;
    const { w, h } = this;
    c.fillStyle = down(c, 0, line, ...look.sky);
    c.fillRect(0, 0, w, line + 2);
    if (look.stars) {
      c.fillStyle = '#fffaf0';
      for (let i = 0; i < 40; i++) {
        const r = 1 + hash(i + 80) * 1.6;
        circle(c, hash(i) * w, hash(i + 40) * line * 0.8, r);
        c.fill();
      }
    }
    c.fillStyle = '#fff6d8';
    circle(c, w * 0.8, line * 0.42, Math.min(w, h) * 0.075);
    c.fill();
    c.fillStyle = `rgba(255, 250, 240, ${look.stars ? 0.22 : 0.75})`;
    const wide = w + 260;
    for (let i = 0; i < 5; i++) {
      const cx =
        ((((hash(i) * wide - x * 9 - this.time * 4) % wide) + wide) % wide) -
        130;
      const cy = line * (0.2 + 0.5 * hash(i + 9));
      const r = 14 + 12 * hash(i + 20);
      for (const [dx, q] of [
        [-1.3, 0.7],
        [0, 1],
        [1.3, 0.75]
      ] as const) {
        circle(c, cx + dx * r, cy, r * q);
        c.fill();
      }
    }
    if (look.land === 'palms') this.island(c, line, x);
    if (look.land === 'ice') this.ice(c, line, x);
    for (const f of this.fleet) this.vessel(c, line, f);
    c.fillStyle = down(c, line, h, ...look.sea);
    c.fillRect(0, line, w, h - line);
  }
  /** A ship of the fleet far away: out to the right, laden back to the left. */
  private vessel(
    c: Ctx,
    line: number,
    { way, stage, color }: View['fleet'][0]
  ): void {
    const s = Math.min(this.u, this.h / 9) * (0.4 + stage * 0.035);
    const out = way < 0.5;
    const q = out ? way * 2 : 2 - way * 2;
    c.save();
    c.translate(this.w * (-0.08 + q * 1.16), line - s * 0.2);
    c.scale(out ? s : -s, s);
    // The upgrades can be seen: larger sails, a funnel, a hull of gold.
    if (stage >= 8) {
      c.fillStyle = INK;
      box(c, -1.02, -1.2, 0.3, 1.1, 0.05);
      c.fill();
      c.fillStyle = 'rgba(255, 250, 240, 0.8)';
      for (let i = 0; i < 3; i++) {
        circle(c, -0.9 - i * 0.4, -1.4 - i * 0.22, 0.18 + i * 0.07);
        c.fill();
      }
    }
    c.fillStyle = stage >= 10 ? '#ffc83d' : '#7a4527';
    poly(c, -1.1, -0.2, 1.3, -0.3, 0.9, 0.4, -0.9, 0.4);
    c.fill();
    const top = stage >= 3 ? 2.2 : 1.6;
    c.fillStyle = ['#fffaf0', '#ffd36b', '#93c83e', '#8a7fd0', '#d8402f'][
      color % 5
    ]!;
    poly(c, 0.05, -top, 1.05, -0.4, 0.05, -0.4);
    c.fill();
    poly(c, -0.08, -top * 0.85, -0.08, -0.4, -0.7, -0.4);
    c.fill();
    if (!out) {
      barrel(c, -0.5, -0.35, 0.4);
      barrel(c, 0.5, -0.35, 0.4);
    }
    c.restore();
  }
  private far(i: number, x: number): number {
    const wide = this.w + 400;
    return (((((i * wide) / 2 - x * 22) % wide) + wide) % wide) - 200;
  }
  private island(c: Ctx, line: number, x: number): void {
    const r = this.u;
    for (const i of [0, 1]) {
      const ix = this.far(i, x);
      c.fillStyle = '#efcf8a';
      oval(c, ix, line + r * 0.1, r * 1.5, r * 0.45);
      c.fill();
      c.strokeStyle = '#9a6a3c';
      c.lineWidth = r * 0.14;
      c.beginPath();
      c.moveTo(ix, line - r * 0.25);
      c.quadraticCurveTo(ix + r * 0.1, line - r, ix + r * 0.4, line - r * 1.5);
      c.stroke();
      c.fillStyle = '#4f7f2e';
      for (let k = 0; k < 5; k++) {
        const a = -Math.PI * (0.05 + k * 0.225);
        oval(
          c,
          ix + r * 0.4 + Math.cos(a) * r * 0.42,
          line - r * 1.5 + Math.sin(a) * r * 0.25,
          r * 0.48,
          r * 0.12,
          a
        );
        c.fill();
      }
    }
  }
  private ice(c: Ctx, line: number, x: number): void {
    const r = this.u;
    for (const i of [0, 1]) {
      const ix = this.far(i, x);
      c.fillStyle = '#fafdff';
      poly(
        c,
        ix - r * 1.4,
        line + 2,
        ix - r * 0.7,
        line - r * 1.1,
        ix - r * 0.2,
        line - r * 0.7,
        ix + r * 0.4,
        line - r * 1.6,
        ix + r * 1.5,
        line + 2
      );
      c.fill();
      c.fillStyle = '#cfe0f5';
      poly(
        c,
        ix + r * 0.4,
        line - r * 1.6,
        ix + r * 1.5,
        line + 2,
        ix + r * 0.5,
        line + 2
      );
      c.fill();
    }
  }
  /** A row of waves, drawn over what stands in the water. */
  private waves(c: Ctx, y: number, r: number, x: number, color: string): void {
    const { w, h } = this;
    const at = (this.calm ? 0 : this.time * r * 0.5) + x;
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(0, h);
    for (let px = 0; px <= w + 8; px += 8)
      c.lineTo(px, y + Math.sin((px + at) / r) * r * 0.16);
    c.lineTo(w + 8, h);
    c.closePath();
    c.fill();
  }

  // --- Ship and pier -----------------------------------------------------------------

  private ship(c: Ctx, v: Voyage): void {
    const { u, line, shipX, w, h } = this;
    const look = SEA[this.sea]!;
    this.sky(c, line, v.x);
    const pier = shipX - v.x * u;
    if (pier > -u * 3) this.pier(c, pier, line);
    if (v.phase === 'sight' || v.phase === 'lower' || v.phase === 'ready')
      this.blow(c, v);
    const rock = this.calm ? 0 : Math.sin(this.time * 1.3) * 0.025;
    c.save();
    c.translate(shipX, line + Math.sin(this.time * 1.6) * u * 0.05);
    c.rotate(rock);
    c.scale(u, u);
    if (!this.own.includes('ship')) c.globalAlpha = 0.28;
    this.hull(c, v);
    c.restore();
    c.globalAlpha = 1;
    this.waves(c, line + u * 0.42, u * 0.55, v.x * u, look.sea[0]!);
    if (this.own.includes('boat')) {
      const wet =
        v.phase === 'lower'
          ? ease(v.t / 60)
          : v.phase === 'ready' || v.phase === 'jump'
            ? 1
            : 0;
      const bx = shipX + u * 0.1;
      const by =
        line -
        u * 0.2 +
        wet * u * 1.05 +
        (wet === 1 ? Math.sin(this.time * 2) * u * 0.05 : 0);
      c.strokeStyle = '#e8d3a4';
      c.lineWidth = Math.max(1.5, u * 0.04);
      if (wet < 1)
        for (const s of [-0.75, 0.75]) {
          c.beginPath();
          c.moveTo(bx + s * u, line - u * 0.75);
          c.lineTo(bx + s * u, by);
          c.stroke();
        }
      if (wet > 0) {
        c.save();
        c.translate(bx, by - u * 0.4);
        this.sailor(c, u * 0.42, v.phase === 'ready' ? 'staunt' : 'froh');
        c.restore();
      }
      this.dinghy(c, bx, by, u);
      if (v.phase === 'jump') {
        const q = ease(v.t / 32);
        c.save();
        c.translate(
          shipX - u * 1.2 + q * u * 0.75,
          line - u * 1.2 + q * u * 1.45 - Math.sin(q * Math.PI) * u * 1.2
        );
        this.captain(c, u * 0.42);
        c.restore();
      }
    }
    this.waves(c, line + u * 1.15, u * 0.8, v.x * u * 1.3, look.sea[1]!);
    // Foam at the bow.
    if (Math.abs(v.speed) > 0.6) {
      c.fillStyle = look.foam;
      const s = Math.sign(v.speed);
      for (let i = 0; i < 6; i++) {
        const q = (this.time * 1.6 + i / 6) % 1;
        c.globalAlpha = 1 - q;
        circle(
          c,
          shipX + s * u * (2 - q * 1.2),
          line + u * (0.5 - Math.sin(q * Math.PI) * 0.35),
          u * 0.13
        );
        c.fill();
      }
      c.globalAlpha = 1;
    }
    if (!this.cover && (v.phase === 'ready' || v.phase === 'sight')) {
      // An arrow shows where to click.
      const ay =
        line +
        u * (v.phase === 'ready' ? -0.55 : -1.1) -
        Math.abs(Math.sin(this.time * 4)) * u * 0.25;
      c.fillStyle = '#ffd36b';
      c.strokeStyle = INK;
      c.lineWidth = 2;
      const ax = shipX + u * 0.1;
      poly(c, ax - u * 0.32, ay - u * 0.4, ax + u * 0.32, ay - u * 0.4, ax, ay);
      c.fill();
      c.stroke();
    }
    if (!this.cover && v.phase === 'sight') {
      // How long the whale still stays.
      const all = this.own.includes('scope') ? 24 : 15;
      const q = v.patience / 60 / all;
      const bw = Math.min(w * 0.6, 300);
      const y = Math.min(h - this.bottom - 24, line + u * 1.7);
      c.fillStyle = 'rgba(58, 31, 61, 0.45)';
      box(c, (w - bw) / 2, y, bw, 12, 6);
      c.fill();
      c.fillStyle = '#ffd36b';
      box(c, (w - bw) / 2, y, Math.max(12, bw * q), 12, 6);
      c.fill();
    }
  }

  private hull(c: Ctx, v: Voyage): void {
    const red = this.own.includes('sails');
    // Masts and sails, filled by the wind.
    const wind = 0.12 + Math.min(1, Math.abs(v.speed) / 4) * 0.2;
    c.fillStyle = '#8a5a34';
    for (const [x, top] of [
      [-0.85, -3.1],
      [0.65, -3.5]
    ] as const) {
      box(c, x - 0.06, top, 0.12, -top - 0.4, 0.05);
      c.fill();
    }
    const cloth = red ? '#d8402f' : '#fffaf0';
    const seam = red ? '#a92a1f' : '#e3d6bd';
    for (const [x, y, sw, sh] of [
      [-0.85, -2.9, 1.15, 0.72],
      [-0.85, -2.1, 1.35, 0.8],
      [0.65, -3.3, 1.25, 0.85],
      [0.65, -2.35, 1.5, 0.95]
    ] as const) {
      const l = x - sw / 2;
      c.fillStyle = cloth;
      c.beginPath();
      c.moveTo(l, y);
      c.lineTo(l + sw, y);
      c.quadraticCurveTo(l + sw + wind, y + sh / 2, l + sw, y + sh);
      c.quadraticCurveTo(x, y + sh - wind * 0.7, l, y + sh);
      c.quadraticCurveTo(l + wind, y + sh / 2, l, y);
      c.fill();
      c.strokeStyle = seam;
      c.lineWidth = 0.05;
      c.stroke();
    }
    c.fillStyle = '#d8402f';
    const flap = Math.sin(this.time * 5) * 0.06;
    poly(c, 0.65, -3.75, 1.25, -3.6 + flap, 0.65, -3.42);
    c.fill();
    // Captain at the wheel, harpooner at the bow.
    c.save();
    c.translate(-1.45, -1.12);
    if (v.phase !== 'jump') this.captain(c, 0.42);
    c.restore();
    const away =
      v.phase === 'lower' || v.phase === 'ready' || v.phase === 'jump';
    if (this.own.includes('harpooner') && !away) {
      c.save();
      c.translate(1.5, -1.05);
      this.sailor(c, 0.4, v.phase === 'sight' ? 'staunt' : 'froh');
      c.restore();
    }
    if (this.own.includes('nest')) {
      c.fillStyle = '#b8763a';
      box(c, 0.4, -3.62, 0.5, 0.26, 0.06);
      c.fill();
    }
    if (this.own.includes('lantern')) {
      c.fillStyle = 'rgba(255, 211, 107, 0.4)';
      circle(c, -2.15, -1.35, 0.34 + Math.sin(this.time * 3) * 0.03);
      c.fill();
      c.fillStyle = INK;
      box(c, -2.18, -1.25, 0.06, 0.4);
      c.fill();
      c.fillStyle = '#ffc83d';
      box(c, -2.27, -1.5, 0.24, 0.3, 0.06);
      c.fill();
    }
    // Barrels on deck.
    for (let i = 0; i < Math.min(6, Math.ceil(this.barrels / 4)); i++)
      barrel(c, -0.55 + i * 0.3, -0.72, 0.28);
    // Hull.
    c.fillStyle = '#7a4527';
    c.beginPath();
    c.moveTo(-2.1, -0.95);
    c.lineTo(-1.1, -0.85);
    c.lineTo(-0.95, -0.55);
    c.lineTo(1.2, -0.55);
    c.lineTo(2.45, -0.9);
    c.quadraticCurveTo(2.05, 0.5, 1.4, 0.7);
    c.lineTo(-1.6, 0.7);
    c.quadraticCurveTo(-2.05, 0.2, -2.1, -0.95);
    c.fill();
    c.strokeStyle = '#ffd36b';
    c.lineWidth = 0.09;
    c.beginPath();
    c.moveTo(-2.02, -0.38);
    c.quadraticCurveTo(0, -0.12, 2.2, -0.42);
    c.stroke();
    c.strokeStyle = '#8a5a34';
    c.lineWidth = 0.1;
    c.beginPath();
    c.moveTo(2.3, -0.8);
    c.lineTo(3.05, -1.2);
    c.stroke();
    if (this.own.includes('figure')) {
      c.fillStyle = '#ffc83d';
      oval(c, 2.5, -0.55, 0.36, 0.22, 0.5);
      c.fill();
      poly(c, 2.25, -0.65, 1.95, -0.95, 2.35, -0.95);
      c.fill();
      c.fillStyle = INK;
      circle(c, 2.62, -0.53, 0.04);
      c.fill();
    }
  }

  private pier(c: Ctx, x: number, line: number): void {
    const { u } = this;
    const end = x - u * 2.15;
    // The house of the oil merchant.
    c.fillStyle = '#c9b48c';
    box(c, end - u * 30, line - u * 0.1, u * 29, u * 1.5, u * 0.4);
    c.fill();
    c.fillStyle = '#fbeed6';
    c.fillRect(end - u * 3.6, line - u * 2.1, u * 1.9, u * 1.7);
    c.fillStyle = '#d8402f';
    poly(
      c,
      end - u * 3.85,
      line - u * 2.05,
      end - u * 2.65,
      line - u * 3.1,
      end - u * 1.45,
      line - u * 2.05
    );
    c.fill();
    c.fillStyle = '#ffd36b';
    box(c, end - u * 2.5, line - u * 1.7, u * 0.5, u * 0.5, u * 0.06);
    c.fill();
    // Planks and posts.
    c.fillStyle = '#6b4326';
    for (let i = 0; i < 5; i++)
      c.fillRect(end - u * (0.35 + i * 1.1), line - u * 0.4, u * 0.2, u * 2);
    c.fillStyle = '#a8713f';
    box(c, end - u * 30, line - u * 0.5, u * 30, u * 0.24, u * 0.05);
    c.fill();
    if (!this.own.includes('harpooner')) {
      c.save();
      c.translate(end - u * 0.75, line - u * 1);
      this.sailor(c, u * 0.4, 'froh');
      c.restore();
    }
    if (!this.own.includes('ship')) {
      c.save();
      c.translate(end - u * 1.65, line - u * 1);
      this.captain(c, u * 0.42);
      c.restore();
    }
  }

  /** A whale far away, blowing: this is what the captain looks for. */
  private blow(c: Ctx, v: Voyage): void {
    const { u, line, w } = this;
    // The others of the pod swim behind the first one.
    if (!v.moby)
      for (let i = this.pod - 1; i > 0; i--)
        this.spout(
          c,
          v,
          w * (0.84 + [0, 0.1, -0.09, 0.05, -0.04][i]!),
          line + u * 0.02,
          u * (0.46 - i * 0.03),
          i
        );
    this.spout(c, v, w * 0.84, line + u * 0.12, u * (v.moby ? 0.95 : 0.7), 0);
  }
  private spout(
    c: Ctx,
    v: Voyage,
    x: number,
    y: number,
    r: number,
    late: number
  ): void {
    c.fillStyle = v.moby ? '#fffaf0' : '#3b5a86';
    oval(c, x, y, r, r * 0.55);
    c.fill();
    const q = this.time * 1.1 + late * 0.3;
    c.fillStyle = '#fff';
    for (let i = 0; i < 14; i++) {
      const p = (q + i / 14) % 1;
      const s = i % 2 ? 1 : -1;
      c.globalAlpha = 1 - p * 0.7;
      circle(
        c,
        x + s * Math.sin(p * 2.6) * r * 0.55,
        y - r * 0.5 - Math.sin(p * Math.PI * 0.75) * r * 1.6,
        r * 0.13
      );
      c.fill();
    }
    c.globalAlpha = 1;
  }

  // --- Figures --------------------------------------------------------------------------

  private dinghy(c: Ctx, x: number, y: number, u: number): void {
    c.fillStyle = '#c98a4b';
    c.beginPath();
    c.moveTo(x - u * 1.05, y - u * 0.12);
    c.quadraticCurveTo(x, y + u * 0.08, x + u * 1.1, y - u * 0.2);
    c.quadraticCurveTo(x + u * 0.8, y + u * 0.42, x + u * 0.5, y + u * 0.42);
    c.lineTo(x - u * 0.6, y + u * 0.42);
    c.quadraticCurveTo(x - u * 0.95, y + u * 0.35, x - u * 1.05, y - u * 0.12);
    c.fill();
    c.strokeStyle = '#fffaf0';
    c.lineWidth = u * 0.07;
    c.stroke();
  }

  /** The harpooner, with a head of radius `r` at 0, 0. */
  private sailor(c: Ctx, r: number, face: Face): void {
    this.shirt(c, r, ['#fffaf0', '#d8402f']);
    c.fillStyle = '#e0a070';
    circle(c, 0, 0, r);
    c.fill();
    faceOf(c, r, face, this.time);
    c.fillStyle = '#4f7f2e';
    c.beginPath();
    c.arc(0, -r * 0.18, r * 1.02, Math.PI, TAU);
    c.fill();
    box(c, -r * 1.08, -r * 0.42, r * 2.16, r * 0.28, r * 0.12);
    c.fill();
    c.fillStyle = '#fffaf0';
    circle(c, 0, -r * 1.24, r * 0.2);
    c.fill();
  }
  private captain(c: Ctx, r: number): void {
    if (this.own.includes('parrot')) this.parrot(c, r);
    this.shirt(c, r, ['#2d3f6e', '#2d3f6e']);
    c.fillStyle = '#f3c9a0';
    circle(c, 0, 0, r);
    c.fill();
    // Beard first, so that the mouth stays visible.
    c.fillStyle = '#fbf3e4';
    c.beginPath();
    c.arc(0, r * 0.12, r * 1.04, Math.PI * 0.02, Math.PI * 0.98);
    c.quadraticCurveTo(0, r * 0.35, r * 1.03, r * 0.18);
    c.fill();
    faceOf(c, r, 'froh', this.time + 1);
    c.fillStyle = '#2d3f6e';
    box(c, -r * 0.95, -r * 1.12, r * 1.9, r * 0.62, r * 0.24);
    c.fill();
    c.fillStyle = INK;
    box(c, -r * 1.1, -r * 0.6, r * 2.2, r * 0.2, r * 0.1);
    c.fill();
    c.fillStyle = '#ffd36b';
    circle(c, 0, -r * 0.84, r * 0.17);
    c.fill();
  }
  private parrot(c: Ctx, r: number): void {
    const x = -r * 1.15;
    c.fillStyle = '#d8402f';
    oval(c, x, r * 0.35, r * 0.3, r * 0.52, 0.15);
    c.fill();
    circle(c, x + r * 0.05, -r * 0.2, r * 0.29);
    c.fill();
    c.fillStyle = '#3f9fb8';
    oval(c, x - r * 0.1, r * 0.45, r * 0.16, r * 0.38, 0.25);
    c.fill();
    c.fillStyle = '#ffc83d';
    poly(
      c,
      x - r * 0.18,
      -r * 0.3,
      x - r * 0.5,
      -r * 0.1,
      x - r * 0.18,
      -r * 0.05
    );
    c.fill();
    c.fillStyle = INK;
    circle(c, x - r * 0.03, -r * 0.26, r * 0.06);
    c.fill();
  }
  private shirt(c: Ctx, r: number, [a, b]: [string, string]): void {
    c.save();
    box(c, -r * 0.8, r * 0.7, r * 1.6, r * 1.3, r * 0.4);
    c.clip();
    c.fillStyle = a;
    c.fillRect(-r, r * 0.6, r * 2, r * 1.5);
    c.fillStyle = b;
    for (const y of [1, 1.4, 1.8]) c.fillRect(-r, r * y, r * 2, r * 0.18);
    c.restore();
  }

  // --- In the rowing boat -----------------------------------------------------------------

  private hunt(c: Ctx, v: Voyage): void {
    const { s, front, h, w } = this;
    const look = SEA[this.sea]!;
    this.sky(c, front - s * 0.35, v.x);
    if (v.moby) this.moby(c, v);
    v.whales.forEach((whale, i) => this.whale(c, v, whale, i));
    this.waves(c, front + s * 0.1, s * 0.3, 0, look.sea[0]!);
    if (v.harpoon === 'hit' && !v.moby) this.dizzy(c, v);
    this.waves(c, front + s * 0.42, s * 0.42, 40, look.sea[1]!);
    this.crew(c, v);
    // Which hits are done and which are still to come.
    const r = Math.min(11, w * 0.022);
    const y = h - 14 - r;
    for (let i = 0; i < v.rounds; i++) {
      const x = w / 2 + (i - (v.rounds - 1) / 2) * r * 3;
      c.fillStyle = i < v.round ? '#ffd36b' : 'rgba(255, 250, 240, 0.4)';
      star(c, x, y, r, -Math.PI / 2);
    }
  }

  private whale(c: Ctx, v: Voyage, whale: Whale, i: number): void {
    const { s } = this;
    if (whale.up < 0.02) return;
    const hit = v.harpoon === 'hit' && v.target === i;
    // A whale that was hit is drawn by `dizzy`, in front of the waves.
    if (hit && !v.moby) return;
    const p = this.place(i);
    const lift = (1 - ease(whale.up)) * s * 1.4;
    c.save();
    c.beginPath();
    c.rect(p.x - s, 0, s * 2, this.front + s * 0.2);
    c.clip();
    c.translate(p.x, p.y + lift);
    if (v.moby) this.fountain(c, whale.value, s, i !== 1);
    else {
      const wrong = v.harpoon === 'bounced' && v.target === i;
      this.body(c, s, wrong ? 'jubelt' : 'froh', whale.value, i);
      if (wrong) this.jet(c, s, v.ht);
    }
    c.restore();
  }
  /** A whale that looks out of the water, its number on the belly. */
  private body(
    c: Ctx,
    s: number,
    face: Face,
    value: number | null,
    i: number
  ): void {
    const dark = ['#3b5a86', '#4a6f96', '#345078'][i % 3]!;
    c.fillStyle = dark;
    for (const q of [-1, 1]) {
      oval(c, q * s * 0.52, -s * 0.12, s * 0.22, s * 0.1, q * 0.7);
      c.fill();
    }
    // The tail shows when the whale turns over.
    for (const q of [-1, 1]) {
      oval(c, q * s * 0.2, s * 0.62, s * 0.26, s * 0.1, q * 0.45);
      c.fill();
    }
    poly(
      c,
      -s * 0.36,
      s * 0.3,
      s * 0.36,
      s * 0.3,
      s * 0.07,
      s * 0.62,
      -s * 0.07,
      s * 0.62
    );
    c.fill();
    c.beginPath();
    c.moveTo(-s * 0.38, s * 0.36);
    c.quadraticCurveTo(-s * 0.48, s * 0.3, -s * 0.5, s * 0.1);
    c.bezierCurveTo(-s * 0.56, -s * 1.3, s * 0.56, -s * 1.3, s * 0.5, s * 0.1);
    c.quadraticCurveTo(s * 0.48, s * 0.3, s * 0.38, s * 0.36);
    c.closePath();
    c.fill();
    c.fillStyle = '#fffaf0';
    oval(c, 0, -s * 0.13, s * 0.4, s * 0.31);
    c.fill();
    c.save();
    c.translate(0, -s * 0.6);
    faceOf(c, s * 0.42, face, this.time + i);
    c.restore();
    if (value !== null) label(c, String(value), 0, -s * 0.14, s * 0.42, INK);
  }
  private jet(c: Ctx, s: number, t: number): void {
    c.fillStyle = '#e8faff';
    for (let i = 0; i < 16; i++) {
      const q = (t / 34 + i / 16) % 1;
      const side = i % 2 ? 1 : -1;
      circle(
        c,
        side * q * s * 0.4,
        -s * 0.95 - Math.sin(q * Math.PI) * s * 0.5,
        s * 0.055
      );
      c.fill();
    }
  }
  /** Sees stars, turns on its back and is gone with a blub. */
  private dizzy(c: Ctx, v: Voyage): void {
    const { s } = this;
    const p = this.place(v.target);
    const t = v.ht / 105;
    const over = ease((t - 0.4) / 0.25);
    const sink = ease((t - 0.7) / 0.3);
    c.save();
    c.beginPath();
    c.rect(p.x - s, 0, s * 2, this.front + s * 0.42);
    c.clip();
    c.save();
    c.translate(p.x, p.y - s * 0.3 + sink * s * 1.7);
    c.rotate(over * Math.PI);
    c.translate(0, s * 0.3);
    this.body(c, s, 'taumelt', over < 0.5 ? v.task!.result : null, v.target);
    c.restore();
    c.fillStyle = '#ffd36b';
    if (sink < 0.5)
      for (let i = 0; i < 5; i++) {
        const a = this.time * 4 + (i * TAU) / 5;
        star(
          c,
          p.x + Math.cos(a) * s * 0.5,
          p.y - s * 1.02 + Math.sin(a) * s * 0.13,
          s * 0.09,
          a
        );
      }
    c.restore();
    if (sink > 0.35) {
      label(c, 'Blubb!', p.x, p.y - s * 0.55 * sink, s * 0.3, '#fffaf0');
      c.strokeStyle = '#fffaf0';
      c.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const q = (sink + i * 0.25) % 1;
        circle(
          c,
          p.x + (hash(i) - 0.5) * s * 0.7,
          p.y + s * 0.15 - q * s * 0.4,
          s * 0.05 * (1 + hash(i + 5))
        );
        c.stroke();
      }
    }
  }

  /** The white whale carries his numbers on fountains. */
  private moby(c: Ctx, v: Voyage): void {
    const { s, front, w } = this;
    const last = v.round === v.rounds;
    const hit = v.harpoon === 'hit';
    const sink = last && hit ? ease((v.ht - 60) / 45) : 0;
    const rise = ease(v.t / 50);
    const r = s * 1.25;
    const shake = hit && !last ? Math.sin(v.ht * 0.6) * s * 0.03 : 0;
    c.save();
    c.translate(w / 2 + shake, front + s * 0.25 + (1 - rise + sink) * r);
    c.fillStyle = '#fffaf0';
    oval(c, 0, 0, r, r * 0.72);
    c.fill();
    c.strokeStyle = '#ddd0e0';
    c.lineWidth = s * 0.03;
    for (const [a, b] of [
      [-0.72, -0.2],
      [0.66, -0.26]
    ] as const) {
      c.beginPath();
      c.moveTo(a * r, b * r);
      c.lineTo((a + 0.12) * r, (b - 0.08) * r);
      c.stroke();
    }
    c.translate(0, -r * 0.38);
    faceOf(
      c,
      r * 0.42,
      last
        ? 'jubelt'
        : hit
          ? 'taumelt'
          : v.harpoon === 'flying'
            ? 'staunt'
            : 'froh',
      this.time
    );
    c.restore();
  }
  private fountain(c: Ctx, value: number, s: number, jet: boolean): void {
    c.fillStyle = 'rgba(232, 250, 255, 0.85)';
    c.beginPath();
    c.moveTo(-s * 0.1, s * 0.4);
    c.quadraticCurveTo(-s * 0.05, -s * 0.4, -s * 0.3, -s * 0.6);
    c.lineTo(s * 0.3, -s * 0.6);
    c.quadraticCurveTo(s * 0.05, -s * 0.4, s * 0.1, s * 0.4);
    // The middle one would hide his face.
    if (jet) c.fill();
    c.fillStyle = '#d3eefa';
    for (const [x, y, r] of [
      [-0.3, -0.8, 0.2],
      [0.3, -0.8, 0.2],
      [0, -0.88, 0.36]
    ] as const) {
      circle(c, x * s, y * s, r * s);
      c.fill();
    }
    label(c, String(value), 0, -s * 0.86, s * 0.4, INK);
  }

  /** Boat, harpooner from behind and the harpoon. */
  private crew(c: Ctx, v: Voyage): void {
    const { s, w, h } = this;
    const y = h - Math.min(this.bottom, h * 0.2);
    const r = Math.min(s * 0.36, (h - this.front) * 0.2);
    const x = w / 2;
    const bob = this.calm ? 0 : Math.sin(this.time * 2.2) * r * 0.08;
    const hx = x + r * 1.15;
    const hy = y - r * 1.7 + bob;
    const loaded = v.harpoon === 'loaded';
    if (v.target >= 0 && v.harpoon !== 'loaded') {
      const p = this.place(v.target);
      const to = { x: p.x, y: p.y - s * (v.moby ? 0.85 : 0.45) };
      const q = v.harpoon === 'flying' ? v.ht / FLIGHT : 1;
      let tx = hx + (to.x - hx) * q;
      let ty = hy + (to.y - hy) * q - Math.sin(q * Math.PI) * s * 0.35;
      let turn = Math.atan2(to.y - hy, to.x - hx);
      if (v.harpoon === 'bounced') {
        // Bounces off and falls into the water.
        const b = v.ht / 40;
        tx += b * s * 0.5;
        ty += (b * b * 2 - b * 1.5) * s;
        turn += b * 5;
      }
      if (v.harpoon === 'flying' || (v.harpoon === 'bounced' && v.ht < 45)) {
        c.strokeStyle = '#e8d3a4';
        c.lineWidth = Math.max(2, r * 0.07);
        c.beginPath();
        c.moveTo(hx, hy);
        c.quadraticCurveTo((hx + tx) / 2, Math.max(hy, ty) + r * 0.4, tx, ty);
        c.stroke();
        harpoon(c, tx, ty, r * (2.6 - q), turn);
      }
    }
    // The captain, who came along.
    c.save();
    c.translate(x - r * 1.5, y - r * 0.75 + bob);
    this.captain(c, r * 0.8);
    c.restore();
    // The harpooner, seen from behind.
    c.save();
    c.translate(x + r * 0.3, y - r * 1.2 + bob);
    this.shirt(c, r, ['#fffaf0', '#d8402f']);
    c.strokeStyle = '#e0a070';
    c.lineCap = 'round';
    c.lineWidth = r * 0.34;
    c.beginPath();
    c.moveTo(r * 0.6, r * 0.95);
    c.lineTo(r * 1.05, loaded ? -r * 0.35 : r * 0.7);
    c.stroke();
    c.fillStyle = '#e0a070';
    circle(c, 0, 0, r);
    c.fill();
    c.fillStyle = '#4f7f2e';
    c.beginPath();
    c.arc(0, -r * 0.1, r * 1.03, Math.PI * 0.95, Math.PI * 2.05);
    c.fill();
    box(c, -r * 1.08, -r * 0.18, r * 2.16, r * 0.32, r * 0.14);
    c.fill();
    c.fillStyle = '#fffaf0';
    circle(c, 0, -r * 1.2, r * 0.2);
    c.fill();
    c.restore();
    if (loaded) harpoon(c, hx + r * 0.2, hy - r * 0.4, r * 3, -Math.PI / 2.3);
    else if (v.harpoon === 'empty')
      harpoon(c, x - r * 0.2, y - r * 0.15 + bob, r * 3, -0.12);
    c.fillStyle = '#c98a4b';
    c.beginPath();
    c.moveTo(x - r * 3.4, y - r * 0.3 + bob);
    c.quadraticCurveTo(x, y + r * 0.3 + bob, x + r * 3.4, y - r * 0.3 + bob);
    c.quadraticCurveTo(x + r * 2.8, y + r * 1.5, x + r * 1.8, y + r * 1.6);
    c.lineTo(x - r * 1.8, y + r * 1.6);
    c.quadraticCurveTo(
      x - r * 2.8,
      y + r * 1.5,
      x - r * 3.4,
      y - r * 0.3 + bob
    );
    c.fill();
    c.strokeStyle = '#fffaf0';
    c.lineWidth = r * 0.16;
    c.beginPath();
    c.moveTo(x - r * 3.4, y - r * 0.3 + bob);
    c.quadraticCurveTo(x, y + r * 0.3 + bob, x + r * 3.4, y - r * 0.3 + bob);
    c.stroke();
  }
}

function harpoon(c: Ctx, x: number, y: number, len: number, a: number): void {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  c.scale(len, len);
  c.fillStyle = '#8a5a34';
  box(c, -0.7, -0.025, 0.72, 0.05, 0.02);
  c.fill();
  c.fillStyle = '#dfe6ee';
  c.strokeStyle = INK;
  c.lineWidth = 0.015;
  poly(c, 0.2, 0, 0, -0.085, 0.045, 0, 0, 0.085);
  c.fill();
  c.stroke();
  c.restore();
}

function barrel(c: Ctx, x: number, y: number, s: number): void {
  c.fillStyle = '#b8763a';
  box(c, x - s * 0.42, y - s * 0.5, s * 0.84, s, s * 0.22);
  c.fill();
  c.fillStyle = INK;
  for (const q of [-0.3, 0.2])
    c.fillRect(x - s * 0.44, y + s * q, s * 0.88, s * 0.1);
}
