import { LIGHT, TILE } from './constants.ts';
import type { EntityData, EntityType, Rect } from './types.ts';
import { T } from './types.ts';
import type { World } from './world.ts';

/**
 * Everything in a stage except the player and the flame. Entities hold only
 * plain values, so `clone` can copy them for the solver.
 */
export class Entity implements Rect {
  type: EntityType | 'Drop' | 'Wave';
  x: number;
  y: number;
  w: number;
  h: number;
  /** Index in the level data, or -1 for things spawned while playing. */
  id: number;
  gone = false;
  data: EntityData | null;

  constructor(
    type: EntityType | 'Drop' | 'Wave',
    r: Rect,
    id: number,
    data: EntityData | null
  ) {
    this.type = type;
    this.x = r.x;
    this.y = r.y;
    this.w = r.w;
    this.h = r.h;
    this.id = id;
    this.data = data;
  }

  get cx(): number {
    return this.x + this.w / 2;
  }
  get cy(): number {
    return this.y + this.h / 2;
  }

  clone(): this {
    return Object.assign(Object.create(Object.getPrototypeOf(this)), this);
  }

  update(_w: World): void {}
}

export function overlaps(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
  );
}

const num = (d: EntityData, key: string, fallback: number): number => {
  const v = d.props[key];
  return typeof v === 'number' ? v : fallback;
};

/** Things that burn once lit: lamps (checkpoints), braziers and the beacon. */
export class Light extends Entity {
  lit = false;
  litAt = 0;
  radius: number;
  group: number;

  constructor(d: EntityData, id: number) {
    super(d.type, d, id, d);
    this.group = num(d, 'group', 0);
    this.radius =
      d.type === 'Lamp'
        ? LIGHT.lamp
        : d.type === 'Brazier'
          ? LIGHT.brazier
          : LIGHT.beacon;
  }

  /** Centre of the light itself, near the top of the post. */
  get ly(): number {
    return this.y + 8;
  }

  override update(w: World): void {
    if (this.lit) return;
    const p = w.player;
    const f = w.flame;
    const byPlayer = f.state === 'held' && overlaps(this, p);
    const byFlame =
      (f.state === 'fly' || f.state === 'hover') &&
      f.x > this.x - 6 &&
      f.x < this.x + this.w + 6 &&
      f.y > this.y - 6 &&
      f.y < this.y + this.h + 6;
    if (!byPlayer && !byFlame) return;
    if (this.type === 'Beacon' && w.locked) return;
    this.lit = true;
    this.litAt = w.tick;
    if (this.type === 'Lamp') {
      w.checkpoint = { x: this.cx - p.w / 2, y: this.y + this.h - p.h };
      w.heal(99);
      w.refill();
      w.emit('lamp', this.cx, this.ly);
    } else if (this.type === 'Brazier') {
      w.emit('brazier', this.cx, this.ly);
      w.checkGates(this.group);
    } else {
      w.emit('beacon', this.cx, this.ly);
      w.win();
    }
  }
}

export class Gate extends Entity {
  open = false;
  openAt = 0;
  group: number;
  constructor(d: EntityData, id: number) {
    super('Gate', d, id, d);
    this.group = num(d, 'group', 0);
  }
}

/** Collected on touch: sparks, fireflies, wax and fire lilies. */
export class Pickup extends Entity {
  /** Ticks until a lily blooms again; 0 means ready. */
  rest = 0;
  constructor(d: EntityData, id: number) {
    super(d.type, d, id, d);
  }
  override update(w: World): void {
    if (this.rest > 0) {
      this.rest--;
      return;
    }
    const pad = this.type === 'Spark' || this.type === 'Lily' ? 5 : 3;
    const p = w.player;
    const box = {
      x: this.x - pad,
      y: this.y - pad,
      w: this.w + pad * 2,
      h: this.h + pad * 2
    };
    if (w.outTimer > 0 || !overlaps(box, p)) return;
    if (this.type === 'Lily') {
      if (w.flame.charged) return;
      w.refill();
      this.rest = 150;
      w.emit('lily', this.cx, this.cy);
    } else if (this.type === 'Wax') {
      if (p.wax >= w.maxWax) return;
      w.heal(1);
      this.gone = true;
      w.emit('wax', this.cx, this.cy);
    } else {
      this.gone = true;
      if (this.type === 'Spark') {
        w.sparks++;
        w.emit('spark', this.cx, this.cy, w.sparks);
      } else {
        w.fireflies |= 1 << num(this.data!, 'index', 0);
        w.emit('firefly', this.cx, this.cy);
      }
    }
  }
}

/** Platform that travels between its start and an offset; solid from above. */
export class Mover extends Entity {
  ox: number;
  oy: number;
  dx: number;
  dy: number;
  period: number;
  phase: number;
  /** Movement during this tick, handed on to a passenger. */
  mx = 0;
  my = 0;
  constructor(d: EntityData, id: number) {
    super('Mover', d, id, d);
    this.ox = d.x;
    this.oy = d.y;
    this.dx = num(d, 'dx', 0) * TILE;
    this.dy = num(d, 'dy', 0) * TILE;
    this.period = num(d, 'period', 4) * 60;
    this.phase = num(d, 'phase', 0);
  }
  override update(w: World): void {
    const a = (w.tick / this.period + this.phase) * Math.PI * 2;
    const k = 0.5 - Math.cos(a) / 2;
    const nx = this.ox + this.dx * k;
    const ny = this.oy + this.dy * k;
    this.mx = nx - this.x;
    this.my = ny - this.y;
    this.x = nx;
    this.y = ny;
  }
}

export class Wind extends Entity {
  vx: number;
  vy: number;
  period: number;
  constructor(d: EntityData, id: number) {
    super('Wind', d, id, d);
    this.vx = num(d, 'vx', 0);
    this.vy = num(d, 'vy', 0);
    this.period = num(d, 'period', 0) * 60;
  }
  /** Current strength from 0 to 1; gusts swell and fade when periodic. */
  strength(tick: number): number {
    if (!this.period) return 1;
    const s = Math.sin((tick / this.period) * Math.PI * 2);
    return Math.max(0, Math.min(1, s * 1.8 + 0.4));
  }
}

export class Snuffler extends Entity {
  dir: number;
  vy = 0;
  /** Ticks left under the cap. */
  hidden = 0;
  speed: number;
  bounced = 0;
  constructor(d: EntityData, id: number) {
    super('Snuffler', d, id, d);
    this.dir = num(d, 'dir', -1);
    this.speed = num(d, 'speed', 0.55);
  }
  override update(w: World): void {
    if (this.bounced > 0) this.bounced--;
    if (w.brightAt(this.cx, this.cy)) {
      if (!this.hidden) w.emit('hide', this.cx, this.y);
      this.hidden = 40;
    } else if (this.hidden > 0) this.hidden--;

    this.vy = Math.min(4, this.vy + 0.3);
    this.y += this.vy;
    if (w.solidRect(this.x + 1, this.y, this.w - 2, this.h, true, this.vy)) {
      this.y = Math.floor((this.y + this.h) / TILE) * TILE - this.h;
      this.vy = 0;
      if (!this.hidden) {
        const nx = this.x + this.dir * this.speed;
        const ahead = this.dir > 0 ? nx + this.w : nx - 1;
        const ground = w.solidAt(ahead, this.y + this.h + 3, true);
        const wall = w.solidRect(nx, this.y, this.w, this.h - 2, false, 0);
        if (!ground || wall || w.tileAt(ahead, this.cy) === T.thorns)
          this.dir = -this.dir;
        else this.x = nx;
      }
    }
    if (this.y > w.level.h * TILE + 40) this.gone = true;
    w.meet(this);
  }
}

export class Moth extends Entity {
  hx: number;
  hy: number;
  vx = 0;
  vy = 0;
  t: number;
  constructor(d: EntityData, id: number) {
    super('Moth', d, id, d);
    this.hx = d.x;
    this.hy = d.y;
    this.t = (d.x * 7 + d.y * 3) % 300;
  }
  override update(w: World): void {
    this.t++;
    const f = w.flame;
    let tx = this.hx + Math.sin(this.t / 47) * 14;
    let ty = this.hy + Math.sin(this.t / 31) * 8;
    let pull = 0.02;
    const d = Math.hypot(f.x - this.cx, f.y - this.cy);
    const thrown = f.state === 'fly' || f.state === 'hover';
    if (f.state !== 'gone' && d < (thrown ? 170 : 105)) {
      tx = f.x - this.w / 2 + Math.sin(this.t / 9) * 12;
      ty = f.y - this.h / 2 + Math.cos(this.t / 7) * 10;
      pull = thrown ? 0.09 : 0.045;
    }
    const dx = tx - this.x;
    const dy = ty - this.y;
    const n = Math.hypot(dx, dy) || 1;
    this.vx += (dx / n) * pull * Math.min(1, n / 12);
    this.vy += (dy / n) * pull * Math.min(1, n / 12);
    this.vx *= 0.965;
    this.vy *= 0.965;
    this.x += this.vx;
    this.y += this.vy;
    w.meet(this);
  }
}

/** Follows in the dark, never enters light, cannot be beaten, only stunned. */
export class Shade extends Entity {
  hx: number;
  hy: number;
  vx = 0;
  vy = 0;
  stunned = 0;
  awake = false;
  constructor(d: EntityData, id: number) {
    super('Shade', d, id, d);
    this.hx = d.x;
    this.hy = d.y;
  }
  override update(w: World): void {
    if (this.stunned > 0) {
      this.stunned--;
      return;
    }
    const p = w.player;
    const d = Math.hypot(p.cx - this.cx, p.cy - this.cy);
    this.awake = d < 170 && w.outTimer === 0;
    const tx = this.awake ? p.cx : this.hx + this.w / 2;
    const ty = this.awake ? p.cy : this.hy + this.h / 2;
    const n = Math.hypot(tx - this.cx, ty - this.cy) || 1;
    const top = this.awake ? 1.35 : 0.7;
    const k = Math.min(1, n / 10) * top;
    this.vx += (((tx - this.cx) / n) * k - this.vx) * 0.06;
    this.vy += (((ty - this.cy) / n) * k - this.vy) * 0.06;
    this.x += this.vx;
    this.y += this.vy;
    // Light pushes it back to the rim of the circle.
    for (const l of w.lights()) {
      const lx = this.cx - l.x;
      const ly = this.cy - l.y;
      const r = Math.hypot(lx, ly) || 1;
      const rim = l.r * 0.86;
      if (r < rim) {
        const push = Math.min(3, rim - r);
        this.x += (lx / r) * push;
        this.y += (ly / r) * push;
      }
    }
    w.meet(this);
  }
}

export class Dripper extends Entity {
  period: number;
  phase: number;
  constructor(d: EntityData, id: number) {
    super('Dripper', d, id, d);
    this.period = Math.round(num(d, 'period', 2) * 60);
    this.phase = Math.round(num(d, 'phase', 0) * this.period);
  }
  /** 0 to 1: how far the next drop has swollen. */
  swell(tick: number): number {
    return ((tick + this.phase) % this.period) / this.period;
  }
  override update(w: World): void {
    if ((w.tick + this.phase) % this.period === this.period - 1)
      w.spawn(new Drop(this.cx - 3, this.y + this.h - 4));
  }
}

export class Drop extends Entity {
  vy = 0.4;
  constructor(x: number, y: number) {
    super('Drop', { x, y, w: 6, h: 8 }, -1, null);
  }
  override update(w: World): void {
    this.vy = Math.min(3.6, this.vy + 0.12);
    this.y += this.vy;
    const p = w.player;
    if (overlaps(this, p) && !p.leaping) {
      w.hurt(this.cx, 1);
      this.gone = true;
      w.emit('drip', this.cx, this.y + this.h);
    } else if (
      w.solidAt(this.cx, this.y + this.h, true) ||
      this.y > w.level.h * TILE
    ) {
      this.gone = true;
      w.emit('drip', this.cx, this.y + this.h);
    }
  }
}

/** Ground wave the boss sends out when it lands. */
export class Wave extends Entity {
  vx: number;
  life = 110;
  constructor(x: number, y: number, vx: number) {
    super('Wave', { x: x - 6, y: y - 12, w: 12, h: 12 }, -1, null);
    this.vx = vx;
  }
  override update(w: World): void {
    this.x += this.vx;
    this.life--;
    if (
      this.life <= 0 ||
      w.solidAt(this.vx > 0 ? this.x + this.w : this.x, this.cy, false) ||
      !w.solidAt(this.cx, this.y + this.h + 3, false)
    )
      this.gone = true;
    else if (
      overlaps({ x: this.x + 2, y: this.y + 3, w: 8, h: 9 }, w.player) &&
      !w.player.leaping
    )
      w.hurt(this.cx, 1);
  }
}
