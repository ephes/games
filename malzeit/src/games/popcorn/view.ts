import type { Face } from '../../core/face.ts';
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
import { corn, friend, NAMES, popcorn } from './friends.ts';
import {
  type Climb,
  FLOORS,
  floorAt,
  groundOf,
  PLATE,
  PLATE_W,
  type Plate,
  RADIUS,
  WIDTH
} from './sim.ts';

/** Colours of the sky by floor; in between they blend. */
const SKY: [number, string, string][] = [
  [0, '#ffc36e', '#ffeab8'],
  [4, '#ffc36e', '#ffeab8'],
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

function plate(c: Ctx, p: Plate): void {
  const w = PLATE_W;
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
    return;
  }
  c.fillStyle = '#3a1f3d';
  for (const s of [-0.5, 0.5]) c.fillRect(s - 0.03, 0.2, 0.06, 0.35);
  c.fillStyle = '#fffaf0';
  box(c, -1.1, 0.42, 2.2, 1.4, 0.28);
  c.fill();
  c.strokeStyle = '#2f7f93';
  c.lineWidth = 0.1;
  c.stroke();
  label(c, String(p.value), 0, 1.11, 1.2, '#3a1f3d');
  paint();
}

/** The pot everything starts in; `front` is what stands before the corn. */
function pot(c: Ctx, front: boolean, time: number): void {
  if (!front) {
    c.fillStyle = '#7d2118';
    oval(c, 0, -1.02, 4.5, 0.42);
    c.fill();
    c.fillStyle = 'rgba(255, 255, 255, 0.35)';
    for (let i = 0; i < 5; i++) {
      const t = (time * 0.35 + i / 5) % 1;
      c.globalAlpha = (1 - t) * 0.5;
      circle(
        c,
        -3.4 + i * 1.7 + Math.sin(time + i * 2) * 0.3,
        -1.2 - t * 5,
        0.3 + t * 0.7
      );
      c.fill();
    }
    c.globalAlpha = 1;
    return;
  }
  c.fillStyle = '#3a1f3d';
  for (const s of [-1, 1]) {
    box(c, s * 5 - 0.6, -0.72, 1.2, 0.34, 0.17);
    c.fill();
  }
  c.fillStyle = down(c, -1.02, 0.9, '#e2503d', '#a92a1f');
  c.beginPath();
  c.moveTo(-4.5, -1.02);
  c.bezierCurveTo(-4, -0.45, 4, -0.45, 4.5, -1.02);
  c.lineTo(4.2, 0.55);
  c.quadraticCurveTo(4.1, 0.95, 3.6, 0.95);
  c.lineTo(-3.6, 0.95);
  c.quadraticCurveTo(-4.1, 0.95, -4.2, 0.55);
  c.closePath();
  c.fill();
  c.strokeStyle = '#ffb59d';
  c.lineWidth = 0.13;
  c.beginPath();
  c.moveTo(-4.5, -1.02);
  c.bezierCurveTo(-4, -0.45, 4, -0.45, 4.5, -1.02);
  c.stroke();
  for (const [color, tall] of [
    ['#f2703a', 0.72],
    ['#ffc83d', 0.42]
  ] as const) {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(-3.7, 1.75);
    for (let i = 0; i < 9; i++) {
      const x = -3.7 + i * 0.82;
      const h = tall + Math.sin(time * 9 + i * 2.1) * 0.12;
      c.quadraticCurveTo(x + 0.1, 1.5, x + 0.41, 1.75 - h);
      c.quadraticCurveTo(x + 0.72, 1.5, x + 0.82, 1.75);
    }
    c.fill();
  }
}

function star(c: Ctx, r: number, color: string): void {
  c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i < 20; i++) {
    const q = i % 2 ? r * 0.55 : r;
    c.lineTo(Math.cos((i * TAU) / 20) * q, Math.sin((i * TAU) / 20) * q);
  }
  c.closePath();
  c.fill();
}

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  size: number;
  color: string;
}
interface Mate {
  id: number;
  x: number;
  y: number;
  /** Seconds since it popped. */
  age: number;
}
interface Spot {
  x: number;
  y: number;
}

export class View {
  private w = 1;
  private h = 1;
  private u = 1;
  /** Height at the lower edge of the picture. */
  private low = -3;
  private bits: Bit[] = [];
  private rings: { x: number; y: number; age: number }[] = [];
  private shouts: { x: number; y: number; age: number; text: string }[] = [];
  private mates: Mate[] = [];
  /** Where the popcorn was, newest first. */
  private trail: Spot[] = [];
  private time = 1;
  private shake = 0;
  private mood: { face: Face; until: number } = { face: 'froh', until: 0 };
  calm = false;
  zoom = 1;
  /** Whether the way so far is shown at the side. */
  scale = true;
  /** Shows that the plates can be tapped already. */
  nudge = false;
  /** Lower edge of the task and the note, in pixels; plates appear below it. */
  top = 0;

  size(w: number, h: number): void {
    this.w = w;
    this.h = h;
    // At least as much height as the plates and the question need.
    this.u = Math.min(w / (WIDTH + 0.4), h / 10.5) * this.zoom;
  }
  /** Place in the world under a place on the screen. */
  column(px: number): number {
    return (px - this.w / 2) / this.u + WIDTH / 2;
  }
  jumpTo(c: Climb, below = this.under()): void {
    this.low = (c.flying ? c.y : c.base) - below;
    this.trail = [];
    this.mates = c.crew.map((id, i) => ({ id, ...this.place(c, i), age: 9 }));
  }
  feel(face: Face, secs: number): void {
    this.mood = { face, until: this.time + secs };
  }
  burst(x: number, y: number, colors: string[], n: number): void {
    for (let i = 0; i < n; i++)
      this.bits.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 11,
        vy: Math.random() * 10 + 1,
        life: 1,
        size: 0.09 + Math.random() * 0.1,
        color: colors[i % colors.length]!
      });
  }
  /** Something pops: a flash, a ring and crumbs. */
  pop(x: number, y: number, n: number): void {
    this.rings.push({ x, y, age: 0 });
    this.burst(x, y, ['#ffd36b', '#fff8e4', '#fffdf6', '#f2a65a'], n);
    if (!this.calm) this.shake = 1;
  }

  /** Big letters over a plate. */
  shout(x: number, y: number, text: string): void {
    this.shouts.push({ x, y, age: 0, text });
  }

  /** A friend that comes back from far below. */
  fetched(id: number, c: Climb): void {
    this.mates.push({ id, x: id % 2 ? 9 : 1, y: c.y - 8, age: 0 });
    this.shout(Math.max(3, Math.min(7, c.x)), c.y + 1, `${NAMES[id]!}!`);
  }
  /** A friend turns golden. */
  glow(id: number): void {
    const m = this.mates.find(m => m.id === id);
    if (!m) return;
    m.age = 0;
    this.pop(m.x, m.y + 0.4, 24);
  }

  /** How much is to be seen below the ground of the floor. */
  private under(): number {
    return 1.7 + Math.max(0, this.h / this.u - 10.5) * 0.3;
  }
  /** Where friend number `i` of the crew stands on the ground. */
  private place(c: Climb, i: number): Spot {
    const n = c.crew.length;
    const row = i % 2;
    const each = Math.ceil(n / 2);
    const step = Math.min(1.15, 8.4 / Math.max(1, each - 1));
    const x =
      5 +
      (Math.floor(i / 2) - (each - 1) / 2) * step +
      (row - 0.5) * step * 0.5;
    const hop = Math.abs(Math.sin(this.time * (c.done ? 3.6 : 5) + i * 1.9));
    const high = c.done ? 1.6 + hash(i) * 1.8 : 0.35;
    return { x, y: c.base + hop * high + row * 0.25 };
  }
  /** The swarm: a wedge in a caramel flight, a trail or a row otherwise. */
  private follow(c: Climb): void {
    this.trail.unshift({ x: c.x, y: c.y });
    this.trail.length = Math.min(this.trail.length, 90);
    for (const id of c.crew)
      if (!this.mates.some(m => m.id === id))
        this.mates.push({ id, ...this.waiting(c, id), age: 0 });
    this.mates.forEach((m, i) => {
      m.age += 1 / 60;
      let to: Spot;
      let pull = 0.2;
      const late = this.trail[Math.min(this.trail.length - 1, 5 + i * 2)]!;
      if (c.flying) {
        const side = i % 2 ? 1 : -1;
        const row = Math.floor(i / 2) + 1;
        const wide = Math.min(3.6, row * 0.62) * side;
        to = {
          x: late.x + wide + Math.sin(this.time * 4 + i) * 0.12,
          y: c.y - row * 0.5 - 0.35
        };
        pull = 0.3;
      } else if (c.air) {
        const a = i * 2.4 + this.time * 1.5;
        const r = 0.55 * Math.sqrt(i + 1);
        to = {
          x: late.x + Math.cos(a) * r,
          y: Math.max(c.base - 9, late.y - 0.9 + Math.sin(a) * r * 0.6)
        };
      } else {
        to = this.place(c, i);
        if (c.done) pull = 0.4;
      }
      m.x += (Math.max(0.4, Math.min(9.6, to.x)) - m.x) * pull;
      m.y += (to.y - m.y) * pull;
    });
  }
  /** The place on its floor where a friend waits as a corn. */
  private waiting(c: Climb, id: number): Spot {
    return {
      x: id % 2 ? 6.62 : 3.38,
      y: (id === c.floor ? c.base : groundOf(id)) + PLATE + 0.75
    };
  }

  draw(c: Ctx, climb: Climb, dpr: number, still = false): void {
    if (!still) {
      this.time += 1 / 60;
      this.follow(climb);
      this.shake *= 0.86;
    }
    const u = this.u;
    const tall = this.h / u;
    // Hurries ahead to the new plates and never loses the popcorn.
    const want = climb.flying
      ? climb.y - tall * 0.36
      : Math.min(climb.base - this.under(), climb.y - 1.3);
    if (!still) this.low += (want - this.low) * (climb.flying ? 0.13 : 0.16);
    if (climb.flying || climb.air) this.low = Math.min(this.low, climb.y - 0.9);
    const low = this.low + Math.sin(this.time * 70) * this.shake * 0.12;
    const y = (v: number): number => this.h - (v - low) * u;
    const cx = this.w / 2;

    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const [top, bottom] = sky(floorAt(low + tall / 2));
    c.fillStyle = down(c, 0, this.h, top, bottom);
    c.fillRect(0, 0, this.w, this.h);
    this.scenery(c);

    const put = (x: number, v: number, paint: () => void): void => {
      const py = y(v);
      if (py < -5 * u || py > this.h + 6 * u) return;
      c.save();
      c.translate(cx + (x - WIDTH / 2) * u, py);
      c.scale(u, u);
      paint();
      c.restore();
    };
    const shown = (v: number): number =>
      Math.max(0, Math.min(1, (y(v) - this.top) / (u * 1.3)));
    if (climb.flying && !this.calm) this.wind(c);
    for (const f of [climb.floor - 1, climb.floor])
      if (f >= 0)
        put(5, groundOf(f), () => {
          if (f && f < FLOORS && f === climb.floor)
            c.globalAlpha = shown(groundOf(f) + 1);
          ground(c, f);
          if (f === 0) pot(c, false, this.time);
        });

    for (const s of climb.candy)
      if (!s.gone) put(s.x, s.y, () => caramel(c, this.time + s.x));

    const happy = this.mood.until > this.time && this.mood.face === 'jubelt';
    const face = (i: number): Face =>
      climb.flying || climb.done || happy
        ? 'jubelt'
        : climb.missed && i % 3 === 0
          ? 'staunt'
          : 'froh';
    this.mates.forEach((m, i) => {
      // Shoots up in size for a moment when it pops.
      const size = 0.4 * (1 + Math.max(0, 0.5 - m.age) * 1.6);
      put(m.x, m.y + 0.42, () => {
        c.rotate(Math.sin(this.time * 6 + i) * 0.12);
        friend(c, m.id, size, face(i), this.time, climb.friends[m.id]! > 1);
      });
    });

    const hero = (): void => {
      const look: Face =
        this.mood.until > this.time
          ? this.mood.face
          : climb.flying || climb.vy > 14 || climb.done
            ? 'jubelt'
            : climb.vy < -11
              ? 'staunt'
              : 'froh';
      if (climb.chain > 1 && !this.calm)
        this.trail.slice(1, 16).forEach((t, i) =>
          put(t.x, t.y + RADIUS, () => {
            c.globalAlpha = 0.5 * (1 - i / 15);
            c.fillStyle = i % 2 ? '#ffd36b' : '#ff9d3c';
            circle(c, 0, 0, RADIUS * (1.25 - i * 0.06));
            c.fill();
          })
        );
      put(climb.x, climb.y + RADIUS, () => {
        c.rotate(climb.vx * 0.025);
        const stretch = Math.max(-1, Math.min(1, climb.vy / 14));
        if (climb.floor === 0) corn(c, RADIUS * 1.05, look, this.time);
        else popcorn(c, RADIUS * 1.05, look, this.time, stretch);
      });
    };
    // Below the edge of the plates it is behind them and hides no number.
    const below = !climb.flying && climb.y < climb.base + PLATE - 0.02;
    if (below) hero();
    climb.plates.forEach((p, i) => {
      const beat = this.nudge ? Math.sin(this.time * 6 - (i % 3) * 1.1) : 0;
      const up = Math.max(0, beat) * 0.22;
      put(p.x, p.y + up, () => {
        // New ones appear below the task and never pass behind it.
        if (!p.broken) c.globalAlpha = shown(p.y);
        plate(c, p);
      });
    });
    if (climb.floor < FLOORS && !climb.flying) {
      const f = climb.floor;
      const at = this.waiting(climb, f);
      const lost = climb.missed && f > 0;
      put(at.x, at.y + Math.sin(this.time * 3) * 0.12, () => {
        const there = shown(at.y);
        c.globalAlpha = there;
        c.fillStyle = 'rgba(255, 250, 240, 0.55)';
        circle(c, 0, 0, 0.72);
        c.fill();
        c.rotate(Math.sin(this.time * 9) * (lost ? 0 : 0.1));
        c.globalAlpha = there * (lost ? 0.5 : 1);
        corn(c, 0.46, lost ? 'staunt' : 'froh', this.time + 1);
      });
    }

    if (!below) hero();
    if (climb.floor <= 1) put(5, 0, () => pot(c, true, this.time));

    this.rings = this.rings.filter(r => r.age < 0.35);
    for (const r of this.rings) {
      put(r.x, r.y, () => {
        const t = r.age / 0.35;
        c.globalAlpha = 1 - t;
        c.strokeStyle = '#fffdf2';
        c.lineWidth = 0.5 * (1 - t);
        circle(c, 0, 0, 0.5 + t * 2.6);
        c.stroke();
        if (r.age < 0.07) {
          c.globalAlpha = 1;
          star(c, 1.75, '#ffd36b');
          star(c, 1.25, '#fffdf2');
        }
      });
      if (!still) r.age += 1 / 60;
    }
    this.bits = this.bits.filter(b => b.life > 0);
    for (const b of this.bits) {
      if (!still) {
        b.x += b.vx / 60;
        b.y += b.vy / 60;
        b.vy -= 14 / 60;
        b.life -= 0.018;
      }
      put(b.x, b.y, () => {
        c.globalAlpha = Math.max(0, Math.min(1, b.life * 2));
        c.fillStyle = b.color;
        circle(c, 0, 0, b.size);
        c.fill();
      });
    }
    this.shouts = this.shouts.filter(t => t.age < 0.9);
    for (const t of this.shouts) {
      put(t.x, t.y + 1.2 + t.age * 1.6, () => {
        const size = 1.5 * Math.min(1, 0.3 + t.age * 7);
        c.globalAlpha = Math.min(1, (0.9 - t.age) * 4);
        c.rotate(-0.1);
        for (let i = 0; i < 8; i++)
          label(
            c,
            t.text,
            Math.cos((i * TAU) / 8) * 0.09,
            Math.sin((i * TAU) / 8) * 0.09,
            size,
            '#3a1f3d'
          );
        label(c, t.text, 0, 0, size, '#ffd36b');
      });
      if (!still) t.age += 1 / 60;
    }
    if (this.scale) this.progress(c, climb);
  }

  /** Streaks that show the speed of a caramel flight. */
  private wind(c: Ctx): void {
    c.fillStyle = 'rgba(255, 255, 255, 0.35)';
    for (let i = 0; i < 12; i++) {
      const long = this.h * (0.1 + hash(i) * 0.12);
      const at = (hash(i + 40) + this.time * (1.1 + hash(i + 9))) % 1.3;
      box(c, hash(i + 20) * this.w, at * this.h - long, 3, long, 1.5);
      c.fill();
    }
  }

  /** One dot for every floor at the side, coloured where a friend came along. */
  private progress(c: Ctx, climb: Climb): void {
    const x = this.w - 13;
    const y0 = this.h - 20;
    const y1 = Math.min(150, this.h * 0.3);
    const gap = (y0 - y1) / FLOORS;
    const r = Math.min(4.5, gap * 0.36);
    for (let i = 0; i < FLOORS; i++) {
      const friend = climb.crew.includes(i);
      c.fillStyle = friend
        ? '#ffc83d'
        : i < climb.floor
          ? 'rgba(58, 31, 61, 0.35)'
          : 'rgba(255, 250, 240, 0.75)';
      circle(c, x, y0 - i * gap, friend ? r * 1.25 : r);
      c.fill();
    }
    c.fillStyle = '#fff3b8';
    circle(c, x, y1 - 4, 9);
    c.fill();
    c.save();
    c.translate(x, y0 - Math.min(FLOORS, climb.floor) * gap);
    popcorn(c, 7, 'froh', 0);
    c.restore();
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
      const floor = floorAt((r * slot) / 0.55);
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
  c.globalAlpha = 0.55;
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
