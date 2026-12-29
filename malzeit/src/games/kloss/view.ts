import {
  box,
  circle,
  type Ctx,
  down,
  hash,
  oval,
  poly,
  TAU
} from '../../core/paint.ts';
import {
  CAKE,
  hurts,
  type Item,
  LANE,
  PLATES,
  RAMP,
  type Run,
  VIEW
} from './sim.ts';
import type { Face } from '../../core/face.ts';
import type { Skin } from './skins.ts';
import * as t from './things.ts';

interface Theme {
  name: string;
  wall: [string, string];
  /** Light coming through the window. */
  sky: [string, string];
  wood: [string, string];
  check: string;
  fog: string;
  rim: string;
  night: boolean;
}
export const THEMES: Theme[] = [
  {
    name: 'Frühstückstisch',
    wall: ['#ffe8b8', '#ffd48f'],
    sky: ['#bfe6f2', '#fdf6d8'],
    wood: ['#d99a5b', '#b97438'],
    check: '216, 64, 47',
    fog: '#ffdca2',
    rim: '#2f7f93',
    night: false
  },
  {
    name: 'Gartentisch',
    wall: ['#a9dcec', '#dff3dc'],
    sky: ['#fff7d0', '#ffffff'],
    wood: ['#a8b98a', '#7d9563'],
    check: '63, 128, 72',
    fog: '#d3edd6',
    rim: '#d8402f',
    night: false
  },
  {
    name: 'Kaffeetafel',
    wall: ['#f6c3c0', '#f9e0cf'],
    sky: ['#ffd9a8', '#ffc0a0'],
    wood: ['#a9654a', '#83432f'],
    check: '134, 74, 140',
    fog: '#f7d3c6',
    rim: '#b8467c',
    night: false
  },
  {
    name: 'Mitternachtsimbiss',
    wall: ['#2b2350', '#4a3468'],
    sky: ['#1a2a5c', '#4a5c9c'],
    wood: ['#6f4a5e', '#4b2f49'],
    check: '94, 120, 200',
    fog: '#48346a',
    rim: '#e0a526',
    night: true
  }
];

/** Distance of the camera, near by and behind a giant. */
const BACK = 5.6;
const FAR = 9.2;
/** How much of that an upright screen has no need for: there, a giant fills
 * half the width and still shows both lanes beside it. */
const NEARER = 2.2;
/** Held sideways there is little height: while a task is open, the camera backs
 * off and rises for a grown dumpling, so that it can jump below the plates. */
const WIDER = 2.2;
const HIGHER = 1.4;
/** Nearer than this the plates are read already, or it is too late. */
const READ = 22;
/** How much higher it looks down on a giant, to see what lies ahead. */
const HIGH = 2.6;
/** Radius of the dumpling after 0, 1 and 2 right answers, and as a giant. */
const SIZES = [0.62, 0.87, 1.14, 2] as const;
/** Crust, crumb and icing of the cakes. */
const CAKES = [
  ['#8a5230', '#b9774a', '#f2a0b4'],
  ['#c98a45', '#f2cf8a', '#fff3dc'],
  ['#5f3524', '#8b5638', '#8fc4cf'],
  ['#b5653a', '#e39a5c', '#c8dd8a']
] as const;
/** Two cakes next to each other never look alike. */
const flavour = (i: Item): number => (i.look % 2) * 2 + (i.ramp ? 1 : 0);
/** What splashes when a giant breaks through the end of a table, per look. */
const FILLING = [
  ['#fffaf0', '#f2a0b4', '#d8402f', '#b9774a', '#ffd36b'],
  ['#e8413a', '#8fc45a', '#3a1f3d', '#f4f3cf', '#3a1f3d'],
  ['#f2a0b4', '#fffaf0', '#d8402f', '#8b5638', '#ffd36b'],
  ['#ffd766', '#fff3c4', '#e0a526', '#fffaf0', '#d99c22']
] as const;
/** Bars that sound, from low to high. */
const BARS: Record<number, [string, string]> = {
  0: ['#e8504a', '#a32b33'],
  2: ['#f7a823', '#b86f0c'],
  4: ['#7cb93c', '#48801f'],
  7: ['#4fa6bd', '#2b6f85']
};
/** Length of a slice of cake. */
const SLICE = 1.6;

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  turn: number;
  /** Follows gravity, or drifts up like steam. */
  steam: boolean;
}
interface Flying {
  item: Item;
  x: number;
  y: number;
  /** In front of the dumpling. */
  ahead: number;
  vx: number;
  vy: number;
  vz: number;
  turn: number;
  size: number;
}

/** Around a plate this much more counts as touched: fingers are thick. */
const REACH = 1.6;
/** Radius of a plate as it is drawn. */
const PLATE = 0.93;
/** The place to touch for a jump, in parts of the picture. */
const jumps = (x: number, y: number): boolean =>
  x > 0.36 && x < 0.64 && y > 0.45;

export class View {
  private w = 1;
  private h = 1;
  private f = 1;
  private hy = 1;
  /** Height of the camera; higher on upright screens. */
  private cam = 3.5;
  /** 0 for a screen held sideways, 1 for a phone held upright. */
  private tall = 1;
  private wallpaper: HTMLCanvasElement | null = null;
  private wallpaperFor = '';
  private bits: Bit[] = [];
  private flying: Flying[] = [];
  private shake = 0;
  private cheer = 0;
  private squeeze = 0;
  private roll = 0;
  private time = 0;
  private lastDist = 0;
  /** How much cocoa sticks to the dumpling, fading to 0. */
  private coat = 0;
  /** Look of the table that was left last. */
  private left = 0;
  /** Plates already passed, with the one that was right. */
  private passed: {
    z: number;
    answers: number[];
    right: number;
    took: number;
  }[] = [];
  /** Where the plates of the open task are in the picture. */
  private plates: { x: number; y: number; r: number }[] = [];
  /** Where the dumpling is in the picture. */
  private ball = { x: 0, y: 0, r: 0 };
  /** How much of a jump is drawn while there are numbers to read above. */
  private leap = 1;
  /** 1 right after a change of the setting, fading to 0. */
  private fade = 0;
  private back = BACK;
  private lift = 0;
  /** Radius of the dumpling, and how fast it is growing. */
  private r: number = SIZES[0];
  private grow = 0;
  /** Seconds since the last bounce off a jelly. */
  private sprung = 9;
  calm = false;
  skin: Skin;

  constructor(skin: Skin) {
    this.skin = skin;
  }

  /** `head` is what the task covers at the upper edge. */
  size(w: number, h: number, head: number): void {
    this.w = w;
    this.h = h;
    this.f = Math.min(w * 0.9, h * 0.86);
    const tall = Math.min(1, Math.max(0, (h / w - 0.9) / 0.9));
    this.tall = tall;
    this.cam = 3.5 + tall * 1.7;
    // Far plates reach a little above the horizon and stay clear of the task.
    this.hy = Math.max(
      h * (0.27 + tall * 0.03),
      Math.min(h * 0.37, head + this.f * 0.08 + 4)
    );
    this.wallpaper = null;
  }

  /** Winding of the table at a distance of `d` in front of the camera. */
  private curve(d: number): number {
    const a =
      Math.sin(this.lastDist / 170) + Math.sin(this.lastDist / 71) * 0.4;
    return a * d * d * 0.0034;
  }

  private at(x: number, d: number, camX: number): [number, number, number] {
    const s = this.f / d;
    return [
      this.w / 2 + (x + this.curve(d) - camX) * s,
      this.hy +
        // The table falls away in the distance.
        (this.cam + this.lift + (this.cam / 5200) * d * d) * s,
      s
    ];
  }

  /**
   * Height in the picture of something `y` above the table. A large dumpling
   * would jump right in front of the numbers on the plates, above all on a
   * phone held sideways, so it stays lower there.
   */
  private high(run: Run, y: number): number {
    return run.floor + (y - run.floor) * this.leap;
  }

  /** The part of the highest jump that fits below the plates, sprig and all. */
  private room(run: Run): number {
    if (!run.gate || run.giant) return 1;
    const ahead = Math.min(PLATES, Math.max(READ, run.gate.z - run.dist));
    const plates = this.at(0, this.back + ahead, 0)[1];
    const [, foot, s] = this.at(0, this.back, 0);
    const free = (foot - plates) / s - 2.5 * this.r;
    return Math.min(1, Math.max(0.2, free / run.peak));
  }

  /** For a new run: nothing of the last one stays in the picture. */
  reset(run: Run): void {
    this.bits = [];
    this.flying = [];
    this.passed = [];
    this.fade = this.shake = this.cheer = this.coat = this.grow = 0;
    this.sprung = 9;
    this.leap = 1;
    this.r = SIZES[Math.min(run.size, 2)]!;
    this.lastDist = run.dist;
  }

  // --- Reactions -----------------------------------------------------------------

  burst(run: Run, x: number, y: number, colors: string[], n: number): void {
    const [px, py, s] = this.at(x, this.back, run.x * 0.55);
    for (let i = 0; i < n; i++)
      this.bits.push({
        x: px,
        y: py - (y + 0.6) * s,
        vx: (Math.random() - 0.5) * s * 0.16,
        vy: -Math.random() * s * 0.15 - s * 0.03,
        size: s * (0.05 + Math.random() * 0.08),
        color: colors[i % colors.length]!,
        life: 1,
        turn: Math.random() * TAU,
        steam: false
      });
  }

  right(run: Run, streak: number, answers: number[], right: number): void {
    this.cheer = 1;
    this.passed.push({ z: run.dist, answers, right, took: run.lane + 1 });
    this.burst(
      run,
      run.x,
      0.5,
      ['#ffd36b', '#93c83e', '#d8402f', '#fffaf0'],
      16 + Math.min(streak, 8) * 4
    );
  }
  wrong(run: Run, answers: number[], right: number): void {
    this.passed.push({ z: run.dist, answers, right, took: run.lane + 1 });
    if (!this.calm) this.shake = 0.6;
  }
  hit(run: Run, item: Item): void {
    if (!this.calm) this.shake = 1;
    const pieces = run.items.filter(
      i => i.z === item.z && i.kind === item.kind
    );
    for (const p of pieces.length ? pieces : [item])
      this.flying.push({
        item: p,
        x: p.lane * LANE,
        y: 0,
        ahead: 0.6,
        vx: (p.lane || (Math.random() < 0.5 ? -1 : 1)) * 0.13,
        vy: 0.27,
        vz: 0,
        turn: 0,
        size: 1
      });
  }
  /** Knocked over by a giant. A tower falls into its cups. */
  smash(run: Run, item: Item): void {
    if (!this.calm) this.shake = Math.max(this.shake, 0.45);
    const x = item.lane * LANE;
    const n = item.kind === 'tower' ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const away = x - run.x || (Math.random() - 0.5) * 2;
      this.flying.push({
        item: n > 1 ? { ...item, kind: 'block', look: 2 + 3 * i } : item,
        x,
        y: i * 0.7,
        ahead: 1.4,
        // To the sides, so that the way ahead stays in sight.
        vx: Math.sign(away) * (0.14 + Math.random() * 0.16),
        vy: 0.14 + Math.random() * 0.14,
        vz: 0.02 + Math.random() * 0.08,
        turn: 0,
        size: n > 1 ? 0.6 : 1
      });
    }
    const spill =
      item.kind === 'jelly'
        ? ['#e8335a', '#ff9aa8']
        : item.kind === 'low'
          ? ['#9ccc5a', '#f0b65e', '#ffe3a6']
          : ['#6b3a22', '#fffaf0', '#8fc4cf', '#f2b6a0'];
    this.burst(run, x, 0.8, spill, 5);
    if (this.flying.length > 45) this.flying.splice(0, this.flying.length - 45);
  }
  /** Is this place of the picture on the dumpling itself? */
  touched(x: number, y: number): boolean {
    // Not at its edge: beside a giant there is little room left to steer.
    return (
      Math.hypot(this.ball.x - x, this.ball.y - y) <
      this.ball.r * (this.ball.r > this.w * 0.2 ? 0.55 : 0.8)
    );
  }
  /** Number of the plate at this place of the picture, or -1. */
  plateAt(x: number, y: number): number {
    if (this.touched(x, y)) return -1;
    // Fingers often land a little below what they mean.
    const far = this.plates.map(
      p => Math.hypot(p.x - x, (p.y - y) / (y > p.y ? 1.7 : 1)) / p.r
    );
    const best = far.indexOf(Math.min(...far));
    if (best < 0 || far[best]! >= 1) return -1;
    // The middle of the picture is for jumping, also when a plate gets there.
    // Only a touch right on the plate means its number.
    const p = this.plates[best]!;
    const on = Math.hypot(p.x - x, p.y - y) * REACH < p.r * PLATE;
    return on || !jumps(x / this.w, y / this.h) ? best : -1;
  }
  bounce(): void {
    this.sprung = 0;
  }
  /** A meringue in crumbs. */
  crumbs(run: Run): void {
    this.burst(run, run.x, 0.1, ['#fffaf0', '#ffe0e6', '#ecd9bd'], 7);
  }
  splash(run: Run): void {
    this.coat = 1;
    this.burst(run, run.x, 0.2, ['#7a4a2b', '#a8683c', '#d9a679'], 18);
  }
  /** A golden pot flies off in front of the giant. */
  pot(run: Run, item: Item): void {
    this.smash(run, item);
    this.burst(run, item.lane * LANE, 1, ['#ffcf3f', '#fff0a0', '#ffffff'], 20);
  }
  stomp(): void {
    this.squeeze = 1;
    if (!this.calm) this.shake = 1;
  }
  land(): void {
    this.squeeze = 1;
  }
  /** Through the big cake of a table: its filling covers the picture. */
  stage(look: number): void {
    this.left = look;
    this.fade = 1;
    this.flying = [];
    this.bits = [];
  }

  // --- Picture -------------------------------------------------------------------

  /** Moves what only the picture knows; 60 times per second of the game. */
  step(run: Run): void {
    const now = 1 / 60;
    this.time += now;
    // Grows and shrinks like something soft.
    this.grow +=
      (SIZES[run.giant ? 3 : Math.min(run.size, 2)]! - this.r) * 0.07;
    this.grow *= 0.84;
    this.r += this.grow;
    this.sprung += now;
    this.leap += (this.room(run) - this.leap) * 0.12;
    const wide = run.gate
      ? (1 - this.tall) * ((SIZES[Math.min(run.size, 2)]! - SIZES[0]) / 0.52)
      : 0;
    const back = run.giant
      ? FAR - this.tall * NEARER
      : Math.max(run.gate?.boost ? BACK * 1.15 : 0, BACK + wide * WIDER);
    this.back += (back - this.back) * 0.06;
    const lift = run.giant ? HIGH : wide * HIGHER;
    this.lift += (lift - this.lift) * 0.06;
    this.roll += (run.dist - this.lastDist) / (this.r * 0.86);
    this.lastDist = run.dist;
    this.shake *= 0.88;
    this.cheer = Math.max(0, this.cheer - now * 1.1);
    this.coat = Math.max(0, this.coat - now * 0.3);
    if (run.wet) this.coat = 1;
    this.squeeze *= 0.82;
    this.fade = Math.max(0, this.fade - now * 0.75);
    if (run.giant && !this.calm) this.shake = Math.max(this.shake, 0.12);

    const heavy = run.has('moon') ? 0.45 : 1;
    this.flying = this.flying.filter(f => f.y > -6 && f.ahead < VIEW);
    for (const f of this.flying) {
      f.x += f.vx;
      f.y += f.vy;
      f.ahead += f.vz;
      f.vy -= 0.014 * heavy;
      f.turn += 0.16 * Math.sign(f.vx);
    }
    this.bits = this.bits.filter(b => b.life > 0);
    for (const b of this.bits) {
      b.x += b.vx;
      b.y += b.vy;
      b.life -= b.steam ? 0.022 : 0.018;
      if (!b.steam) b.vy += this.f * 0.0014 * heavy;
      b.turn += 0.15;
    }
    if (this.bits.length > 240) this.bits.splice(0, this.bits.length - 240);
    // Fresh from the pot.
    if (!this.calm && !run.wet && Math.random() < 0.12) {
      const [px, py, s] = this.at(run.x, this.back, run.x * 0.55);
      this.bits.push({
        x: px + (Math.random() - 0.5) * s * 1.1 * this.r,
        y: py - (this.high(run, run.y) + 1.8 * this.r) * s,
        vx: 0,
        vy: -s * 0.012,
        size: s * 0.13,
        color: '#ffffff',
        life: 1,
        turn: 0,
        steam: true
      });
    }
  }

  draw(c: Ctx, run: Run, dpr: number): void {
    const theme = THEMES[run.table.look]!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this.shake > 0.02)
      c.translate(
        Math.sin(this.time * 71) * this.shake * 9,
        Math.cos(this.time * 63) * this.shake * 7
      );
    this.scenery(c, theme, dpr);
    const camX = run.x * 0.55;
    this.table(c, theme, run, camX);
    this.flat(c, run, camX);
    this.things(c, theme, run, camX);
    this.particles(c);
    if (run.giant || run.gate?.boost) this.wind(c);
    if (this.fade > 0) this.cream(c);
  }

  /** Streaks past both sides at full speed. */
  private wind(c: Ctx): void {
    if (this.calm) return;
    c.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    c.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      const q = (this.time * 1.7 + hash(i)) % 1;
      const a = hash(i + 50) * Math.PI;
      // Away from the point where the table ends.
      const from = this.h * (0.2 + q * 0.9);
      const x = Math.cos(a) * 1.1;
      const y = 0.15 + Math.sin(a) * 0.5;
      c.lineWidth = 1 + q * 3;
      c.beginPath();
      c.moveTo(this.w / 2 + x * from, this.hy + y * from);
      c.lineTo(this.w / 2 + x * from * 1.16, this.hy + y * from * 1.16);
      c.stroke();
    }
  }

  /** Covers everything and slides down. */
  private cream(c: Ctx): void {
    const filling = FILLING[this.left]!;
    if (this.calm) {
      c.globalAlpha = this.fade;
      c.fillStyle = filling[0];
      c.fillRect(-20, -20, this.w + 40, this.h + 40);
      c.globalAlpha = 1;
      return;
    }
    const gone = Math.max(0, 0.8 - this.fade) / 0.8;
    const top = gone ** 2 * this.h * 1.35 - this.h * 0.12;
    const n = 9;
    const wide = this.w / (n - 1);
    for (const [color, up] of [
      [filling[1], 0.05],
      [filling[0], 0]
    ] as const) {
      c.fillStyle = color;
      c.beginPath();
      for (let i = 0; i < n; i++) {
        const y = top + (hash(i + 3) * gone * 0.35 - up) * this.h;
        c.moveTo(i * wide + wide * 0.8, y);
        c.arc(i * wide, y, wide * 0.8, 0, TAU);
        c.rect(i * wide - wide * 0.8, y, wide * 1.6, this.h * 2);
      }
      c.fill();
    }
    // Cherries, crumbs and what else was on the cake.
    for (let i = 0; i < 26; i++) {
      c.fillStyle = filling[1 + (i % (filling.length - 1))]!;
      const y = top + (0.15 + hash(i + 20) * 0.8) * this.h;
      circle(
        c,
        hash(i + 30) * this.w,
        y,
        Math.min(this.w, this.h) * (0.02 + hash(i) * 0.03)
      );
      c.fill();
    }
  }

  private scenery(c: Ctx, theme: Theme, dpr: number): void {
    const key = theme.name;
    const wide = this.w * 1.3;
    const high = this.hy + this.h * 0.2;
    if (!this.wallpaper || this.wallpaperFor !== key) {
      this.wallpaperFor = key;
      this.wallpaper = document.createElement('canvas');
      this.wallpaper.width = Math.ceil(wide * dpr);
      this.wallpaper.height = Math.ceil(high * dpr);
      const b = this.wallpaper.getContext('2d')!;
      b.scale(dpr, dpr);
      if (theme.name === 'Gartentisch') garden(b, wide, high, theme);
      else kitchen(b, wide, high, theme);
    }
    const shift = -this.w * 0.15 - this.curve(40) * 5;
    const x = Math.max(-this.w * 0.3, Math.min(0, shift));
    c.drawImage(this.wallpaper, x, 0, wide, high);
  }

  private strip(
    c: Ctx,
    x0: number,
    x1: number,
    camX: number,
    from: number,
    to: number
  ): void {
    c.beginPath();
    const n = 26;
    for (let i = 0; i <= n; i++) {
      const [px, py] = this.at(x0, from * (to / from) ** (i / n), camX);
      if (i) c.lineTo(px, py);
      else c.moveTo(px, py);
    }
    for (let i = n; i >= 0; i--) {
      const [px, py] = this.at(x1, from * (to / from) ** (i / n), camX);
      c.lineTo(px, py);
    }
    c.closePath();
  }

  private table(c: Ctx, theme: Theme, run: Run, camX: number): void {
    const far = VIEW + this.back;
    // The nearest line lies below the lower edge of the picture.
    const near = Math.min(
      3,
      ((this.cam + this.lift) * this.f) / (this.h * 1.08 - this.hy)
    );
    const [, top] = this.at(0, far, camX);
    c.fillStyle = down(c, top, this.h, theme.fog, theme.wood[0], theme.wood[1]);
    c.fillRect(-20, top, this.w + 40, this.h - top + 40);
    // Boards.
    c.fillStyle = 'rgba(60, 25, 20, 0.13)';
    for (let x = -29; x <= 29; x += 2.9) {
      if (Math.abs(x) < 3.5) continue;
      this.strip(c, x, x + 0.07, camX, near, far);
      c.fill();
    }
    // Table runner with its shadow and hem.
    c.fillStyle = 'rgba(58, 31, 61, 0.2)';
    this.strip(c, -3.66, 3.66, camX, near, far);
    c.fill();
    c.fillStyle = theme.night ? '#e4e2f4' : '#fffaf0';
    this.strip(c, -3.5, 3.5, camX, near, far);
    c.fill();
    c.fillStyle = `rgba(${theme.check}, 0.42)`;
    for (let i = 0; i < 4; i++) {
      const x = -3.5 + i * 2;
      this.strip(c, x, x + 1, camX, near, far);
      c.fill();
    }
    // Cross stripes thin out in the distance, else they would flicker.
    const first = Math.floor((run.dist - this.back + near) / 2) * 2;
    for (let z = first; z < run.dist + VIEW; z += 2) {
      const d0 = Math.max(near, z - run.dist + this.back);
      const d1 = z + 1 - run.dist + this.back;
      if (d1 <= near) continue;
      const a = Math.min(1, Math.max(0, (52 - d0) / 26));
      if (a <= 0) break;
      const [x0, y0] = this.at(-3.5, d0, camX);
      const [x1, y1] = this.at(3.5, d0, camX);
      const [x2, y2] = this.at(3.5, d1, camX);
      const [x3, y3] = this.at(-3.5, d1, camX);
      c.fillStyle = `rgba(${theme.check}, ${0.42 * a})`;
      poly(c, x0, y0, x1, y1, x2, y2, x3, y3);
      c.fill();
      // Stitches between the lanes.
      c.fillStyle = `rgba(255, 255, 255, ${0.95 * a})`;
      for (const lane of [-1, 1]) {
        const [a0, b0, s0] = this.at(lane, d0, camX);
        const [a1, b1, s1] = this.at(lane, d1, camX);
        poly(
          c,
          a0 - 0.045 * s0,
          b0,
          a0 + 0.045 * s0,
          b0,
          a1 + 0.045 * s1,
          b1,
          a1 - 0.045 * s1,
          b1
        );
        c.fill();
      }
    }
    c.fillStyle = `rgba(${theme.check}, 0.9)`;
    for (const x of [-3.62, 3.5]) {
      this.strip(c, x, x + 0.12, camX, near, far);
      c.fill();
    }
    // Haze where the table ends.
    const [, y1] = this.at(0, 34, camX);
    const haze = c.createLinearGradient(0, top - 2, 0, y1);
    haze.addColorStop(0, theme.fog);
    haze.addColorStop(1, theme.fog + '00');
    c.fillStyle = haze;
    c.fillRect(-20, top - 2, this.w + 40, y1 - top + 2);
  }

  /** 0 before something on the way to the plates has popped up, then 1. */
  private risen(run: Run, z: number): number {
    if (!run.gate || z > run.gate.z || this.calm) return 1;
    const wave = (run.time - run.gate.since) * 75;
    return Math.min(1, Math.max(0, (wave - (z - run.dist)) / 9));
  }

  /** What lies flat on the table: cocoa, biscuits and bars that sound. */
  private flat(c: Ctx, run: Run, camX: number): void {
    const near = 1.3;
    const quad = (
      x0: number,
      x1: number,
      z0: number,
      z1: number,
      y: number,
      color: string
    ): void => {
      const d0 = Math.max(near, z0 - run.dist + this.back);
      const d1 = Math.min(VIEW + this.back, z1 - run.dist + this.back);
      if (d1 <= d0) return;
      const [ax, ay, s0] = this.at(x0, d0, camX);
      const [bx] = this.at(x1, d0, camX);
      const [ex, ey, s1] = this.at(x1, d1, camX);
      const [fx] = this.at(x0, d1, camX);
      c.globalAlpha = Math.min(1, (VIEW + this.back - d0) / 14);
      c.fillStyle = color;
      poly(
        c,
        ax,
        ay - y * s0,
        bx,
        ay - y * s0,
        ex,
        ey - y * s1,
        fx,
        ey - y * s1
      );
      c.fill();
    };
    const reach = run.dist + VIEW;
    for (const i of run.items) {
      if (i.kind !== 'lake' || i.z > reach) continue;
      // In pieces, because the table is bent.
      for (let z = i.z; z < i.z + i.len; z += 2) {
        const to = Math.min(z + 2, i.z + i.len);
        quad(-3.62, 3.62, z, to, 0, '#5f3524');
        quad(-3.42, 3.42, z, to, 0, '#7f4d2d');
        const x = (hash(z) - 0.5) * 5 + Math.sin(this.time * 1.6 + z) * 0.4;
        quad(
          x - 0.7,
          x + 0.7,
          z + 0.6,
          z + 0.78,
          0,
          'rgba(222, 170, 120, 0.7)'
        );
      }
      for (let z = i.z + 1; z < i.z + i.len - 1; z += 2.6) {
        // Marshmallows drift about.
        const x = (hash(z + 5) - 0.5) * 6.2 + Math.sin(this.time + z) * 0.2;
        quad(x - 0.24, x + 0.24, z, z + 0.5, 0, '#e8d3c0');
        quad(x - 0.22, x + 0.22, z + 0.06, z + 0.5, 0.16, '#fffaf0');
      }
      quad(-3.62, 3.62, i.z - 0.3, i.z, 0, '#5f3524');
      quad(-3.62, 3.62, i.z + i.len, i.z + i.len + 0.3, 0, '#5f3524');
    }
    for (const i of run.items) {
      if (i.kind !== 'keks' || i.z > reach) continue;
      const x = i.lane * LANE;
      const n = Math.max(1, Math.round(i.len / 2.1));
      const part = i.len / n;
      for (let k = 0; k < n; k++) {
        const z = i.z + k * part;
        const under =
          run.lane === i.lane && Math.abs(z + part / 2 - run.dist) < part / 2;
        const y = Math.sin(this.time * 2.4 + z) * 0.03 + (under ? 0 : 0.07);
        quad(x - 1, x + 1, z, z + part - 0.1, y - 0.08, '#a8682c');
        quad(x - 0.97, x + 0.97, z + 0.03, z + part - 0.13, y, '#edbb6c');
        for (const [dx, q] of [
          [-0.55, 0.28],
          [0, 0.28],
          [0.55, 0.28],
          [-0.55, 0.62],
          [0, 0.62],
          [0.55, 0.62]
        ] as const)
          quad(
            x + dx - 0.07,
            x + dx + 0.07,
            z + part * q,
            z + part * q + 0.16,
            y,
            '#b97a35'
          );
      }
    }
    for (const i of run.items) {
      if (i.kind !== 'bar' || i.z > reach) continue;
      const up = this.risen(run, i.z);
      if (!up) continue;
      const [light, dark] = BARS[i.look]!;
      const since = run.dist - i.z;
      const lit = i.gone ? Math.max(0, 1 - since / 5) : 0;
      const w = 3.1 * up - i.look * 0.1;
      const y = 0.16 * up * (1 - lit);
      quad(
        -w - 0.08,
        w + 0.08,
        i.z - 0.12,
        i.z + 0.8,
        0,
        'rgba(58, 31, 61, 0.3)'
      );
      quad(-w, w, i.z - 0.08, i.z + 0.1, y * 0.4, dark);
      quad(-w, w, i.z, i.z + 0.72, y, light);
      quad(
        -w + 0.15,
        w - 0.15,
        i.z + 0.45,
        i.z + 0.57,
        y,
        'rgba(255, 255, 255, 0.4)'
      );
      if (lit)
        quad(-w, w, i.z, i.z + 0.72, y, `rgba(255, 250, 220, ${lit * 0.8})`);
    }
    c.globalAlpha = 1;
  }

  /**
   * A cake in slices from the far end to the near one, so that everything
   * else can be sorted in between.
   */
  private cake(
    c: Ctx,
    i: Item,
    run: Run,
    camX: number,
    list: { z: number; draw: () => void }[]
  ): void {
    const near = 1.3;
    const mid = i.lane * LANE;
    const [crust, side, icing] = CAKES[flavour(i)]!;
    const front = i.z + (i.ramp ? RAMP : 0);
    const corner = (x: number, z: number, y: number): [number, number] => {
      const [px, py, s] = this.at(x, z - run.dist + this.back, camX);
      return [px, py - y * s];
    };
    const quad = (color: string, ...p: [number, number][]): void => {
      c.fillStyle = color;
      poly(c, ...p.flat());
      c.fill();
    };
    const shown = (z: number): number =>
      Math.min(
        1,
        Math.max(0, (VIEW + this.back - (z - run.dist + this.back)) / 14)
      );
    const from = run.dist - this.back + near;
    const l = mid - 0.94;
    const r = mid + 0.94;
    for (let z = front, n = 0; z < i.z + i.len; z += SLICE, n++) {
      const z0 = Math.max(z, from);
      const z1 = Math.min(z + SLICE, i.z + i.len);
      if (z1 <= from || z0 > run.dist + VIEW) continue;
      list.push({
        z: z1,
        draw: () => {
          c.globalAlpha = shown(z0);
          // The side that faces the camera.
          const x = camX < mid ? l : r;
          const look = n % 2 ? side : crust;
          quad(
            look,
            corner(x, z0, 0),
            corner(x, z1, 0),
            corner(x, z1, CAKE),
            corner(x, z0, CAKE)
          );
          if (z >= from && n === 0) {
            quad(
              crust,
              corner(l, z0, 0),
              corner(r, z0, 0),
              corner(r, z0, CAKE),
              corner(l, z0, CAKE)
            );
            // The filling.
            quad(
              side,
              corner(l + 0.14, z0, 0.14),
              corner(r - 0.14, z0, 0.14),
              corner(r - 0.14, z0, CAKE - 0.24),
              corner(l + 0.14, z0, CAKE - 0.24)
            );
            quad(
              icing,
              corner(l + 0.14, z0, 0.5),
              corner(r - 0.14, z0, 0.5),
              corner(r - 0.14, z0, 0.68),
              corner(l + 0.14, z0, 0.68)
            );
            // Icing runs down in front.
            c.fillStyle = icing;
            for (let k = 0; k < 5; k++) {
              const [px, py] = corner(l + 0.19 + k * 0.375, z0, CAKE);
              const s = this.f / (z0 - run.dist + this.back);
              box(
                c,
                px - 0.19 * s,
                py - 0.02 * s,
                0.38 * s,
                (0.26 + hash(k + i.look) * 0.24) * s,
                0.17 * s
              );
              c.fill();
            }
          }
          quad(
            icing,
            corner(l, z0, CAKE),
            corner(r, z0, CAKE),
            corner(r, z1, CAKE),
            corner(l, z1, CAKE)
          );
          // Each slice has its line and two sprinkles.
          quad(
            'rgba(255, 255, 255, 0.4)',
            corner(l, z1 - 0.12, CAKE),
            corner(r, z1 - 0.12, CAKE),
            corner(r, z1, CAKE),
            corner(l, z1, CAKE)
          );
          c.globalAlpha = 1;
        }
      });
    }
    if (!i.ramp || front <= from) return;
    // A breadboard leads up.
    const z0 = Math.max(i.z, from);
    const high = (z: number): number => (CAKE * (z - i.z)) / RAMP;
    list.push({
      z: front,
      draw: () => {
        c.globalAlpha = shown(z0);
        const x = camX < mid ? l : r;
        quad(
          'rgba(58, 31, 61, 0.35)',
          corner(x, z0, 0),
          corner(x, front, 0),
          corner(x, front, CAKE)
        );
        const n = 6;
        for (let k = 0; k < n; k++) {
          const a = z0 + ((front - z0) * k) / n;
          const b = z0 + ((front - z0) * (k + 1)) / n;
          quad(
            k % 2 ? '#e8b878' : '#d99f5a',
            corner(l + 0.06, a, high(a)),
            corner(r - 0.06, a, high(a)),
            corner(r - 0.06, b, high(b)),
            corner(l + 0.06, b, high(b))
          );
        }
        c.globalAlpha = 1;
      }
    });
  }

  private things(c: Ctx, theme: Theme, run: Run, camX: number): void {
    const list: { z: number; draw: () => void }[] = [];
    const put = (
      x: number,
      z: number,
      y: number,
      draw: () => void,
      order = z
    ): void => {
      const d = z - run.dist + this.back;
      if (d < 1.1 || d > VIEW + this.back) return;
      list.push({
        z: order,
        draw: () => {
          const [px, py, s] = this.at(x, d, camX);
          c.save();
          c.globalAlpha = Math.min(
            1,
            (VIEW + this.back - d) / 14,
            (d - 1.1) / 1.6
          );
          c.translate(px, py - y * s);
          c.scale(s, s);
          draw();
          c.restore();
        }
      });
    };

    // Things along the edge of the table, always the same ones at a place.
    const step = 4.2;
    const start = Math.floor((run.dist - this.back) / step);
    for (let i = start; i < start + (VIEW + 12) / step; i++)
      for (const side of [-1, 1]) {
        const h = hash(i * 2 + side + 0.5);
        if (h < 0.16) continue;
        const x = side * (4.7 + hash(i + side * 9) * 2.6);
        const z = i * step + hash(i * 3 + side) * 3;
        // Everything on the table jumps when a giant rolls by.
        const near = Math.max(0, 1 - Math.abs(z - run.dist - 4) / 16);
        const hop =
          run.giant && !this.calm
            ? Math.abs(Math.sin(this.time * 13 + i)) * near * 0.7
            : run.has('moon')
              ? // Everything floats a little at midnight.
                0.7 + Math.sin(this.time * 1.3 + i * 2) * 0.45
              : 0;
        put(x, z, hop, () =>
          sideThing(c, Math.floor(h * 97), theme, this.time)
        );
      }

    // The pot the giant should head for.
    const aim = run.giant
      ? run.items.find(i => i.kind === 'pot' && !i.gone && i.z > run.dist)
      : undefined;
    for (const i of run.items) {
      if (i.gone) continue;
      const x = i.lane * LANE;
      switch (i.kind) {
        case 'cake':
          this.cake(c, i, run, camX, list);
          break;
        case 'block':
          put(x, i.z, 0, () =>
            i.look % 3 === 0
              ? t.mill(c)
              : i.look % 3 === 1
                ? t.jam(c, i.look >> 1)
                : t.cup(c, i.look)
          );
          break;
        case 'low':
          // One look per row.
          put(x, i.z, 0, () => t.cucumber(c, Math.floor(i.z)));
          break;
        case 'high':
          put(x, i.z, 0, () => t.spoon(c, i.lane));
          break;
        case 'tower':
          put(x, i.z, 0, () => t.tower(c, i.look));
          break;
        case 'jelly':
          put(x, i.z, 0, () =>
            t.jelly(
              c,
              this.time,
              i.look,
              i.z < run.dist + 2 ? Math.max(0, 1 - this.sprung * 3) : 0
            )
          );
          break;
        case 'torte':
          put(x, i.z, 0, () =>
            run.table.look === 1
              ? t.melon(c)
              : run.table.look === 3
                ? t.moon(c, this.time)
                : t.torte(c, this.time)
          );
          break;
        case 'apple': {
          // Comes rolling, and is where the rules have it when they meet.
          const ahead = i.z - run.dist;
          put(x, i.z + ahead * 0.75, 0, () =>
            t.apple(c, (ahead * 1.75) / 0.82, i.look)
          );
          break;
        }
        case 'pot': {
          // Hops out of the way of a giant that rolls past.
          const close = Math.max(0, 1 - Math.abs(i.z - run.dist - 1) / 6);
          const miss = run.giant && Math.abs(x - run.x) > 1.1 ? close : 0;
          const side = Math.sign(x - run.x) || 1;
          // Not too small to be seen from far away.
          const arrow =
            i === aim ? Math.max(1, (i.z - run.dist + this.back) / 18) : 0;
          put(
            x + side * miss * 1.7,
            i.z,
            Math.sin(miss * Math.PI) * 0.8,
            () => {
              t.pot(c, this.time, close > 0.2 ? 'staunt' : 'froh');
              t.beam(c, this.time, arrow);
            }
          );
          break;
        }
        case 'lake':
        case 'keks':
        case 'bar':
          break;
        case 'puff':
        case 'gummy': {
          const up = this.risen(run, i.z);
          put(x, i.z, 0, () => {
            c.scale(up, up);
            if (i.kind === 'puff') t.puff(c, Math.floor(i.z));
            else t.gummy(c, this.time, Math.floor(i.z));
          });
          break;
        }
        case 'heart':
          put(x, i.z, 0.25 + Math.sin(this.time * 4) * 0.12, () => t.heart(c));
          break;
        case 'pea': {
          const pull =
            run.magnet > 0
              ? Math.max(0, 1 - Math.max(0, i.z - run.dist) / 5)
              : 0;
          const up = i.y ? 1 : this.risen(run, i.z);
          // Peas to jump for hang above the dumpling, however large it is: its
          // top reaches them in the picture when the rules have it get them.
          const y =
            run.gate && i.z < run.gate.z && i.y > 1
              ? 2 * this.r + (i.y - 1.17) * this.leap
              : i.y;
          put(
            x + (run.x - x) * pull,
            i.z,
            y + (this.high(run, run.y) - y) * pull,
            () => {
              c.scale(up, up);
              t.pea(c, this.time, i.look);
            }
          );
          break;
        }
        default:
          put(x, i.z, 0.15 + Math.sin(this.time * 3) * 0.12, () => {
            c.fillStyle = `rgba(255, 240, 170, ${0.45 + Math.sin(this.time * 6) * 0.15})`;
            circle(c, 0, -0.62, 1);
            c.fill();
            if (i.kind === 'lid') t.lid(c);
            else t.magnet(c);
          });
      }
    }

    const gate = run.gate;
    // Large and apart while still far away, so that they can be read as soon
    // as the task is there; they close in on their lanes.
    const far = gate ? Math.min(gate.z, run.dist + PLATES) : 0;
    const grow = Math.max(1, (far - run.dist + this.back) / 11.5);
    this.plates = gate
      ? gate.answers.map((_, n) => {
          const [x, y, s] = this.at(
            (n - 1) * LANE * grow,
            far - run.dist + this.back,
            camX
          );
          return { x, y: y - s * grow, r: s * grow * REACH };
        })
      : [];
    if (gate)
      gate.answers.forEach((v, n) =>
        // In front of everything but the dumpling.
        put(
          (n - 1) * LANE * grow,
          far,
          0,
          () => {
            c.scale(grow, grow);
            t.plate(
              c,
              String(v),
              theme.rim,
              n === run.lane + 1 ? 0.35 + Math.sin(this.time * 6) * 0.15 : 0
            );
          },
          run.dist + 0.01
        )
      );
    this.passed = this.passed.filter(p => p.z > run.dist - 4);
    for (const p of this.passed)
      p.answers.forEach((v, n) => {
        if (n === p.took) return;
        // After a mistake the right plate lights up and stays in view.
        put((n - 1) * LANE, p.z + (run.lesson > 0 ? 1.6 : 0), 0, () =>
          t.plate(
            c,
            String(v),
            theme.rim,
            n === p.right && run.lesson > 0 ? 1 : 0
          )
        );
      });

    for (const f of this.flying)
      put(f.x, run.dist + f.ahead, f.y, () => {
        c.rotate(f.turn);
        c.scale(f.size, f.size);
        if (f.item.kind === 'cake') {
          c.fillStyle = CAKES[flavour(f.item)]![2];
          box(c, -0.95, -CAKE, 1.9, CAKE, 0.2);
          c.fill();
        } else if (f.item.kind === 'low') t.cucumber(c, Math.floor(f.item.z));
        else if (f.item.kind === 'high') t.spoon(c, f.item.lane);
        else if (f.item.kind === 'jelly') t.jelly(c, this.time, f.item.look);
        else if (f.item.kind === 'apple') t.apple(c, 0, f.item.look);
        else if (f.item.kind === 'pot') t.pot(c, this.time, 'taumelt');
        else if (f.item.look % 3 === 0) t.mill(c);
        else if (f.item.look % 3 === 1) t.jam(c, f.item.look >> 1);
        else t.cup(c, f.item.look);
      });

    const [bx, by, bs] = this.at(run.x, this.back, camX);
    this.ball = {
      x: bx,
      y: by - (this.high(run, run.y) + this.r) * bs,
      r: this.r * bs
    };
    put(run.x, run.dist, 0, () => this.player(c, run));
    list.sort((a, b) => b.z - a.z);
    for (const l of list) l.draw();
  }

  private player(c: Ctx, run: Run): void {
    c.globalAlpha = 1;
    const up = run.y - run.floor;
    c.save();
    c.translate(0, -run.floor);
    t.shadow(c, this.r / (1 + up * 0.5), 0.34 / (1 + up * 0.4));
    c.restore();
    if (run.gate?.boost) {
      c.strokeStyle = 'rgba(255, 255, 255, 0.8)';
      c.lineWidth = 0.05;
      c.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const q = (this.time * 3 + i / 6) % 1;
        const x = (hash(i) - 0.5) * 2.4;
        c.beginPath();
        c.moveTo(x, -0.2 + q * 1.4);
        c.lineTo(x * 1.12, 0.35 + q * 1.8);
        c.stroke();
      }
    }
    // Blinks while it cannot be hurt.
    if (
      run.safe > 0 &&
      run.lesson <= 0 &&
      !run.over &&
      !run.giant &&
      Math.sin(this.time * 34) > 0.45
    )
      c.globalAlpha = 0.45;
    c.translate(0, -this.high(run, run.y));
    // A ring of light, each time it grows.
    if (this.cheer > 0 && run.size > 0 && !this.calm) {
      c.strokeStyle = `rgba(255, 225, 120, ${this.cheer})`;
      c.lineWidth = 0.05 + this.cheer * 0.22;
      circle(c, 0, -this.r, this.r * (1.05 + (1 - this.cheer) * 1.5));
      c.stroke();
    }
    // Up to its waist in cocoa.
    if (run.wet) {
      c.beginPath();
      c.rect(-4, -6, 8, 6);
      c.clip();
      c.translate(0, this.r * 0.55);
    }
    const flat = run.flat > 0 && up < 0.3 ? 1 : this.squeeze * 0.45;
    const near = run.items.some(
      i =>
        hurts(i) &&
        i.kind !== 'cake' &&
        i.lane === run.lane &&
        !i.gone &&
        i.z > run.dist &&
        i.z < run.dist + 7
    );
    const face: Face =
      run.lesson > 0 || run.over || run.safe > 1
        ? 'taumelt'
        : this.cheer > 0 || run.gate?.boost || run.giant || this.sprung < 0.9
          ? 'jubelt'
          : near || up > 0.05
            ? 'staunt'
            : 'froh';
    t.dumpling(c, this.r, {
      skin: this.skin,
      roll: this.roll,
      face,
      time: this.time,
      flat,
      lean: (run.lane * LANE - run.x) * 0.9
    });
    if (this.coat > 0) {
      // Cocoa runs down from the top.
      c.save();
      circle(c, 0, -this.r, this.r);
      c.clip();
      c.globalAlpha *= Math.min(1, this.coat * 1.6) * 0.9;
      c.fillStyle = '#7f4d2d';
      const drop = this.r * (1 - this.coat) * 0.8;
      for (let k = 0; k < 7; k++) {
        const w = this.r / 3;
        const len = this.r * (0.42 + hash(k + 4) * 0.36);
        box(c, (k - 3.5) * w, -this.r * 2 - 1 + drop, w * 1.05, len + 1, w / 2);
        c.fill();
      }
      c.restore();
    }
    if (run.shield) {
      c.save();
      c.translate(0, -2.2 * this.r + 0.88 * Math.min(this.r, 1.1));
      // Too small for a giant, but it holds on.
      const fit = Math.min(this.r, 1.1);
      c.scale(1.6 * fit, 1.46 * fit);
      t.lid(c);
      c.restore();
    }
    if (run.magnet > 0 && (run.magnet > 2 || Math.sin(this.time * 20) > 0)) {
      c.save();
      c.translate(1, -1);
      c.scale(0.55, 0.55);
      t.magnet(c);
      c.restore();
    }
  }

  private particles(c: Ctx): void {
    for (const b of this.bits) {
      c.save();
      c.translate(b.x, b.y);
      c.fillStyle = b.color;
      if (b.steam) {
        c.globalAlpha = Math.max(0, b.life) * 0.22;
        circle(c, 0, 0, b.size * (2.2 - b.life));
      } else {
        c.globalAlpha = Math.max(0, Math.min(1, b.life * 2));
        c.rotate(b.turn);
        box(c, -b.size, -b.size * 0.6, b.size * 2, b.size * 1.2, b.size * 0.3);
      }
      c.fill();
      c.restore();
    }
  }
}

// --- Side of the table ----------------------------------------------------------

function sideThing(c: Ctx, n: number, theme: Theme, time: number): void {
  switch (n % 7) {
    case 0: // Bowl of fruit
      t.shadow(c, 1.6);
      for (const [x, y, r, col] of [
        [-0.75, -1.25, 0.5, '#d8402f'],
        [0.05, -1.5, 0.55, '#f0a22e'],
        [0.8, -1.25, 0.48, '#86b53c'],
        [0.35, -1.1, 0.48, '#c22f3e']
      ] as const) {
        c.fillStyle = col;
        circle(c, x, y, r);
        c.fill();
        c.fillStyle = 'rgba(255, 255, 255, 0.3)';
        circle(c, x - r * 0.3, y - r * 0.35, r * 0.25);
        c.fill();
      }
      c.fillStyle = '#4f8f9f';
      c.beginPath();
      c.moveTo(-1.6, -1.1);
      c.quadraticCurveTo(-1.2, 0, -0.5, 0);
      c.lineTo(0.5, 0);
      c.quadraticCurveTo(1.2, 0, 1.6, -1.1);
      c.fill();
      c.fillStyle = '#8fc4cf';
      box(c, -1.68, -1.2, 3.36, 0.2, 0.1);
      c.fill();
      break;
    case 1: // Candle
      t.shadow(c, 0.7);
      c.fillStyle = '#c9973a';
      box(c, -0.6, -0.22, 1.2, 0.22, 0.1);
      c.fill();
      c.fillStyle = down(c, -2.1, 0, '#fffaf0', '#ecdcc0');
      box(c, -0.26, -2.1, 0.52, 1.95, 0.08);
      c.fill();
      if (theme.night) {
        const g = c.createRadialGradient(0, -2.5, 0, 0, -2.5, 2.6);
        g.addColorStop(0, 'rgba(255, 200, 90, 0.55)');
        g.addColorStop(1, 'rgba(255, 200, 90, 0)');
        c.fillStyle = g;
        circle(c, 0, -2.5, 2.6);
        c.fill();
      }
      c.fillStyle = '#ffb52e';
      c.beginPath();
      c.moveTo(Math.sin(time * 9 + n) * 0.06, -2.85);
      c.quadraticCurveTo(0.3, -2.35, 0, -2.14);
      c.quadraticCurveTo(-0.3, -2.35, Math.sin(time * 9 + n) * 0.06, -2.85);
      c.fill();
      break;
    case 2: // Stack of plates
      t.shadow(c, 1.4);
      for (let i = 0; i < 5; i++) {
        c.fillStyle = i % 2 ? '#fffaf0' : '#d8e9ea';
        oval(c, Math.sin(i * 3) * 0.06, -0.12 - i * 0.17, 1.35, 0.28);
        c.fill();
        c.strokeStyle = 'rgba(47, 127, 147, 0.55)';
        c.lineWidth = 0.05;
        c.stroke();
      }
      break;
    case 3: // Flowers
      t.shadow(c, 0.7);
      c.strokeStyle = '#5d8a3a';
      c.lineWidth = 0.08;
      for (const x of [-0.6, 0, 0.55]) {
        c.beginPath();
        c.moveTo(0, -1);
        c.quadraticCurveTo(x * 0.3, -1.7, x, -2.3 + Math.abs(x) * 0.4);
        c.stroke();
        for (let i = 0; i < 6; i++) {
          c.fillStyle = x === 0 ? '#ffffff' : '#f2708a';
          circle(
            c,
            x + Math.cos((i / 6) * TAU) * 0.22,
            -2.3 + Math.abs(x) * 0.4 + Math.sin((i / 6) * TAU) * 0.22,
            0.17
          );
          c.fill();
        }
        c.fillStyle = '#ffd36b';
        circle(c, x, -2.3 + Math.abs(x) * 0.4, 0.15);
        c.fill();
      }
      c.fillStyle = '#8fc4cf';
      c.beginPath();
      c.moveTo(-0.3, -1.25);
      c.bezierCurveTo(-0.2, -0.8, -0.7, -0.6, -0.5, 0);
      c.lineTo(0.5, 0);
      c.bezierCurveTo(0.7, -0.6, 0.2, -0.8, 0.3, -1.25);
      c.fill();
      break;
    case 4: // Cheese
      t.shadow(c, 1.2);
      c.fillStyle = '#ffd36b';
      poly(c, -1.2, 0, 1.2, 0, 1.2, -0.85, -1.2, -0.5);
      c.fill();
      c.fillStyle = '#ffe9a8';
      poly(c, -1.2, -0.5, 1.2, -0.85, 0.5, -1.15);
      c.fill();
      c.fillStyle = '#e0a526';
      for (const [x, y, r] of [
        [0.7, -0.45, 0.18],
        [0.05, -0.28, 0.14],
        [-0.55, -0.24, 0.11]
      ] as const) {
        circle(c, x, y, r);
        c.fill();
      }
      break;
    case 5: // Milk
      t.shadow(c, 0.7);
      c.fillStyle = '#eef6f8';
      c.beginPath();
      c.moveTo(-0.28, -2.2);
      c.bezierCurveTo(-0.3, -1.6, -0.62, -1.6, -0.62, -1.2);
      c.lineTo(-0.62, -0.08);
      c.quadraticCurveTo(0, 0.06, 0.62, -0.08);
      c.lineTo(0.62, -1.2);
      c.bezierCurveTo(0.62, -1.6, 0.3, -1.6, 0.28, -2.2);
      c.fill();
      c.fillStyle = '#2f7f93';
      box(c, -0.34, -2.36, 0.68, 0.24, 0.08);
      c.fill();
      c.fillStyle = 'rgba(47, 127, 147, 0.2)';
      box(c, 0.3, -1.3, 0.2, 1.1, 0.1);
      c.fill();
      break;
    default: // Rolls
      t.shadow(c, 1.3);
      for (const [x, y] of [
        [-0.62, -0.4],
        [0.62, -0.4],
        [0, -0.85]
      ] as const) {
        c.fillStyle = down(c, y - 0.45, y + 0.4, '#f3c277', '#b9702c');
        oval(c, x, y, 0.68, 0.45);
        c.fill();
        c.strokeStyle = '#ffe9c0';
        c.lineWidth = 0.06;
        c.beginPath();
        c.moveTo(x - 0.3, y - 0.14);
        c.quadraticCurveTo(x, y - 0.32, x + 0.3, y - 0.14);
        c.stroke();
      }
  }
}

// --- Behind the table --------------------------------------------------------------

function kitchen(c: Ctx, w: number, h: number, th: Theme): void {
  c.fillStyle = down(c, 0, h, th.wall[0], th.wall[1]);
  c.fillRect(0, 0, w, h);
  const u = Math.min(h / 5, w / 9);
  // Window.
  const wx = w * 0.5 - u * 1.7;
  const wy = u * 0.45;
  c.fillStyle = th.night ? '#5b4378' : '#fffaf0';
  box(c, wx - u * 0.14, wy - u * 0.14, u * 3.68, u * 3, u * 0.12);
  c.fill();
  c.fillStyle = down(c, wy, wy + u * 2.7, th.sky[0], th.sky[1]);
  box(c, wx, wy, u * 3.4, u * 2.7, u * 0.05);
  c.fill();
  if (th.night) {
    c.fillStyle = '#fff3c4';
    circle(c, wx + u * 2.5, wy + u * 0.7, u * 0.32);
    c.fill();
    for (let i = 0; i < 12; i++) {
      circle(c, wx + hash(i) * u * 3.3, wy + hash(i + 40) * u * 2.2, u * 0.022);
      c.fill();
    }
  } else {
    c.fillStyle = 'rgba(255, 255, 255, 0.85)';
    for (const [x, y, r] of [
      [0.8, 0.9, 0.24],
      [1.1, 0.8, 0.32],
      [1.45, 0.92, 0.24],
      [2.6, 1.5, 0.2],
      [2.85, 1.45, 0.25]
    ] as const) {
      circle(c, wx + x * u, wy + y * u, r * u);
      c.fill();
    }
  }
  c.fillStyle = th.night ? '#5b4378' : '#fffaf0';
  c.fillRect(wx + u * 1.64, wy, u * 0.12, u * 2.7);
  c.fillRect(wx, wy + u * 1.2, u * 3.4, u * 0.1);
  // Curtains.
  c.fillStyle = `rgba(${th.check}, 0.75)`;
  for (const s of [0, 1]) {
    const x = s ? wx + u * 3.6 : wx - u * 0.2;
    const d = s ? -1 : 1;
    c.beginPath();
    c.moveTo(x - d * u * 0.2, wy - u * 0.3);
    c.lineTo(x + d * u * 1.5, wy - u * 0.3);
    c.quadraticCurveTo(
      x + d * u * 1.1,
      wy + u * 1.2,
      x + d * u * 0.2,
      wy + u * 1.7
    );
    c.lineTo(x + d * u * 0.35, wy + u * 2.9);
    c.lineTo(x - d * u * 0.2, wy + u * 2.9);
    c.fill();
  }
  // Shelves with jars, and pans on hooks.
  for (const s of [-1, 1]) {
    const x0 = w / 2 + s * u * 2.6 + (s < 0 ? -u * 3.4 : 0);
    for (const y of [1.45, 2.75]) {
      c.fillStyle = th.night ? '#3b2a55' : '#c08848';
      box(c, x0, u * y, u * 3.4, u * 0.13, u * 0.04);
      c.fill();
      for (let i = 0; i < 6; i++) {
        const k = hash(i + y * 7 + s * 3);
        const jw = u * (0.3 + k * 0.16);
        const jh = u * (0.4 + hash(k * 99) * 0.42);
        const x = x0 + u * 0.12 + i * u * 0.55;
        c.globalAlpha = th.night ? 0.5 : 0.85;
        c.fillStyle = [
          '#d8402f',
          '#5d8a3a',
          '#ffd36b',
          '#8fc4cf',
          '#f2b6a0',
          '#fffaf0'
        ][Math.floor(k * 6)]!;
        box(c, x, u * y - jh, jw, jh, u * 0.07);
        c.fill();
        c.fillStyle = 'rgba(58, 31, 61, 0.35)';
        box(
          c,
          x + jw * 0.08,
          u * y - jh - u * 0.07,
          jw * 0.84,
          u * 0.1,
          u * 0.03
        );
        c.fill();
        c.globalAlpha = 1;
      }
    }
  }
}

function garden(c: Ctx, w: number, h: number, th: Theme): void {
  c.fillStyle = down(c, 0, h, th.wall[0], th.wall[1]);
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#fff6c8';
  circle(c, w * 0.7, h * 0.2, h * 0.09);
  c.fill();
  c.fillStyle = 'rgba(255, 255, 255, 0.85)';
  for (let i = 0; i < 4; i++) {
    const x = w * (0.12 + i * 0.25);
    const y = h * (0.12 + hash(i) * 0.2);
    for (const [dx, r] of [
      [-0.05, 0.035],
      [0, 0.055],
      [0.05, 0.04]
    ] as const) {
      circle(c, x + dx * h * 1.2, y, r * h * 1.2);
      c.fill();
    }
  }
  for (const [n, col, y, r] of [
    [9, '#a8d29a', 0.62, 0.17],
    [12, '#7fb86c', 0.72, 0.13]
  ] as const) {
    c.fillStyle = col;
    for (let i = 0; i <= n; i++) {
      circle(c, (i / n) * w, h * (y + hash(i + n) * 0.06), h * r);
      c.fill();
    }
    c.fillRect(0, h * (y + 0.08), w, h);
  }
  c.fillStyle = '#fffaf0';
  const u = h / 14;
  for (let x = 0; x < w; x += u * 1.5) {
    poly(
      c,
      x,
      h,
      x,
      h * 0.72,
      x + u * 0.45,
      h * 0.68,
      x + u * 0.9,
      h * 0.72,
      x + u * 0.9,
      h
    );
    c.fill();
  }
  c.fillRect(0, h * 0.77, w, u * 0.4);
}
