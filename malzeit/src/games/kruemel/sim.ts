import { choices, type Rnd, type Task } from '../../core/tasks.ts';

/**
 * The rules of "Krümelklau". Ants steal biscuits from a picnic blanket. The
 * biscuits with the right numbers are piled up and carried home; the higher the
 * pile, the better the reward, the slower the thief and the lighter the sleep
 * of the cat. When the cat lifts its head, whoever stands still is safe and
 * whoever walks with biscuits is hunted, until home, below a cup, or caught.
 * When all biscuits are home, the ants carry the sleeping cat away, cushion and
 * all, and keep it asleep with the right biscuits. On later blankets lemonade
 * floods everything now and then; only the nest and upturned cups are dry.
 */

export const DT = 1 / 60;
export const W = 20;
export const H = 26;
export const NEST = { x: W / 2, y: H - 2.2, r: 2 };
export const CUP = 1.5;
export const CUSHION = { x: W - 3, y: 5.8 };
/** So close the cat catches the thief. */
const PAW = 1.7;
/** Seconds the cat stirs before it looks, and seconds it looks. */
export const STIR = 1.2;
export const PEEK = 1.6;
/** Seconds of the look in which nobody is seen yet. */
const GRACE = 0.35;
/** Seconds it crouches before it runs, and until it is out of breath. */
const CROUCH = 0.5;
const BREATH = 7;
const MUNCH = 1.5;
/** Metres a second on the way back to its cushion. */
const STROLL = 5;
/** Seconds the ants wait with the cushion so that a new task can be read. */
const READ = 0.8;
/** Biscuits that keep the cat asleep while it is carried away. */
export const TREATS = 3;
const LANES = [4, 10, 16];
const ROWS = [10.8, 15.2, 19.4];
/** Seconds the lemonade needs across the blanket. */
export const FLOOD = 2.8;
/** Seconds of warning before it comes. */
export const WARN = 6;

export interface Level {
  name: string;
  /** Biscuits to bring home. */
  goal: number;
  answers: number;
  /** Seconds between two floods; none at all if infinite. */
  calm: number;
  things: number;
  beetles: number;
  /** Metres a second of the hunting cat; a thief makes 5.6 at best, so
   * only a head start and a cup close by help. */
  cat: number;
  /** Seconds the cat sleeps on after a theft. */
  nap: number;
}
export const LEVELS: Level[] = [
  {
    name: 'Wiese hinterm Haus',
    goal: 8,
    answers: 3,
    calm: Infinity,
    things: 2,
    beetles: 0,
    cat: 9,
    nap: 5.6
  },
  {
    name: 'Am Badesee',
    goal: 8,
    answers: 4,
    calm: 27,
    things: 4,
    beetles: 0,
    cat: 10,
    nap: 5.4
  },
  {
    name: 'Unterm Kirschbaum',
    goal: 10,
    answers: 4,
    calm: 26,
    things: 5,
    beetles: 1,
    cat: 10.6,
    nap: 5.2
  },
  {
    name: 'Geburtstags\u00adfest',
    goal: 10,
    answers: 5,
    calm: 25,
    things: 6,
    beetles: 2,
    cat: 11.2,
    nap: 5
  },
  {
    name: 'Mondschein\u00adpicknick',
    goal: 12,
    answers: 5,
    calm: 24,
    things: 7,
    beetles: 3,
    cat: 11.8,
    nap: 4.8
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
  /** A wrong one it was thrown onto; counts only after stepping off. */
  stale: boolean;
}
/** A biscuit on the back of the ant. */
export interface Loot {
  value: number;
  /** Found without a mistake. */
  clean: boolean;
}
export interface Beetle extends Spot {
  from: Spot;
  to: Spot;
  phase: number;
  turn: number;
}
export interface Cat extends Spot {
  mood: 'sleeps' | 'stirs' | 'peeks' | 'hunts' | 'eats' | 'returns' | 'carried';
  /** Seconds in this mood. */
  since: number;
  turn: number;
}
export type Event =
  | { is: 'task'; task: Task }
  | { is: 'pick'; clean: boolean; pile: number }
  | { is: 'wrong'; task: Task; at: Spot }
  /** `pile` biscuits came home at once and `ants` moved in for it. */
  | { is: 'home'; pile: number; ants: number }
  /** Got away from the cat; `close` if it was right behind. */
  | { is: 'escaped'; close: boolean }
  | { is: 'caught'; pile: number }
  | { is: 'bump'; lost: boolean }
  | { is: 'treat'; count: number }
  /** The ants clear the blanket for the cushion. */
  | { is: 'clear'; at: Spot }
  | {
      is:
        | 'sugar'
        | 'warn'
        | 'flood'
        | 'washed'
        /** The cat: lifts its head, looks, has seen nothing, has seen a thief. */
        | 'stir'
        | 'peek'
        | 'phew'
        /** The thief was home before it looked. */
        | 'calm'
        | 'seen'
        /** All biscuits are home, the cat is next; it is lifted. */
        | 'big'
        | 'lift'
        | 'parade'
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
/** Every further biscuit on the pile makes the ant slower by this. */
const WEIGHT = 0.15;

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
  /** What lies on the back of the ant, lowest first. */
  pile: Loot[] = [];
  /** The highest pile that came home. */
  tower = 0;
  /** Stealing, then going for the cat, lifting it, carrying it, and off. */
  phase: 'steal' | 'big' | 'lift' | 'carry' | 'parade' = 'steal';
  /** Seconds in the last three of these. */
  busy = 0;
  /** Right biscuits the carried cat has had. */
  treats = 0;
  task!: Task;
  /** The task is not solved yet and its biscuits lie there. */
  open = false;
  missed = false;
  since = 0;
  biscuits: Biscuit[] = [];
  cups: Spot[] = [];
  things: Thing[] = [];
  grains: Spot[] = [];
  beetles: Beetle[] = [];
  cat: Cat = { ...CUSHION, mood: 'sleeps', since: 0, turn: Math.PI / 2 };
  /** Seconds of sound sleep left while there are biscuits on the pile. */
  nap: number;
  /** Seconds until the next flood; below zero it is running. */
  flood: number;
  /** Cannot walk for this long. */
  dizzy = 0;
  done = false;
  /** Where it has been, for the ants behind. Newest first. */
  trail: Spot[] = [];
  events: Event[] = [];
  /** Seconds until the next task. */
  private wait = 0;
  /** Smallest distance to the cat in this hunt. */
  private near = 99;
  private hitByFlood = false;
  private teacher: Teacher;
  private rnd: Rnd;

  constructor(level: number, teacher: Teacher, rnd: Rnd = Math.random) {
    this.level = LEVELS[level]!;
    this.teacher = teacher;
    this.rnd = rnd;
    this.flood = this.level.calm + 6;
    this.nap = this.level.nap;
    this.lay();
    this.ask();
  }

  // --- The blanket ---------------------------------------------------------------

  private free(p: Spot, gap: number): boolean {
    return (
      dist(p, NEST) > NEST.r + 2 &&
      dist(p, CUSHION) > 2 + gap &&
      dist(p, this) > 3 &&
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
      if (n > 1200) return p;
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
    this.open = true;
    this.since = this.time;
    this.biscuits = [];
    const row = ROWS[this.treats];
    const first = this.time === 0 && this.level.things < 4;
    choices(
      this.task,
      this.phase === 'steal' ? this.level.answers : LANES.length,
      this.rnd
    ).forEach((value, i) =>
      this.biscuits.push({
        // The very first ones lie near the nest.
        ...(this.phase === 'steal'
          ? this.place(1.7, first ? 9 : 1.8)
          : { x: LANES[i]!, y: row! }),
        value,
        gone: false,
        stale: false
      })
    );
    while (this.phase === 'steal' && this.grains.length < 10)
      this.grains.push(this.place(0.6));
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

  /** Still to be stolen, not counting what is on the pile. */
  get left(): number {
    return this.level.goal - this.brought - this.pile.length;
  }
  /** The cat looks and there is something to hide. */
  get watched(): boolean {
    const { mood } = this.cat;
    return this.pile.length > 0 && (mood === 'stirs' || mood === 'peeks');
  }

  step(): void {
    if (this.done) return;
    this.time += DT;
    this.dizzy = Math.max(0, this.dizzy - DT);
    this.walk();
    for (const b of this.beetles) this.crawl(b);
    if (this.phase !== 'steal') this.heave();
    else {
      this.guard();
      this.stream();
      if (this.home && this.pile.length) this.deliver();
    }
    this.grains = this.grains.filter(g => {
      if (dist(g, this) > 0.9) return true;
      this.sugar++;
      this.events.push({ is: 'sugar' });
      return false;
    });
    if (!this.open) {
      this.wait -= DT;
      const more =
        this.phase === 'steal'
          ? this.left > 0
          : this.phase === 'carry' && this.treats < TREATS;
      if (this.wait <= 0 && more) this.ask();
      return;
    }
    if (this.dizzy > 0) return;
    const reach = this.phase === 'carry' ? 2 : PICK;
    for (const b of this.biscuits) if (dist(b, this) >= reach) b.stale = false;
    const b = this.biscuits.find(
      b => !b.gone && !b.stale && dist(b, this) < reach
    );
    if (b) this.take(b);
  }

  private crawl(b: Beetle): void {
    const t = (Math.sin(this.time * 0.55 + b.phase) + 1) / 2;
    const x = b.from.x + (b.to.x - b.from.x) * t;
    const y = b.from.y + (b.to.y - b.from.y) * t;
    b.turn = Math.atan2(y - b.y, x - b.x);
    b.x = x;
    b.y = y;
    if (this.phase !== 'steal' || this.dizzy > 0 || this.dry) return;
    if (dist(this, b) >= 1.25) return;
    // Only the topmost biscuit falls down.
    this.events.push({ is: 'bump', lost: this.pile.pop() !== undefined });
    this.tumble(b);
  }

  /** The carried cat chews, or a new task has only just come. */
  private get chewing(): boolean {
    return (
      this.phase === 'carry' &&
      this.treats < TREATS &&
      (!this.open || this.time - this.since < READ)
    );
  }

  /** Metres a second. */
  get pace(): number {
    if (this.phase === 'carry') return Math.min(5, 3.4 + this.ants * 0.08);
    const n = this.pile.length;
    return n ? Math.max(4.7, LADEN - (n - 1) * WEIGHT) : FAST;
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
    this.moving =
      len > 0.01 &&
      this.dizzy <= 0 &&
      this.phase !== 'lift' &&
      this.phase !== 'parade' &&
      !this.chewing;
    if (!this.moving) return;
    const v = this.pace * DT;
    this.x += (dx / len) * Math.min(v, this.aim ? len : v);
    this.y += (dy / len) * Math.min(v, this.aim ? len : v);
    const want = Math.atan2(dy, dx);
    this.turn +=
      Math.atan2(Math.sin(want - this.turn), Math.cos(want - this.turn)) * 0.25;
    if (this.phase === 'carry') {
      // The cushion goes over everything that lies there.
      this.x = Math.max(2.4, Math.min(W - 2.4, this.x));
      this.y = Math.max(2, Math.min(NEST.y, this.y));
      return;
    }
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

  /** Is thrown back and cannot walk for a moment. */
  private tumble(from: Spot): void {
    this.dizzy = 1;
    const a = Math.atan2(this.y - from.y, this.x - from.x);
    this.x += Math.cos(a) * 1.2;
    this.y += Math.sin(a) * 1.2;
    this.keepOff();
    // Thrown onto the right one is good luck, onto a wrong one no mistake.
    for (const b of this.biscuits)
      b.stale = b.value !== this.task.result && dist(b, this) < PICK;
  }

  private mood(m: Cat['mood']): void {
    this.cat.mood = m;
    this.cat.since = 0;
  }
  private guard(): void {
    const c = this.cat;
    c.since += DT;
    const loot = this.pile.length;
    switch (c.mood) {
      case 'sleeps':
        // One worry at a time: never together with the lemonade.
        if (!loot || this.flood < WARN + STIR + PEEK + 0.5) return;
        this.nap -= DT * (1 + (loot - 1) * 0.1);
        if (this.nap > 0) return;
        this.mood('stirs');
        this.events.push({ is: 'stir' });
        return;
      case 'stirs':
        if (!loot) this.relax();
        else if (c.since > STIR) {
          this.mood('peeks');
          this.events.push({ is: 'peek' });
        }
        return;
      case 'peeks':
        if (!loot) this.relax();
        else if (this.moving && !this.dry && c.since > GRACE) {
          this.near = 99;
          this.mood('hunts');
          this.events.push({ is: 'seen' });
        } else if (c.since > PEEK) {
          this.settle();
          this.events.push({ is: 'phew' });
        }
        return;
      case 'hunts':
        if (this.dry || !loot || this.flood < WARN || c.since > BREATH) {
          this.mood('returns');
          this.events.push({ is: 'escaped', close: this.near < 3.2 });
          return;
        }
        this.near = Math.min(this.near, dist(c, this));
        if (c.since > CROUCH) this.prowl(this, this.level.cat);
        else c.turn = Math.atan2(this.y - c.y, this.x - c.x);
        if (this.dizzy > 0 || dist(c, this) > PAW) return;
        this.caught++;
        this.pile = [];
        this.tumble(c);
        this.events.push({ is: 'caught', pile: loot });
        this.mood('eats');
        return;
      case 'eats':
        if (c.since > MUNCH) this.mood('returns');
        return;
      case 'returns':
        this.prowl(CUSHION, STROLL);
        if (dist(c, CUSHION) < 0.1) this.settle();
    }
  }
  /** Nothing to look for any more. */
  private relax(): void {
    this.settle();
    this.events.push({ is: 'calm' });
  }
  private settle(): void {
    this.mood('sleeps');
    this.nap = this.level.nap * (0.8 + this.rnd() * 0.4);
  }
  private prowl(to: Spot, speed: number): void {
    const c = this.cat;
    const d = dist(c, to);
    if (d === 0) return;
    const v = Math.min(d, speed * DT);
    c.x += ((to.x - c.x) / d) * v;
    c.y += ((to.y - c.y) / d) * v;
    c.turn = Math.atan2(to.y - c.y, to.x - c.x);
  }

  /** All together: the cat goes, cushion and all. */
  private heave(): void {
    const c = this.cat;
    this.busy += DT;
    if (this.phase === 'big') {
      this.guard();
      // Everything that lies in the way is put aside, one after the other.
      const more = this.beetles.length + this.things.length + this.cups.length;
      if (more && this.busy > 0.2) {
        this.busy = 0;
        const at = (this.beetles.pop() ??
          this.things.pop() ??
          this.cups.pop())!;
        this.events.push({ is: 'clear', at: { x: at.x, y: at.y } });
      }
      if (more || c.mood !== 'sleeps' || dist(this, CUSHION) > 3.2) return;
      this.grains = [];
      this.phase = 'lift';
      this.busy = 0;
      this.mood('carried');
      this.events.push({ is: 'lift' });
      return;
    }
    c.since += DT;
    if (this.phase === 'lift') {
      this.x += (CUSHION.x - this.x) * 0.12;
      this.y += (CUSHION.y - this.y) * 0.12;
      if (this.busy > 1.3) {
        this.phase = 'carry';
        this.wait = 0;
        this.aim = null;
      }
      return;
    }
    if (this.phase === 'carry') {
      c.x = this.x;
      c.y = this.y;
      if (this.treats < TREATS || !this.home) return;
      this.phase = 'parade';
      this.busy = 0;
      this.events.push({ is: 'parade' });
      return;
    }
    this.x += (W / 2 - this.x) * 0.06;
    this.y += 3.4 * DT;
    c.x = this.x;
    c.y = this.y;
    if (this.busy < 2.2) return;
    this.done = true;
    this.events.push({ is: 'done' });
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
        this.pile = [];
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
    const ok = this.missed
      ? b.value === this.task.result
      : this.teacher.answer(this.task, b.value, { ms: ms - 6000 });
    b.gone = true;
    if (!ok) {
      this.mistakes++;
      this.missed = true;
      // It crunches. Whoever carries something stands still now and has time to
      // look at the solution.
      if (this.pile.length && this.cat.mood === 'sleeps') this.nap = 0;
      this.events.push({
        is: 'wrong',
        task: this.task,
        at: { x: b.x, y: b.y }
      });
      return;
    }
    this.open = false;
    this.biscuits = [];
    this.wait = 0.9;
    if (this.phase === 'carry') {
      this.wait = 0.6;
      this.treats++;
      this.events.push({ is: 'treat', count: this.treats });
      return;
    }
    this.pile.push({ value: b.value, clean: !this.missed });
    this.events.push({
      is: 'pick',
      clean: !this.missed,
      pile: this.pile.length
    });
  }

  private deliver(): void {
    const n = this.pile.length;
    // One ant for each biscuit known at once, more for bringing several.
    const ants = this.pile.filter(l => l.clean).length + n - 1;
    this.pile = [];
    // Every trip begins with a cat that sleeps soundly.
    if (this.cat.mood === 'sleeps') this.settle();
    this.brought += n;
    this.tower = Math.max(this.tower, n);
    this.ants += ants;
    this.events.push({ is: 'home', pile: n, ants });
    if (this.brought < this.level.goal) return;
    this.phase = 'big';
    this.busy = 0;
    this.flood = Infinity;
    if (this.cat.mood !== 'sleeps') this.mood('returns');
    this.events.push({ is: 'big' });
  }

  get stars(): number {
    const slips = this.mistakes + this.washed + this.caught;
    return slips <= 1 ? 3 : slips <= 4 ? 2 : 1;
  }
}
