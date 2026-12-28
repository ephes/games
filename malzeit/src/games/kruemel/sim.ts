import { choices, type Rnd, type Task } from '../../core/tasks.ts';

/**
 * The rules of "Krümelklau". Ants steal biscuits from a picnic blanket. The
 * biscuit with the right number has to be carried home; now and then lemonade
 * floods the blanket, and then only the nest and upturned cups are dry. A cat
 * sleeps on a cushion in the corner; a theft wakes it, and it runs after the
 * biscuit until the thief is home, below a cup, or it has got the biscuit.
 */

export const DT = 1 / 60;
export const W = 20;
export const H = 26;
export const NEST = { x: W / 2, y: H - 2.2, r: 2 };
export const CUP = 1.5;
export const CUSHION = { x: W - 3, y: 5.8 };
/** So close the cat catches the thief. */
const PAW = 1.5;
/** So long after turning back it still runs out again for a thief. */
const CALM = 5;
/** Seconds the lemonade needs across the blanket. */
export const FLOOD = 2.8;
/** Seconds of warning before it comes. */
export const WARN = 6;

export interface Level {
  name: string;
  /** Biscuits to bring home. */
  goal: number;
  answers: number;
  /** Seconds between two floods. */
  calm: number;
  things: number;
  beetles: number;
  /** Metres a second of the cat; a thief with a biscuit makes 5.6. */
  cat: number;
  /** Seconds it needs to wake up. */
  sleepy: number;
}
export const LEVELS: Level[] = [
  {
    name: 'Wiese hinterm Haus',
    goal: 8,
    answers: 3,
    calm: 26,
    things: 2,
    beetles: 0,
    cat: 3.6,
    sleepy: 2.4
  },
  {
    name: 'Am Badesee',
    goal: 8,
    answers: 4,
    calm: 24,
    things: 4,
    beetles: 0,
    cat: 4.1,
    sleepy: 2
  },
  {
    name: 'Unterm Kirschbaum',
    goal: 10,
    answers: 4,
    calm: 22,
    things: 5,
    beetles: 1,
    cat: 4.5,
    sleepy: 1.7
  },
  {
    name: 'Geburtstags\u00adfest',
    goal: 10,
    answers: 5,
    calm: 20,
    things: 6,
    beetles: 2,
    cat: 4.8,
    sleepy: 1.5
  },
  {
    name: 'Mondschein\u00adpicknick',
    goal: 12,
    answers: 5,
    calm: 18,
    things: 7,
    beetles: 3,
    cat: 5.1,
    sleepy: 1.3
  }
];

export interface Spot {
  x: number;
  y: number;
}
export interface Thing extends Spot {
  r: number;
  look: number;
}
export interface Biscuit extends Spot {
  value: number;
  gone: boolean;
  /** Was thrown onto it by a beetle; counts only after stepping off. */
  stale: boolean;
}
export interface Beetle extends Spot {
  from: Spot;
  to: Spot;
  phase: number;
  turn: number;
}
export interface Cat extends Spot {
  mood: 'sleeps' | 'wakes' | 'hunts' | 'returns';
  /** Seconds in this mood. */
  since: number;
  turn: number;
}
export type Event =
  | { is: 'task'; task: Task }
  | { is: 'pick'; clean: boolean }
  | { is: 'wrong'; task: Task; at: Spot }
  | { is: 'home'; clean: boolean; brought: number }
  | {
      is:
        | 'sugar'
        | 'warn'
        | 'flood'
        | 'washed'
        | 'bump'
        | 'cat'
        | 'caught'
        | 'done';
    };

export interface Teacher {
  next(): Task;
  answer(t: Task, value: number, o: { ms?: number }): boolean;
}

export const RADIUS = 0.55;
/** So close a biscuit is taken; paths between two of them stay open. */
export const PICK = 1;
const FAST = 7;
const LADEN = 5.6;

const dist = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.y - b.y);

export class Raid {
  readonly level: Level;
  time = 0;
  x = NEST.x;
  y = NEST.y;
  /** Direction of view, in radians. */
  turn = -Math.PI / 2;
  moving = false;
  /** Wish from the keys, each -1 to 1. */
  dx = 0;
  dy = 0;
  /** Walks to this place instead, if set. */
  aim: Spot | null = null;
  ants = 3;
  brought = 0;
  mistakes = 0;
  washed = 0;
  caught = 0;
  sugar = 0;
  carrying: Biscuit | null = null;
  task!: Task;
  missed = false;
  /** The right one was found; it may have to be fetched a second time. */
  found = false;
  since = 0;
  biscuits: Biscuit[] = [];
  cups: Spot[] = [];
  things: Thing[] = [];
  grains: Spot[] = [];
  beetles: Beetle[] = [];
  cat: Cat = { ...CUSHION, mood: 'sleeps', since: 0, turn: Math.PI / 2 };
  /** Seconds until the next flood; below zero it is running. */
  flood: number;
  /** Cannot walk for this long. */
  dizzy = 0;
  done = false;
  /** Where it has been, for the ants behind. Newest first. */
  trail: Spot[] = [];
  events: Event[] = [];
  private hitByFlood = false;
  private teacher: Teacher;
  private rnd: Rnd;

  constructor(level: number, teacher: Teacher, rnd: Rnd = Math.random) {
    this.level = LEVELS[level]!;
    this.teacher = teacher;
    this.rnd = rnd;
    this.flood = this.level.calm + 6;
    this.lay();
    this.ask();
  }

  // --- The blanket ---------------------------------------------------------------

  private free(p: Spot, gap: number): boolean {
    return (
      dist(p, NEST) > NEST.r + 2 &&
      dist(p, CUSHION) > 2 + gap &&
      this.cups.every(c => dist(p, c) > CUP + gap) &&
      this.things.every(t => dist(p, t) > t.r + gap) &&
      this.biscuits.every(b => dist(p, b) > 1.6 + gap)
    );
  }
  /** A free place; asks for less room if there is none. */
  private place(gap: number, top = 1.8, bottom = H - 5): Spot {
    for (let n = 0; ; n++) {
      const p = {
        x: 1.6 + this.rnd() * (W - 3.2),
        y: top + this.rnd() * (bottom - top)
      };
      if (this.free(p, gap * Math.min(1, Math.max(0, 1.5 - n / 300)))) return p;
      if (n > 450) return p;
    }
  }

  private lay(): void {
    // One cup in each part of the blanket, so that none is ever far away.
    for (const [x, y] of [
      [5, 6],
      [15, 11],
      [6, 14.5],
      [14.5, 18.4]
    ] as const)
      this.cups.push({
        x: x + (this.rnd() - 0.5) * 3,
        y: y + (this.rnd() - 0.5) * 2.4
      });
    for (let i = 0; i < this.level.things; i++) {
      const r = 0.9 + this.rnd() * 0.7;
      const p = this.place(r + 1.4);
      this.things.push({ ...p, r, look: Math.floor(this.rnd() * 9) });
    }
    for (let i = 0; i < this.level.beetles; i++) {
      const y = 5 + ((H - 13) * (i + 0.5)) / this.level.beetles;
      this.beetles.push({
        from: { x: 2, y: y + this.rnd() * 2 },
        to: { x: W - 2, y: y - this.rnd() * 2 },
        x: 2,
        y,
        phase: this.rnd() * 6,
        turn: 0
      });
    }
    for (let i = 0; i < 14; i++) this.grains.push(this.place(0.6));
  }

  private ask(): void {
    this.task = this.teacher.next();
    this.missed = false;
    this.found = false;
    this.since = this.time;
    this.biscuits = [];
    for (const value of choices(this.task, this.level.answers, this.rnd))
      this.biscuits.push({
        ...this.place(1.7),
        value,
        gone: false,
        stale: false
      });
    while (this.grains.length < 10) this.grains.push(this.place(0.6));
    this.events.push({ is: 'task', task: this.task });
  }

  // --- One step -----------------------------------------------------------------------

  get home(): boolean {
    return dist(this, NEST) < NEST.r;
  }
  get dry(): boolean {
    return this.home || this.cups.some(c => dist(this, c) < CUP - 0.1);
  }
  /** Front of the lemonade, or null while it is calm. */
  get front(): number | null {
    return this.flood < 0 ? (-this.flood / FLOOD) * (H + 5) - 2.5 : null;
  }

  step(): void {
    if (this.done) return;
    this.time += DT;
    this.dizzy = Math.max(0, this.dizzy - DT);
    this.walk();
    for (const b of this.beetles) {
      const t = (Math.sin(this.time * 0.55 + b.phase) + 1) / 2;
      const x = b.from.x + (b.to.x - b.from.x) * t;
      const y = b.from.y + (b.to.y - b.from.y) * t;
      b.turn = Math.atan2(y - b.y, x - b.x);
      b.x = x;
      b.y = y;
      if (this.dizzy <= 0 && dist(this, b) < 1.25 && !this.dry) {
        this.tumble(b);
        this.events.push({ is: 'bump' });
      }
    }
    this.guard();
    this.stream();
    this.grains = this.grains.filter(g => {
      if (dist(g, this) > 0.9) return true;
      this.sugar++;
      this.events.push({ is: 'sugar' });
      return false;
    });
    if (this.carrying) {
      if (this.home) this.deliver();
      return;
    }
    if (this.dizzy > 0) return;
    for (const b of this.biscuits) {
      if (b.gone) continue;
      if (dist(b, this) >= PICK) b.stale = false;
      else if (!b.stale) {
        this.take(b);
        break;
      }
    }
  }

  private walk(): void {
    let dx = this.dx;
    let dy = this.dy;
    if (this.aim) {
      dx = this.aim.x - this.x;
      dy = this.aim.y - this.y;
      if (Math.hypot(dx, dy) < 0.25) dx = dy = 0;
    }
    const len = Math.hypot(dx, dy);
    this.moving = len > 0.01 && this.dizzy <= 0;
    if (!this.moving) return;
    const v = (this.carrying ? LADEN : FAST) * DT;
    this.x += (dx / len) * Math.min(v, this.aim ? len : v);
    this.y += (dy / len) * Math.min(v, this.aim ? len : v);
    const want = Math.atan2(dy, dx);
    this.turn +=
      Math.atan2(Math.sin(want - this.turn), Math.cos(want - this.turn)) * 0.25;
    // A little to the side, so that nobody gets stuck head-on.
    for (const t of this.things) {
      if (dist(this, t) >= t.r + RADIUS) continue;
      const side = Math.sign(dx * (this.y - t.y) - dy * (this.x - t.x)) || 1;
      this.x += (-dy / len) * side * v * 0.7;
      this.y += (dx / len) * side * v * 0.7;
    }
    this.keepOff();
    const last = this.trail[0];
    if (!last || dist(last, this) > 0.12) {
      this.trail.unshift({ x: this.x, y: this.y });
      if (this.trail.length > 400) this.trail.pop();
    }
  }

  /** Slides around what stands on the blanket. */
  private keepOff(): void {
    for (const t of this.things) {
      const d = dist(this, t);
      const min = t.r + RADIUS;
      if (d >= min || d === 0) continue;
      this.x = t.x + ((this.x - t.x) / d) * min;
      this.y = t.y + ((this.y - t.y) / d) * min;
    }
    this.x = Math.max(0.6, Math.min(W - 0.6, this.x));
    this.y = Math.max(0.6, Math.min(H - 0.6, this.y));
  }

  /** Loses the biscuit and is thrown back. */
  private tumble(from: Spot): void {
    this.dizzy = 1;
    this.drop();
    const a = Math.atan2(this.y - from.y, this.x - from.x);
    this.x += Math.cos(a) * 1.2;
    this.y += Math.sin(a) * 1.2;
    this.keepOff();
    for (const c of this.biscuits) c.stale = dist(c, this) < PICK;
  }

  private guard(): void {
    const c = this.cat;
    const mood = (m: Cat['mood']): void => {
      c.mood = m;
      c.since = 0;
    };
    c.since += DT;
    if (c.mood === 'wakes') {
      if (!this.carrying) mood('returns');
      else if (c.since > this.level.sleepy) mood('hunts');
      return;
    }
    // Cats do not like lemonade either.
    if (c.mood === 'hunts' && (!this.carrying || this.dry || this.flood < WARN))
      mood('returns');
    // Out of the cup again with the biscuit, and the cat has seen it.
    if (
      c.mood === 'returns' &&
      this.carrying &&
      !this.dry &&
      c.since > 0.6 &&
      c.since < CALM &&
      this.flood > WARN + 1
    )
      mood('hunts');
    if (c.mood === 'sleeps') return;
    const to = c.mood === 'hunts' ? this : CUSHION;
    const d = dist(c, to);
    if (c.mood === 'returns' && d < 0.1) {
      mood('sleeps');
      return;
    }
    const v = Math.min(d, this.level.cat * DT);
    if (d > 0) {
      c.x += ((to.x - c.x) / d) * v;
      c.y += ((to.y - c.y) / d) * v;
      c.turn = Math.atan2(to.y - c.y, to.x - c.x);
    }
    if (c.mood === 'hunts' && this.dizzy <= 0 && dist(c, this) < PAW) {
      this.caught++;
      this.tumble(c);
      this.events.push({ is: 'caught' });
      mood('returns');
    }
  }

  private stream(): void {
    const before = this.flood;
    this.flood -= DT;
    if (before > WARN && this.flood <= WARN) this.events.push({ is: 'warn' });
    if (before >= 0 && this.flood < 0) {
      this.hitByFlood = false;
      this.events.push({ is: 'flood' });
    }
    const front = this.front;
    if (front !== null && !this.hitByFlood && !this.dry)
      if (this.y < front && this.y > front - 5) {
        this.hitByFlood = true;
        this.washed++;
        this.ants = Math.max(0, this.ants - 1);
        this.drop();
        this.x = NEST.x;
        this.y = NEST.y - 0.5;
        this.trail = [];
        this.dizzy = 1.2;
        this.events.push({ is: 'washed' });
      }
    if (this.flood < -FLOOD) this.flood = this.level.calm;
  }

  private take(b: Biscuit): void {
    const ms = (this.time - this.since) * 1000;
    // Walking takes time as well, so only a very long search counts as slow.
    const ok =
      this.missed || this.found
        ? b.value === this.task.result
        : this.teacher.answer(this.task, b.value, { ms: ms - 6000 });
    b.gone = true;
    if (ok) {
      this.carrying = b;
      this.found = true;
      if (this.cat.mood === 'sleeps' || this.cat.mood === 'returns') {
        this.cat.mood = 'wakes';
        this.cat.since = 0;
        this.events.push({ is: 'cat' });
      }
      this.events.push({ is: 'pick', clean: !this.missed });
      return;
    }
    this.mistakes++;
    this.missed = true;
    this.events.push({ is: 'wrong', task: this.task, at: { x: b.x, y: b.y } });
  }

  /** Lets go of the biscuit; it lies where it was at first. */
  private drop(): void {
    if (!this.carrying) return;
    this.carrying.gone = false;
    this.carrying = null;
  }

  private deliver(): void {
    this.carrying = null;
    this.brought++;
    if (!this.missed) this.ants += 1;
    this.events.push({
      is: 'home',
      clean: !this.missed,
      brought: this.brought
    });
    if (this.brought >= this.level.goal) {
      this.done = true;
      this.events.push({ is: 'done' });
    } else this.ask();
  }

  get stars(): number {
    const slips = this.mistakes + this.washed + this.caught;
    return slips <= 1 ? 3 : slips <= 4 ? 2 : 1;
  }
}
