import { FLAME, HAZARD_PAUSE, OUT_PAUSE, PLAYER, TILE } from './constants.ts';
import { Boss } from './boss.ts';
import {
  Dripper,
  type Entity,
  Entity as Plain,
  Gate,
  Light,
  Moth,
  Mover,
  overlaps,
  Pickup,
  Shade,
  Snuffler,
  Wind
} from './entities.ts';
import { Player } from './player.ts';
import {
  type EntityData,
  type EventType,
  type GameEvent,
  KEY,
  type LevelData,
  T
} from './types.ts';

export type FlameState = 'held' | 'fly' | 'hover' | 'return' | 'gone';

export interface Flame {
  state: FlameState;
  x: number;
  y: number;
  vx: number;
  vy: number;
  travelled: number;
  timer: number;
  /** A throw is available. */
  charged: boolean;
  /** Current light radius; eases towards its target. */
  r: number;
  leapX: number;
  leapY: number;
}

export interface Glow {
  x: number;
  y: number;
  r: number;
  /** Thrown flames and lamps scare snufflers, the held flame does not. */
  bright: boolean;
}

function create(d: EntityData, id: number): Entity | null {
  switch (d.type) {
    case 'Lamp':
    case 'Brazier':
    case 'Beacon':
      return new Light(d, id);
    case 'Gate':
      return new Gate(d, id);
    case 'Spark':
    case 'Firefly':
    case 'Lily':
    case 'Wax':
      return new Pickup(d, id);
    case 'Mover':
      return new Mover(d, id);
    case 'Wind':
      return new Wind(d, id);
    case 'Snuffler':
      return new Snuffler(d, id);
    case 'Moth':
      return new Moth(d, id);
    case 'Shade':
      return new Shade(d, id);
    case 'Dripper':
      return new Dripper(d, id);
    case 'Boss':
      return new Boss(d, id);
    case 'Hint':
      return new Plain('Hint', d, id, d);
    default:
      return null;
  }
}

/** Kept when Docht goes out; everything else starts over. */
const LASTING = new Set(['Lamp', 'Brazier', 'Gate', 'Spark', 'Firefly']);

/** One stage in play. Deterministic: the same inputs give the same run. */
export class World {
  level: LevelData;
  tick = 0;
  player: Player;
  flame: Flame;
  entities: Entity[] = [];
  events: GameEvent[] = [];
  /** The solver switches events off. */
  silent = false;
  /** Easier rules from the settings. */
  assist = false;
  sparks = 0;
  /** Bit mask of found fireflies. */
  fireflies = 0;
  outs = 0;
  hits = 0;
  checkpoint: { x: number; y: number };
  /** Counts down while Docht is out; also used for the hazard fade. */
  outTimer = 0;
  outKind: 'hazard' | 'out' = 'out';
  won = false;
  wonAt = 0;
  /** Losses that did not fit when the easier rules were switched off. */
  private owed = 0;
  /** The beacon stays dark until the boss is beaten. */
  locked = false;
  private last = 0;
  private glow: Glow[] = [];
  private ghosts: number[] = [];
  private spawned: Entity[] = [];

  constructor(level: LevelData, assist = false) {
    this.level = level;
    this.assist = assist;
    const s = level.entities.find(e => e.type === 'Start');
    if (!s) throw new Error(`Stage ${level.id} has no Start`);
    this.checkpoint = {
      x: s.x + s.w / 2 - PLAYER.w / 2,
      y: s.y + s.h - PLAYER.h
    };
    this.player = new Player(this.checkpoint.x, this.checkpoint.y);
    this.player.wax = this.maxWax;
    this.flame = {
      state: 'held',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      travelled: 0,
      timer: 0,
      charged: true,
      r: FLAME.heldRadius,
      leapX: 0,
      leapY: 0
    };
    this.entities = level.entities
      .map(create)
      .filter((e): e is Entity => e !== null);
    this.locked = this.entities.some(e => e.type === 'Boss');
    this.holdFlame();
    this.collectLights();
  }

  get maxWax(): number {
    return this.assist ? PLAYER.wax + 2 : PLAYER.wax;
  }
  get boss(): Boss | undefined {
    return this.entities.find((e): e is Boss => e.type === 'Boss');
  }

  /** Independent copy for the solver. Level data is shared. */
  clone(): World {
    const w: World = Object.assign(Object.create(World.prototype), this);
    w.player = this.player.clone();
    w.flame = { ...this.flame };
    w.entities = this.entities.map(e => e.clone());
    w.checkpoint = { ...this.checkpoint };
    w.events = [];
    w.glow = this.glow;
    w.ghosts = this.ghosts;
    w.spawned = [];
    return w;
  }

  emit(type: EventType, x: number, y: number, n = 0): void {
    if (!this.silent) this.events.push({ type, x, y, n });
  }
  spawn(e: Entity): void {
    this.spawned.push(e);
  }
  heal(n: number): void {
    this.player.wax = Math.min(this.maxWax, this.player.wax + n);
    if (this.player.wax === this.maxWax) this.owed = 0;
  }
  /** Switches the easier rules while playing. Lost wax stays lost. */
  setAssist(on: boolean): void {
    if (on === this.assist) return;
    const lost = this.maxWax - this.player.wax + this.owed;
    this.assist = on;
    this.player.wax = Math.max(1, this.maxWax - lost);
    this.owed = lost - (this.maxWax - this.player.wax);
  }
  refill(): void {
    this.flame.charged = true;
  }

  step(keys: number): void {
    const pressed = keys & ~this.last;
    this.last = keys;
    this.tick++;
    if (this.outTimer > 0) {
      this.outTimer--;
      if (this.outTimer === 0) this.comeBack();
      this.collectLights();
      return;
    }
    if (this.won) {
      keys = 0;
    }
    this.collectLights();
    this.findGhosts();
    for (const e of this.entities) if (e.type === 'Mover') e.update(this);
    if (!this.won && pressed & KEY.flame) this.useFlame(keys);
    this.player.step(this, keys, this.won ? 0 : pressed);
    this.keepInArena();
    this.updateFlame();
    for (const e of this.entities)
      if (e.type !== 'Mover' && !e.gone) {
        e.update(this);
        if (this.outTimer > 0) break;
      }
    if (this.spawned.length) {
      this.entities.push(...this.spawned);
      this.spawned = [];
    }
    // Movers keep their index because riders refer to it.
    if (this.entities.some(e => e.gone && e.id < 0))
      this.entities = this.entities.filter(e => !e.gone || e.id >= 0);
    if (!this.won && this.outTimer === 0) this.checkHazards();
  }

  // --- Flame ---------------------------------------------------------------

  private holdFlame(): void {
    const p = this.player;
    this.flame.x = p.cx;
    this.flame.y = p.y - 1;
  }

  private useFlame(keys: number): void {
    const f = this.flame;
    const p = this.player;
    if (p.leaping || p.stunned > 0) return;
    if (f.state === 'fly' || f.state === 'hover') {
      if (keys & KEY.down) {
        f.state = 'return';
        this.emit('return', f.x, f.y);
      } else {
        p.startLeap(this);
        this.emit('leap', p.cx, p.cy);
      }
      return;
    }
    if (f.state !== 'held') return;
    if (!f.charged && !this.assist) {
      this.emit('fizzle', f.x, f.y);
      return;
    }
    let dx = (keys & KEY.right ? 1 : 0) - (keys & KEY.left ? 1 : 0);
    let dy = (keys & KEY.down ? 1 : 0) - (keys & KEY.up ? 1 : 0);
    if (dy > 0 && p.grounded) dy = 0;
    if (!dx && !dy) dx = p.face;
    const n = Math.hypot(dx, dy);
    f.state = 'fly';
    f.x = p.cx;
    f.y = p.cy - 2;
    f.vx = (dx / n) * FLAME.speed;
    f.vy = (dy / n) * FLAME.speed;
    f.travelled = 0;
    f.timer = FLAME.hover;
    f.charged = false;
    if (dx) p.face = dx;
    if (!p.grounded) {
      p.hang = FLAME.hang;
      p.vy = Math.min(p.vy, 0) * 0.5;
    }
    this.emit('throw', f.x, f.y);
  }

  snuffFlame(): void {
    const f = this.flame;
    if (this.player.leaping) return;
    f.state = 'gone';
    f.timer = 70;
    this.emit('fizzle', f.x, f.y);
  }

  private updateFlame(): void {
    const f = this.flame;
    const p = this.player;
    const target = f.state === 'held' ? FLAME.heldRadius : FLAME.thrownRadius;
    f.r += ((f.state === 'gone' ? 0 : target) - f.r) * 0.16;
    switch (f.state) {
      case 'held':
        this.holdFlame();
        if (p.grounded) f.charged = true;
        break;
      case 'fly': {
        const wind = this.windAt(f.x, f.y);
        f.x += wind.x * 1.6;
        f.y += wind.y * 1.6;
        // Two half steps: a thrown flame must not skip a thin wall.
        for (let i = 0; i < 2 && f.state === 'fly'; i++) {
          const nx = f.x + f.vx / 2;
          const ny = f.y + f.vy / 2;
          if (this.blocksFlame(nx, ny)) {
            f.state = 'hover';
            this.emit('hover', f.x, f.y);
          } else {
            f.x = nx;
            f.y = ny;
            f.travelled += FLAME.speed / 2;
            if (f.travelled >= FLAME.range) {
              f.state = 'hover';
              this.emit('hover', f.x, f.y);
            }
          }
        }
        break;
      }
      case 'hover': {
        if (p.leaping) break;
        const wind = this.windAt(f.x, f.y);
        const nx = f.x + wind.x * 0.9;
        const ny = f.y + wind.y * 0.9;
        if ((wind.x || wind.y) && !this.blocksFlame(nx, ny)) {
          f.x = nx;
          f.y = ny;
        }
        f.timer--;
        if (
          f.timer <= 0 ||
          Math.hypot(f.x - p.cx, f.y - p.cy) > 300 ||
          f.y > this.level.h * TILE
        ) {
          f.state = 'return';
          this.emit('return', f.x, f.y);
        }
        break;
      }
      case 'return': {
        const dx = p.cx - f.x;
        const dy = p.y - f.y;
        const d = Math.hypot(dx, dy);
        if (d <= FLAME.returnSpeed + 2) f.state = 'held';
        else {
          f.x += (dx / d) * FLAME.returnSpeed;
          f.y += (dy / d) * FLAME.returnSpeed;
        }
        break;
      }
      case 'gone':
        if (--f.timer <= 0) {
          f.state = 'held';
          this.emit('catch', p.cx, p.cy);
        }
        break;
    }
  }

  /** The boss locks its arena: nobody walks out of the fight. */
  private keepInArena(): void {
    const b = this.boss;
    if (!b?.fighting) return;
    const p = this.player;
    const f = this.flame;
    const x = Math.max(b.left, Math.min(b.right - p.w, p.x));
    if (x !== p.x) {
      p.x = x;
      if (p.leaping) p.leapStuck = 99;
      else p.vx = 0;
    }
    // A flame left outside when the arena closes comes back by itself.
    const out = f.x < b.left + 4 || f.x > b.right - 4;
    if (out && !p.leaping && (f.state === 'fly' || f.state === 'hover')) {
      f.state = 'return';
      this.emit('return', f.x, f.y);
    }
  }

  private blocksFlame(x: number, y: number): boolean {
    const b = this.boss;
    if (b?.fighting && (x < b.left + 5 || x > b.right - 5)) return true;
    const t = this.tileAt(x, y);
    if (t === T.ground || t === T.brick) return true;
    if (x < 4 || x > this.level.w * TILE - 4) return true;
    return this.gateAt({ x: x - 2, y: y - 2, w: 4, h: 4 });
  }

  // --- Light ---------------------------------------------------------------

  private collectLights(): void {
    const list: Glow[] = [];
    const f = this.flame;
    if (f.state !== 'gone' && this.outTimer === 0)
      list.push({ x: f.x, y: f.y, r: f.r, bright: f.state !== 'held' });
    for (const e of this.entities)
      if (e instanceof Light && e.lit)
        list.push({ x: e.cx, y: e.ly, r: e.radius, bright: true });
    this.glow = list;
  }
  lights(): readonly Glow[] {
    return this.glow;
  }
  litAt(x: number, y: number): boolean {
    for (const l of this.glow) {
      const dx = l.x - x;
      const dy = l.y - y;
      if (dx * dx + dy * dy < l.r * l.r) return true;
    }
    return false;
  }
  brightAt(x: number, y: number): boolean {
    for (const l of this.glow) {
      if (!l.bright) continue;
      const dx = l.x - x;
      const dy = l.y - y;
      if (dx * dx + dy * dy < l.r * l.r) return true;
    }
    return false;
  }

  // --- Terrain -------------------------------------------------------------

  tile(tx: number, ty: number): number {
    const { w, h, tiles } = this.level;
    if (tx < 0 || tx >= w) return T.ground;
    if (ty < 0 || ty >= h) return T.air;
    return tiles[ty * w + tx]!;
  }
  tileAt(x: number, y: number): number {
    return this.tile(Math.floor(x / TILE), Math.floor(y / TILE));
  }

  /** Glimmer or shadow that is solid right now, ignoring ghosts. */
  lightTileSolid(kind: number, tx: number, ty: number): boolean {
    const lit = this.litAt(tx * TILE + 8, ty * TILE + 8);
    return kind === T.glimmer ? lit : !lit;
  }

  private solidTile(tx: number, ty: number): boolean {
    const t = this.tile(tx, ty);
    if (t === T.ground || t === T.brick) return true;
    if (t !== T.glimmer && t !== T.shadow) return false;
    if (this.ghosts.includes(ty * this.level.w + tx)) return false;
    return this.lightTileSolid(t, tx, ty);
  }

  /**
   * Light blocks that already overlap the player just turned solid around
   * them. They stay passable until the player has left.
   */
  private findGhosts(): void {
    const p = this.player;
    this.ghosts = [];
    const x1 = Math.floor((p.x + p.w - 0.01) / TILE);
    const y1 = Math.floor((p.y + p.h - 0.01) / TILE);
    for (let ty = Math.floor(p.y / TILE); ty <= y1; ty++)
      for (let tx = Math.floor(p.x / TILE); tx <= x1; tx++) {
        const t = this.tile(tx, ty);
        if (t === T.glimmer || t === T.shadow)
          this.ghosts.push(ty * this.level.w + tx);
      }
  }

  private gateAt(r: { x: number; y: number; w: number; h: number }): boolean {
    for (const e of this.entities)
      if (e.type === 'Gate' && !(e as Gate).open && overlaps(e, r)) return true;
    return false;
  }

  solidRect(
    x: number,
    y: number,
    w: number,
    h: number,
    ledges: boolean,
    vy: number
  ): boolean {
    const x1 = Math.floor((x + w - 0.01) / TILE);
    const y1 = Math.floor((y + h - 0.01) / TILE);
    for (let ty = Math.floor(y / TILE); ty <= y1; ty++)
      for (let tx = Math.floor(x / TILE); tx <= x1; tx++) {
        if (this.solidTile(tx, ty)) return true;
        if (
          ledges &&
          this.tile(tx, ty) === T.ledge &&
          y + h - ty * TILE <= Math.max(5, vy + 1)
        )
          return true;
      }
    return this.gateAt({ x, y, w, h });
  }
  solidAt(x: number, y: number, ledges: boolean): boolean {
    const tx = Math.floor(x / TILE);
    const ty = Math.floor(y / TILE);
    return (
      this.solidTile(tx, ty) ||
      (ledges && this.tile(tx, ty) === T.ledge) ||
      this.gateAt({ x, y, w: 0.1, h: 0.1 })
    );
  }
  /** Ground that no light can take away. */
  firmAt(x: number, y: number): boolean {
    const t = this.tileAt(x, y);
    return t === T.ground || t === T.brick || t === T.ledge;
  }
  deadlyAt(x: number, y: number): boolean {
    const t = this.tileAt(x, y);
    return t === T.thorns || t === T.ink;
  }
  /** Top of a one-way ledge crossed by falling `by` pixels, or null. */
  ledgeUnder(p: Player, by: number, ignore: boolean): number | null {
    if (ignore) return null;
    const bottom = p.y + p.h;
    const ty = Math.floor((bottom + by) / TILE);
    const top = ty * TILE;
    if (bottom > top + 0.01) return null;
    const x1 = Math.floor((p.x + p.w - 0.01) / TILE);
    for (let tx = Math.floor(p.x / TILE); tx <= x1; tx++)
      if (this.tile(tx, ty) === T.ledge) return top;
    return null;
  }
  moverUnder(p: Player, by: number, current: number): number {
    if (p.dropThrough > 0) return -1;
    const bottom = p.y + p.h;
    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i]!;
      if (e.type !== 'Mover') continue;
      if (p.x + p.w <= e.x || p.x >= e.x + e.w) continue;
      const my = (e as Mover).my;
      const slack = i === current ? 3 : 0.01;
      if (bottom <= e.y - Math.min(0, my) + slack + 1 && bottom + by >= e.y - 1)
        if (bottom - e.y < 6) return i;
    }
    return -1;
  }
  windAt(x: number, y: number): { x: number; y: number } {
    let vx = 0;
    let vy = 0;
    for (const e of this.entities)
      if (
        e.type === 'Wind' &&
        x > e.x &&
        x < e.x + e.w &&
        y > e.y &&
        y < e.y + e.h
      ) {
        const s = (e as Wind).strength(this.tick);
        vx += (e as Wind).vx * s;
        vy += (e as Wind).vy * s;
      }
    return { x: vx, y: vy };
  }

  // --- Rules ---------------------------------------------------------------

  /** Contact between the player and an enemy. */
  meet(e: Entity): void {
    const p = this.player;
    if (e.gone || this.outTimer > 0 || !overlaps(e, p)) return;
    if (p.leaping) {
      if (e.type === 'Shade') {
        (e as Shade).stunned = 90;
        this.emit('knock', e.cx, e.cy);
      } else {
        e.gone = true;
        this.emit('knock', e.cx, e.cy, e.type === 'Snuffler' ? 1 : 0);
      }
      return;
    }
    if (e.type === 'Shade') {
      if ((e as Shade).stunned === 0) this.hurt(e.cx, 1);
      return;
    }
    const falling = p.vy > 0.2 && p.y + p.h - e.y < 9 + p.vy;
    if (e.type === 'Snuffler' && (e as Snuffler).hidden > 0) {
      if (falling) {
        p.bounce(true);
        this.refill();
        (e as Snuffler).bounced = 14;
        this.emit('spring', e.cx, e.y);
      }
      return;
    }
    if (falling) {
      p.bounce(false);
      this.refill();
      e.gone = true;
      this.emit('stomp', e.cx, e.cy, e.type === 'Snuffler' ? 1 : 0);
    } else this.hurt(e.cx, 1);
  }

  hurt(fromX: number, n: number): void {
    const p = this.player;
    if (p.invulnerable > 0 || p.leaping || this.won || this.outTimer > 0)
      return;
    p.wax -= n;
    this.hits++;
    p.invulnerable = PLAYER.invulnerable;
    p.stunned = 14;
    p.vx = (p.cx < fromX ? -1 : 1) * 2.2;
    p.vy = -2.8;
    p.grounded = false;
    p.ride = -1;
    p.rising = false;
    this.emit('hurt', p.cx, p.cy, p.wax);
    if (p.wax <= 0) this.goOut('out');
  }

  private goOut(kind: 'hazard' | 'out'): void {
    this.outKind = kind;
    this.outTimer = kind === 'out' ? OUT_PAUSE : HAZARD_PAUSE;
    this.player.leaping = false;
    if (kind === 'out') {
      this.outs++;
      this.emit('out', this.player.cx, this.player.cy);
    }
  }

  private checkHazards(): void {
    const p = this.player;
    if (p.y > this.level.h * TILE + 8) {
      this.hazard();
      return;
    }
    if (p.leaping) return;
    const x0 = Math.floor((p.x + 2) / TILE);
    const x1 = Math.floor((p.x + p.w - 2) / TILE);
    const y1 = Math.floor((p.y + p.h - 0.01) / TILE);
    for (let ty = Math.floor((p.y + 3) / TILE); ty <= y1; ty++)
      for (let tx = x0; tx <= x1; tx++) {
        const t = this.tile(tx, ty);
        if (t !== T.thorns && t !== T.ink) continue;
        // Thorns only fill the lower or upper half of their tile.
        const up = this.isFirm(tx, ty - 1) && !this.isFirm(tx, ty + 1);
        const top = ty * TILE + (up ? 0 : t === T.ink ? 6 : 7);
        const bottom = ty * TILE + (up ? 9 : 16);
        if (p.y + p.h > top && p.y < bottom) {
          this.hazard();
          return;
        }
      }
  }
  private isFirm(tx: number, ty: number): boolean {
    const t = this.tile(tx, ty);
    return t === T.ground || t === T.brick;
  }

  private hazard(): void {
    const p = this.player;
    p.leaping = false;
    p.wax--;
    this.hits++;
    this.emit('hurt', p.cx, Math.min(p.cy, this.level.h * TILE), p.wax);
    this.goOut(p.wax <= 0 ? 'out' : 'hazard');
  }

  private comeBack(): void {
    const old = this.player;
    const out = this.outKind === 'out';
    const at = out ? this.checkpoint : { x: old.safeX, y: old.safeY };
    const p = new Player(at.x, at.y);
    p.face = old.face;
    p.wax = out ? this.maxWax : old.wax;
    if (out) this.owed = 0;
    p.invulnerable = 70;
    this.player = p;
    const f = this.flame;
    f.state = 'held';
    f.charged = true;
    f.r = FLAME.heldRadius;
    this.holdFlame();
    if (out) {
      const kept = new Map(
        this.entities.filter(e => LASTING.has(e.type)).map(e => [e.id, e])
      );
      this.entities = this.level.entities
        .map((d, i) => kept.get(i) ?? create(d, i))
        .filter((e): e is Entity => e !== null);
    }
    this.emit('respawn', p.cx, p.cy);
  }

  checkGates(group: number): void {
    const open = this.entities.every(
      e =>
        e.type !== 'Brazier' || (e as Light).group !== group || (e as Light).lit
    );
    if (!open) return;
    for (const e of this.entities)
      if (
        e.type === 'Gate' &&
        (e as Gate).group === group &&
        !(e as Gate).open
      ) {
        (e as Gate).open = true;
        (e as Gate).openAt = this.tick;
        this.emit('gate', e.cx, e.cy);
      }
  }

  win(): void {
    if (this.won) return;
    this.won = true;
    this.wonAt = this.tick;
  }
}
