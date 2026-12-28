import { choices, type Rnd, type Task } from '../../core/tasks.ts';

/**
 * The rules of "Popcorn". A popcorn bounces by itself, from the pot up to the
 * moon; the child steers. On every floor it only hops until the child decides
 * to jump for one of the three plates with answers. The right one shoots it far up, a wrong one breaks and it drops to the safe
 * ground right below. Nothing is ever lost but height.
 */

export const DT = 1 / 60;
export const WIDTH = 10;
export const FLOORS = 24;
/**
 * Height from one floor to the next: after a right answer the flight nearly
 * reaches it, so that the next task is only a step or two away.
 */
export const FLOOR = 12;
/** Height of the plates above the ground of their floor. */
export const PLATE = 3;
const GRAVITY = 25;
const BOUNCE = 13.8;
/** Small hops while there is a task to think about. */
const HOP = 6.5;
const SPRING = 18.5;
const POP = 20.5;
const SPEED = 8.5;
export const RADIUS = 0.5;

export type PadKind =
  'ground' | 'cloth' | 'spoon' | 'chip' | 'pudding' | 'plate';
export interface Pad {
  kind: PadKind;
  x: number;
  y: number;
  /** Half the width. */
  w: number;
  /** How far a spoon swings to each side. */
  swing: number;
  phase: number;
  /** Counts up once it is broken. */
  broken: number;
  /** Counts down after a landing, for the picture. */
  dip: number;
  answer?: number;
}
export interface Sweet {
  x: number;
  y: number;
  gone: boolean;
}
export type Event =
  | { is: 'bounce'; pad: Pad }
  | { is: 'right'; pad: Pad; clean: boolean; floor: number }
  | { is: 'wrong'; pad: Pad; task: Task }
  | { is: 'break' | 'sweet' | 'spring' | 'moon' }
  | { is: 'task'; task: Task };

export interface Teacher {
  next(): Task;
  answer(t: Task, value: number): boolean;
}

export class Climb {
  time = 0;
  x = WIDTH / 2;
  y: number;
  vy = BOUNCE;
  vx = 0;
  /** -1 to 1. */
  steer = 0;
  /** Goes to this place instead, if set. */
  aim: number | null = null;
  floor: number;
  task: Task;
  /** Has touched the ground of this floor; only then do the plates hold. */
  settled = false;
  private wanted = false;
  /** The current task was answered wrongly before. */
  missed = false;
  sweets = 0;
  mistakes = 0;
  done = false;
  /** Highest point so far, and the bottom of what can be reached again. */
  top: number;
  pads: Pad[] = [];
  candy: Sweet[] = [];
  events: Event[] = [];
  private teacher: Teacher;
  private rnd: Rnd;

  constructor(teacher: Teacher, floor = 0, rnd: Rnd = Math.random) {
    this.teacher = teacher;
    this.rnd = rnd;
    this.floor = Math.min(floor, FLOORS - 1);
    this.y = this.floor * FLOOR + 0.5;
    this.top = this.y;
    this.ground(this.floor);
    this.task = teacher.next();
    this.plates();
    this.events.push({ is: 'task', task: this.task });
  }

  private pad(kind: PadKind, x: number, y: number, w: number): Pad {
    const p: Pad = {
      kind,
      x,
      y,
      w,
      swing: 0,
      phase: this.rnd() * 6,
      broken: 0,
      dip: 0
    };
    this.pads.push(p);
    return p;
  }

  private ground(floor: number): void {
    this.pad('ground', WIDTH / 2, floor * FLOOR, WIDTH / 2 + 1);
  }

  private plates(): void {
    const y = this.floor * FLOOR + PLATE;
    const answers = choices(this.task, 3, this.rnd);
    answers.forEach((v, i) => {
      this.pad('plate', 1.75 + i * 3.25, y, 1.35).answer = v;
    });
  }

  /** The way from the plates of this floor to the ground of the next one. */
  private way(from: number): void {
    const end = (from + 1) * FLOOR;
    const hard = from / FLOORS;
    const start = from * FLOOR + PLATE;
    // Steps of nearly the same height, all of them lower than a bounce.
    const n = Math.ceil((end - start) / 2.6);
    let last = -1;
    for (let i = 1; i < n; i++) {
      const y = start + (i * (end - start)) / n + (this.rnd() - 0.5) * 0.4;
      const x = 1.4 + this.rnd() * (WIDTH - 2.8);
      let kind: PadKind = 'cloth';
      const r = this.rnd();
      if (r < 0.12) kind = 'pudding';
      else if (r < 0.12 + 0.1 + hard * 0.3) kind = 'spoon';
      else if (r < 0.3 + hard * 0.55 && last !== 2) kind = 'chip';
      const p = this.pad(kind, x, y, kind === 'chip' ? 1 : 1.3 - hard * 0.25);
      if (kind === 'spoon') {
        p.x = WIDTH / 2;
        p.swing = 1.5 + this.rnd() * 1.8;
      }
      // Next to a chip there is always something that lasts.
      if (kind === 'chip')
        this.pad('cloth', x < WIDTH / 2 ? x + 4 : x - 4, y - 0.5, 1.1);
      last = kind === 'chip' ? 2 : 0;
      if (this.rnd() < 0.55)
        this.candy.push({ x: p.x, y: y + 1.5, gone: false });
    }
  }

  /** Jump for a plate at the next touch of the ground. */
  jump(): void {
    this.wanted = true;
  }

  /** Where a pad is now; spoons swing. */
  at(p: Pad): number {
    return p.swing ? p.x + Math.sin(this.time * 1.3 + p.phase) * p.swing : p.x;
  }

  step(): void {
    if (this.done) return;
    this.time += DT;
    let wish = this.steer;
    if (this.aim !== null) {
      const d = this.aim - this.x;
      wish = Math.max(-1, Math.min(1, d * 1.6));
    }
    this.vx += (wish * SPEED - this.vx) * 0.2;
    this.x = Math.max(RADIUS, Math.min(WIDTH - RADIUS, this.x + this.vx * DT));
    const before = this.y;
    this.vy = Math.max(-19, this.vy - GRAVITY * DT);
    this.y += this.vy * DT;
    this.top = Math.max(this.top, this.y);

    for (const p of this.pads) {
      p.dip = Math.max(0, p.dip - DT * 4);
      if (p.broken) p.broken += DT;
    }
    for (const s of this.candy)
      if (!s.gone && Math.hypot(s.x - this.x, s.y - this.y - RADIUS) < 0.95) {
        s.gone = true;
        this.sweets++;
        this.events.push({ is: 'sweet' });
      }
    if (this.vy <= 0) {
      let hit: Pad | null = null;
      for (const p of this.pads)
        if (
          !p.broken &&
          (p.answer === undefined || this.settled) &&
          before >= p.y &&
          this.y <= p.y &&
          Math.abs(this.x - this.at(p)) < p.w + RADIUS * 0.55 &&
          (!hit || p.y > hit.y)
        )
          hit = p;
      if (hit) this.land(hit);
    }
    // What lies far below or has fallen is out of the game.
    const low = this.floor * FLOOR - 24;
    this.pads = this.pads.filter(p => p.y > low && p.broken < 1.2);
    this.candy = this.candy.filter(s => !s.gone && s.y > low);
  }

  private land(p: Pad): void {
    this.y = p.y;
    p.dip = 1;
    this.vy = BOUNCE;
    if (p.kind === 'plate' && p.answer !== undefined) this.choose(p);
    else if (p.kind === 'pudding') {
      this.vy = SPRING;
      this.events.push({ is: 'spring' });
    } else if (p.kind === 'chip') {
      p.broken = DT;
      this.events.push({ is: 'break' });
    } else {
      if (p.y === this.floor * FLOOR && this.floor < FLOORS) {
        // A jump asked for on the way up is no answer yet.
        if (!this.wanted || !this.settled) this.vy = HOP;
        this.settled = true;
      }
      this.wanted = false;
      this.events.push({ is: 'bounce', pad: p });
    }
  }

  private choose(p: Pad): void {
    const value = p.answer!;
    // The first answer counts; after a mistake the solution was on show.
    const ok = this.missed
      ? value === this.task.result
      : this.teacher.answer(this.task, value);
    if (!ok) {
      this.mistakes++;
      this.missed = true;
      p.broken = DT;
      this.vy = 0;
      this.events.push({ is: 'wrong', pad: p, task: this.task });
      return;
    }
    const clean = !this.missed;
    if (clean) this.vy = POP;
    this.missed = false;
    // The plates stay as ordinary steps.
    for (const q of this.pads)
      if (q.kind === 'plate' && q !== p && q.answer !== undefined)
        q.broken ||= DT;
    delete p.answer;
    this.events.push({ is: 'right', pad: p, clean, floor: this.floor });
    this.way(this.floor);
    this.floor++;
    this.settled = false;
    this.ground(this.floor);
    if (this.floor >= FLOORS) return;
    this.task = this.teacher.next();
    this.plates();
    this.events.push({ is: 'task', task: this.task });
  }

  /** The last ground is the moon. */
  arrived(): boolean {
    if (
      !this.done &&
      this.floor >= FLOORS &&
      this.y >= FLOORS * FLOOR &&
      this.vy <= 0 &&
      this.y < FLOORS * FLOOR + 0.6
    ) {
      this.done = true;
      this.events.push({ is: 'moon' });
    }
    return this.done;
  }
}
