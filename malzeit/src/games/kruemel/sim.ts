import { choices, type Rnd, type Task } from '../../core/tasks.ts';

/**
 * The rules of "Krümelklau". Ants steal biscuits from a picnic blanket. The
 * biscuits with the right numbers are piled up and carried home; the higher the
 * pile, the slower the thief.
 *
 * Steps with biscuits on the back wake the cat after a while, thinking never
 * does. It lifts its head and lets its look wander over the blanket like a
 * lamp. In its light whoever stands still is safe and whoever walks is hunted,
 * until home, below a cup, or caught; in the dark one may creep on. A cup comes
 * along with whoever is below it while there is danger. A look goes on to its
 * end even if the thief is home by then, and on the first blanket the cat keeps
 * trying until its light has touched a thief once. Only the last load ends it,
 * then the cat itself is next.
 *
 * For three biscuits at once the ants dress up the cat. What it once wore on a
 * blanket it wears there from then on, until the costume is complete. When all
 * biscuits are home, the ants carry the sleeping cat away, cushion and all, and
 * keep it asleep with the right biscuits. Every blanket has a trick of its own.
 */

export const DT = 1 / 60;
export const W = 20;
export const H = 26;
export const NEST = { x: W / 2, y: H - 2.2, r: 2 };
export const CUP = 1.5;
export const CUSHION = { x: W - 3, y: 5.8 };
/** So close the cat catches the thief. */
const PAW = 1.7;
/** Half the width of its look, in radians. Drawn just as wide. */
export const BEAM = 0.32;
/** Seconds until its eyes are open; nobody is seen before. */
export const GLOW = 0.3;
/** Seconds somebody may still walk in the light before the cat is sure. */
export const GRACE = 0.35;
/** Seconds it crouches before it runs, and until it is out of breath. */
const CROUCH = 0.4;
const BREATH = 7;
const MUNCH = 1.5;
/** Seconds it sniffs at the cup the thief has slipped under. */
const SNIFF = 2.2;
/** Metres a second on the way back to its cushion. */
const STROLL = 5;
/** Closer to the nest than this the cat is not woken by steps. */
const QUIET = 6.5;
/** On the first blanket the light is met this far from the nest: so far that
 * nobody is home before it comes. */
const LESSON = 9.5;
/** Seconds the carried cat blinks after a wrong biscuit; nobody moves. */
const HUSH = 1.3;
/** Seconds the ants wait with the cushion so that a new task can be read. */
const READ = 0.8;
/** Biscuits that keep the cat asleep while it is carried away. */
export const TREATS = 3;
/** The same where the cat was carried away before. */
export const FEWER = 2;
/** From this many biscuits at once on, every pile that is higher than the ones
 * before brings something to dress the cat with. */
export const GIFT = 3;
/** Hat, eyes, mouth and neck. */
export const SLOTS = 4;
/** Seconds the wound-up mouse runs, and until it lies somewhere again. */
const WHIR = 6;
const REWIND = 9;
const LANES = [4, 10, 16];
const ROWS = [10.8, 15.2, 19.4];
/** Seconds the lemonade needs across the blanket. */
export const FLOOD = 2.8;
/** Seconds of warning before it comes. */
export const WARN = 3.6;
/** The cat does not wake so shortly before the lemonade; one look is over by
 * then, and for a second one there has to be more time. */
const BEFORE = WARN + 6;

export interface Level {
  name: string;
  /** Biscuits to bring home. */
  goal: number;
  answers: number;
  things: number;
  /** Seconds between two floods; none at all if infinite. */
  calm: number;
  beetles: number;
  /** A clockwork mouse lies around. */
  mouse: boolean;
  /** The cat walks in its sleep. */
  walks: boolean;
  /** Metres a second of the hunting cat; a thief makes 5.6 at best, so
   * only a head start and a cup close by help. */
  cat: number;
  /** Radians a second of its look. */
  sweep: number;
  /** Seconds of steps with biscuits that the cat sleeps through. */
  nap: number;
}
export const LEVELS: Level[] = [
  {
    name: 'Wiese hinterm Haus',
    goal: 8,
    answers: 3,
    things: 2,
    calm: Infinity,
    beetles: 0,
    mouse: false,
    walks: false,
    cat: 11.5,
    sweep: 0.9,
    nap: 4
  },
  {
    name: 'Am Badesee',
    goal: 8,
    answers: 4,
    things: 4,
    calm: 24,
    beetles: 0,
    mouse: false,
    walks: false,
    cat: 12,
    sweep: 1,
    nap: 3.8
  },
  {
    name: 'Unterm Kirschbaum',
    goal: 9,
    answers: 4,
    things: 5,
    calm: Infinity,
    beetles: 2,
    mouse: false,
    walks: false,
    cat: 12.5,
    sweep: 1.05,
    nap: 4
  },
  {
    name: 'Geburtstags\u00adfest',
    goal: 10,
    answers: 5,
    things: 5,
    calm: Infinity,
    beetles: 1,
    mouse: true,
    walks: false,
    cat: 13,
    sweep: 1.1,
    nap: 4
  },
  {
    name: 'Mondschein\u00adpicknick',
    goal: 10,
    answers: 5,
    things: 5,
    calm: Infinity,
    beetles: 1,
    mouse: false,
    walks: true,
    cat: 13,
    sweep: 1.3,
    nap: 4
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
/** An upturned cup; it hops back to its place when it is not needed. */
export interface Cup extends Spot {
  home: Spot;
  /** On its way back, nobody can hide below it. */
  hops: boolean;
}
export interface Mouse extends Spot {
  mood: 'waits' | 'runs' | 'gone';
  since: number;
  turn: number;
}
export interface Cat extends Spot {
  mood:
    | 'sleeps'
    /** Lifts its head, or keeps it up with its eyes shut. */
    | 'stirs'
    | 'peeks'
    | 'hunts'
    | 'sniffs'
    | 'eats'
    /** Runs after the clockwork mouse. */
    | 'plays'
    | 'returns'
    | 'carried';
  /** Seconds in this mood. */
  since: number;
  turn: number;
  /** Where its look goes, in radians, while it peeks. */
  beam: number;
}
/** What the cat is going to do this time. */
interface Look {
  /** Seconds before the eyes open. */
  stir: number;
  /** It only dreamt and sleeps on without a look. */
  dream: boolean;
  /** 1 or -1, and radians still to go. */
  way: number;
  left: number;
  speed: number;
  /** Seconds the light rests on the thief; 0 once it has. */
  rest: number;
  /** Seconds of that still to go. */
  still: number;
  /** A second, quick look follows. */
  again: boolean;
}
export type Event =
  | { is: 'task'; task: Task }
  | { is: 'pick'; clean: boolean; pile: number }
  | { is: 'wrong'; task: Task; at: Spot }
  /** `pile` biscuits came home at once and `ants` moved in for it. */
  | { is: 'home'; pile: number; ants: number }
  /** Got away from the cat; `close` if it was right behind. */
  | { is: 'escaped'; close: boolean }
  /** The cat gets something to wear; `fresh` if it never had it before. */
  | { is: 'dress'; thing: number; fresh: boolean }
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
        /** The cat: lifts its head, only dreamt, looks, lets its light rest on
         * the thief, shuts its eyes for a moment, has seen nothing, has seen a
         * thief, sniffs at the cup. */
        | 'stir'
        | 'dream'
        | 'peek'
        | 'rest'
        | 'blink'
        | 'sniff'
        /** The clockwork mouse whirs off. */
        | 'whir'
        | 'phew'
        | 'seen'
        /** All biscuits are home, the cat is next; it is lifted. */
        | 'big'
        | 'lift'
        /** After a wrong biscuit the carried cat has shut its eyes again. */
        | 'lull'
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
const WEIGHT = 0.55;
const HEAVY = 3.2;
/** With a cup on top. */
const CREEP = 3.2;

const dist = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.y - b.y);
/** From one direction to another the short way round, -PI to PI. */
const bend = (from: number, to: number): number =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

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
  /** So many it wants; fewer on a blanket it was carried off before. */
  readonly meals: number;
  /** Seconds it still blinks while it is carried. */
  hush = 0;
  task!: Task;
  /** The task is not solved yet and its biscuits lie there. */
  open = false;
  missed = false;
  since = 0;
  biscuits: Biscuit[] = [];
  cups: Cup[] = [];
  things: Thing[] = [];
  grains: Spot[] = [];
  beetles: Beetle[] = [];
  mouse: Mouse | null = null;
  cat: Cat = {
    ...CUSHION,
    mood: 'sleeps',
    since: 0,
    turn: Math.PI / 2,
    beam: 0
  };
  /** What the cat wears in each slot, or -1; a thing is `level * 4 + slot`. */
  worn: number[];
  /** Things it never had before. */
  gained: number[] = [];
  /** Times it has lifted its head. */
  looks = 0;
  /** Seconds of steps with biscuits on the back until it stirs. */
  nap: number;
  /** Seconds it has seen something move; from GRACE on it is sure. */
  doubt = 0;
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
  private look: Look | null = null;
  /** Something crunched, so it wakes wherever the thief is. */
  private startled = false;
  /** It lies in the light with nothing to hide; what it picks up there does
   * not count until the light has been away once. */
  private spared = false;
  /** Its light has touched a thief. */
  private shone = false;
  /** Seconds it has walked in its sleep. */
  private asleep = 0;
  private number: number;
  private found: readonly number[];
  private hitByFlood = false;
  private teacher: Teacher;
  private rnd: Rnd;

  /** `found` are the things the cat has worn in earlier rounds; `again` if it
   * was carried off this blanket before. */
  constructor(
    level: number,
    teacher: Teacher,
    rnd: Rnd = Math.random,
    found: readonly number[] = [],
    again = false
  ) {
    this.meals = again ? FEWER : TREATS;
    this.number = level;
    this.level = LEVELS[level]!;
    this.teacher = teacher;
    this.rnd = rnd;
    this.found = found;
    this.worn = this.own.map(t => (found.includes(t) ? t : -1));
    this.flood = this.level.calm + 6;
    this.nap = this.level.nap;
    if (this.level.walks) Object.assign(this.cat, this.bed);
    this.lay();
    this.ask();
  }

  // --- The blanket ---------------------------------------------------------------

  private free(p: Spot, gap: number): boolean {
    return (
      dist(p, NEST) > NEST.r + 2 &&
      dist(p, CUSHION) > 2 + gap &&
      dist(p, this) > 3 &&
      (this.mouse?.mood !== 'waits' || dist(p, this.mouse) > 1 + gap) &&
      this.cups.every(c => dist(p, c.home) > CUP + gap) &&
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
    ] as const) {
      const home = {
        x: x + (this.rnd() - 0.5) * 3,
        y: y + (this.rnd() - 0.5) * 2.4
      };
      this.cups.push({ ...home, home, hops: false });
    }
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
    if (this.level.mouse)
      this.mouse = { ...this.place(2.2, 8), mood: 'waits', since: 0, turn: 0 };
    for (let i = 0; i < 14; i++) this.grains.push(this.place(0.6));
  }

  private ask(): void {
    this.task = this.teacher.next();
    this.missed = false;
    this.open = true;
    this.since = this.time;
    this.biscuits = [];
    const row = ROWS[this.treats + TREATS - this.meals];
    const first = this.time === 0 && this.level.things < 4;
    // Far out, so that the light is there before the thief is home.
    const bottom = this.lesson && !first ? 13 : H - 5;
    choices(
      this.task,
      this.phase === 'steal' ? this.level.answers : LANES.length,
      this.rnd
    ).forEach((value, i) =>
      this.biscuits.push({
        // The very first ones lie near the nest.
        ...(this.phase === 'steal'
          ? this.place(1.7, first ? 9 : 1.8, bottom)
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
    return this.home || this.cup !== null;
  }
  /** The cup it is below. */
  get cup(): Cup | null {
    return this.cups.find(c => !c.hops && dist(this, c) < CUP - 0.1) ?? null;
  }
  /** Front of the lemonade, or null while it is calm. */
  get front(): number | null {
    return this.flood < 0 ? (-this.flood / FLOOD) * (H + 5) - 2.5 : null;
  }

  /** Still to be stolen, not counting what is on the pile. */
  get left(): number {
    return this.level.goal - this.brought - this.pile.length;
  }
  /** The cat is awake and there is something to hide. */
  get watched(): boolean {
    const { mood } = this.cat;
    return (
      this.pile.length > 0 &&
      (mood === 'stirs' || mood === 'peeks' || mood === 'sniffs')
    );
  }
  /** Letting go of the ant has to stop it now. */
  get awake(): boolean {
    return this.cat.mood !== 'sleeps' && this.cat.mood !== 'carried';
  }
  /** Nobody on this blanket has met the light yet. */
  private get lesson(): boolean {
    return this.number === 0 && !this.shone;
  }
  /** In the light of its look. */
  get lit(): boolean {
    const c = this.cat;
    return (
      c.mood === 'peeks' &&
      c.since > GLOW &&
      Math.abs(bend(c.beam, Math.atan2(this.y - c.y, this.x - c.x))) < BEAM
    );
  }
  /** Below a cup that comes along, because somebody or something is out there. */
  get disguised(): boolean {
    return (
      this.phase === 'steal' &&
      (this.watched ||
        this.flood < 0 ||
        (this.cat.mood === 'hunts' && this.pile.length > 0)) &&
      !this.home &&
      this.cup !== null
    );
  }

  step(): void {
    if (this.done) return;
    this.time += DT;
    this.dizzy = Math.max(0, this.dizzy - DT);
    this.walk();
    this.carryCups();
    this.whir();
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
          : this.phase === 'carry' && this.treats < this.meals;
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

  /** The carried cat chews or blinks, or a new task has only just come. */
  private get chewing(): boolean {
    return (
      this.phase === 'carry' &&
      (this.hush > 0 ||
        (this.treats < this.meals &&
          (!this.open || this.time - this.since < READ)))
    );
  }

  /** Metres a second. */
  get pace(): number {
    if (this.phase === 'carry') return Math.min(5, 3.4 + this.ants * 0.08);
    const n = this.pile.length;
    const v = n ? Math.max(HEAVY, LADEN - (n - 1) * WEIGHT) : FAST;
    return this.disguised ? Math.min(CREEP, v) : v;
  }

  /** The cup goes where the thief goes, and home when it is left behind. */
  private carryCups(): void {
    const mine = this.disguised ? this.cup : null;
    if (mine) {
      mine.x += (this.x - mine.x) * 0.25;
      mine.y += (this.y - mine.y) * 0.25;
    }
    for (const c of this.cups) {
      const d = dist(c, c.home);
      if (d === 0) c.hops = false;
      else if (c.hops || dist(c, this) > CUP + 0.2) {
        const v = Math.min(d, 14 * DT);
        c.hops = true;
        c.x += ((c.home.x - c.x) / d) * v;
        c.y += ((c.home.y - c.y) / d) * v;
      }
    }
  }

  /** Whoever runs into the mouse winds it up, and the cat cannot resist. */
  private whir(): void {
    const m = this.mouse;
    const c = this.cat;
    if (!m) return;
    m.since += DT;
    if (m.mood === 'waits') {
      if (this.phase !== 'steal' || this.dizzy > 0 || dist(m, this) > 1.3)
        return;
      if (c.mood === 'eats') return;
      m.mood = 'runs';
      m.since = 0;
      this.mood('plays');
      this.events.push({ is: 'whir' });
    } else if (m.mood === 'runs') {
      const a = m.since * 1.9;
      const to = { x: 8 + Math.cos(a) * 6, y: 7.5 + Math.sin(a) * 4.5 };
      const d = dist(m, to);
      m.turn = Math.atan2(to.y - m.y, to.x - m.x);
      const v = Math.min(d, 12 * DT);
      if (d > 0) {
        m.x += ((to.x - m.x) / d) * v;
        m.y += ((to.y - m.y) / d) * v;
      }
      if (m.since < WHIR) return;
      m.mood = 'gone';
      m.since = 0;
    } else if (m.since > REWIND && this.phase === 'steal') {
      Object.assign(m, this.place(2, 8), { mood: 'waits', since: 0 });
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
        this.doze();
        return;
      case 'stirs':
        if (c.since > this.look!.stir) {
          if (this.look!.dream) {
            this.settle(0.6);
            this.events.push({ is: 'dream' });
            return;
          }
          if (this.lesson) this.aimLook();
          this.mood('peeks');
          this.events.push({ is: 'peek' });
        }
        return;
      case 'peeks':
        this.peek();
        return;
      case 'hunts':
        if (this.cup && loot) {
          this.escape();
          this.nosy = false;
          this.mood('sniffs');
          return;
        }
        if (this.dry || !loot || this.flood < WARN || c.since > BREATH) {
          this.escape();
          this.mood('returns');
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
        this.fed = true;
        this.mood('eats');
        return;
      case 'sniffs':
        // Comes up to the cup, but not onto it, and wonders.
        if (!loot || this.flood < WARN) this.mood('returns');
        else if (!this.nosy) {
          this.prowl(this, this.level.cat);
          c.since = 0;
          this.nosy = dist(c, this) <= 2.7;
          if (this.nosy) this.events.push({ is: 'sniff' });
        } else if (c.since > SNIFF) this.mood('returns');
        // Follows a cup that walks away, but only for so long.
        else if (dist(c, this) > 2.7) this.prowl(this, CREEP);
        else c.turn = Math.atan2(this.y - c.y, this.x - c.x);
        return;
      case 'eats':
        if (c.since > MUNCH) this.mood('returns');
        return;
      case 'plays': {
        const m = this.mouse!;
        if (m.mood === 'runs' && this.flood > WARN) {
          if (dist(c, m) > 1.6) this.prowl(m, 11);
        } else this.mood('returns');
        return;
      }
      case 'returns':
        this.prowl(this.bed, STROLL);
        if (dist(c, this.bed) < 0.1) this.settle(this.fed ? 1.5 : 1);
    }
  }
  private escape(): void {
    this.events.push({ is: 'escaped', close: this.near < 4 });
  }
  /** Where the cat sleeps, or walks in its sleep. */
  private get bed(): Spot {
    if (!this.level.walks || this.phase !== 'steal') return CUSHION;
    return {
      x: W / 2 - Math.cos(this.asleep * 0.2) * 6.5,
      y: 5 + Math.sin(this.asleep * 0.33)
    };
  }
  private fed = false;
  /** It has reached the cup. */
  private nosy = false;

  private doze(): void {
    const c = this.cat;
    const loot = this.pile.length;
    if (this.level.walks && this.phase === 'steal') {
      this.asleep += DT;
      this.prowl(this.bed, STROLL);
      // Not twice in a row, so that both can get out of each other's way.
      if (loot && dist(c, this) < 2 && c.since > 5) this.startled = true;
    }
    // One worry at a time: never together with the lemonade. What crunched
    // meanwhile is forgotten.
    if (!loot || this.flood < BEFORE) {
      this.startled = false;
      return;
    }
    // Only steps wake it. Whoever thinks makes no noise.
    if (this.moving) this.nap -= DT * (1 + (loot - 1) * 0.12);
    // On every blanket it lifts its head by the third biscuit.
    if (!this.looks && this.brought + loot >= 3 && this.moving) this.nap = 0;
    const { lesson } = this;
    if (lesson && this.brought + loot >= 2 && this.moving) this.nap = 0;
    const far = dist(this, NEST) > (lesson ? LESSON : this.looks ? QUIET : 5);
    if (!this.startled && (this.nap > 0 || !far || this.dry)) return;
    this.startled = false;
    this.fed = false;
    const first = this.looks++ === 0;
    this.look = {
      stir: lesson ? 0.5 : 0.8 + this.rnd() * 0.5,
      dream: !first && !lesson && this.rnd() < 0.18,
      again: !first && !lesson && this.rnd() < 0.35 && this.flood > BEFORE + 4,
      way: 1,
      left: 0,
      speed: this.level.sweep,
      rest: 0.4 + this.rnd() * 0.7,
      still: 0
    };
    this.aimLook();
    this.mood('stirs');
    this.events.push({ is: 'stir' });
  }
  /** Begins on the side away from the thief, so that the light can be seen
   * coming. */
  private aimLook(): void {
    const c = this.cat;
    const l = this.look!;
    const mid = Math.atan2(H / 2 - c.y, W / 2 - c.x);
    const half = this.level.walks ? 2 : 1.2;
    const at = bend(mid, Math.atan2(this.y - c.y, this.x - c.x));
    l.way = at > 0 ? 1 : -1;
    l.left = 2 * half;
    c.beam = mid - l.way * half;
    if (!this.lesson) return;
    // Not from far away, but still so that it can be seen coming.
    l.left = Math.max(1.6, half - Math.abs(at) + 0.8);
    c.beam = mid + at - l.way * 0.8;
  }
  private peek(): void {
    const c = this.cat;
    const l = this.look!;
    const loot = this.pile.length > 0;
    if (!this.lit) this.spared = false;
    else if (!loot) this.spared = true;
    const prey = this.lit && !this.dry && loot && !this.spared;
    if (prey) this.shone = true;
    if (prey && this.moving) this.doubt += DT;
    else this.doubt = Math.max(0, this.doubt - DT);
    if (this.doubt > GRACE) {
      this.doubt = 0;
      this.near = 99;
      this.mood('hunts');
      this.events.push({ is: 'seen' });
      return;
    }
    if (c.since < GLOW) return;
    if (l.still > 0) {
      l.still -= DT;
      return;
    }
    const to = Math.atan2(this.y - c.y, this.x - c.x);
    if (l.rest > 0 && Math.abs(bend(c.beam, to)) < 0.05) {
      // Is that a pile of biscuits, or somebody?
      l.still = l.rest;
      l.rest = 0;
      this.events.push({ is: 'rest' });
      return;
    }
    const v = l.speed * DT;
    c.beam += l.way * v;
    l.left -= v;
    if (l.left > 0) return;
    // For a second look there has to be somebody out there.
    if (!l.again || !this.pile.length) {
      this.settle();
      this.events.push({ is: 'phew' });
      return;
    }
    // The head stays up, the music stays off: he looks once more.
    l.again = false;
    l.stir = 0.5 + this.rnd() * 0.5;
    l.speed *= 1.7;
    l.rest = this.rnd() * 0.5;
    this.aimLook();
    this.mood('stirs');
    this.events.push({ is: 'blink' });
  }
  private settle(sound = 1): void {
    this.mood('sleeps');
    this.doubt = 0;
    this.nap = this.level.nap * sound * (0.75 + this.rnd() * 0.6);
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

  // --- Dressing up the cat ------------------------------------------------------------

  /** The four things that belong to this blanket. */
  private get own(): number[] {
    return Array.from({ length: SLOTS }, (_, i) => this.number * SLOTS + i);
  }
  /** Something of this blanket is still missing. */
  get bare(): boolean {
    return this.own.some(t => !this.found.includes(t) && !this.has(t));
  }
  private has(t: number): boolean {
    return this.worn.includes(t) || this.gained.includes(t);
  }
  /** So many biscuits at once bring the next thing; 0 if there is none. */
  get gift(): number {
    const n = Math.max(GIFT, this.tower + 1);
    return this.bare && this.pile.length + this.left >= n ? n : 0;
  }
  /** Puts on what is missing, or swaps things just for fun. */
  private dress(next: boolean): void {
    const one = (list: number[]): number | undefined =>
      list[Math.floor(this.rnd() * list.length)];
    const missing = next
      ? this.own.filter(t => !this.found.includes(t) && !this.has(t))
      : [];
    const thing =
      one(missing) ?? one(this.found.filter(t => !this.worn.includes(t)));
    if (thing === undefined) return;
    this.worn[thing % SLOTS] = thing;
    const fresh = missing.length > 0;
    if (fresh) this.gained.push(thing);
    this.events.push({ is: 'dress', thing, fresh });
  }

  /** All together: the cat goes, cushion and all. */
  private heave(): void {
    const c = this.cat;
    this.busy += DT;
    if (this.phase === 'big') {
      this.guard();
      // Everything that lies in the way is put aside, one after the other.
      if (this.mouse?.mood === 'gone') this.mouse = null;
      const more =
        this.beetles.length +
        this.things.length +
        this.cups.length +
        (this.mouse ? 1 : 0);
      if (more && this.busy > (this.meals < TREATS ? 0.1 : 0.2)) {
        this.busy = 0;
        const { mouse } = this;
        this.mouse = null;
        const at = (mouse ??
          this.beetles.pop() ??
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
      // One for everybody, however the biscuits came home.
      if (this.bare) this.dress(true);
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
      if (this.hush > 0) {
        this.hush -= DT;
        if (this.hush <= 0) this.events.push({ is: 'lull' });
      }
      if (this.treats < this.meals || !this.home) return;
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
      if (this.pile.length && this.cat.mood === 'sleeps') this.startled = true;
      if (this.phase === 'carry') this.hush = HUSH;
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
    this.startled = false;
    this.brought += n;
    // Three at once bring one thing, four bring two, and so on.
    const things = (pile: number): number => Math.max(0, pile - GIFT + 1);
    const fresh = things(n) - things(this.tower);
    this.tower = Math.max(this.tower, n);
    this.ants += ants;
    this.events.push({ is: 'home', pile: n, ants });
    if (n >= GIFT)
      for (let i = 0; i < Math.max(1, fresh); i++) this.dress(i < fresh);
    if (this.brought < this.level.goal) return;
    this.phase = 'big';
    this.busy = 0;
    this.flood = Infinity;
    if (this.cat.mood !== 'sleeps' || dist(this.cat, CUSHION) > 0.1)
      this.mood('returns');
    this.events.push({ is: 'big' });
  }

  /** Never caught, and few slips; a wrong biscuit or a washed ant is one. */
  get neat(): boolean {
    return this.caught === 0 && this.mistakes + this.washed <= 2;
  }
  /** One for the cat, one for a high pile, one for a clean theft. */
  get stars(): number {
    return 1 + (this.tower >= GIFT ? 1 : 0) + (this.neat ? 1 : 0);
  }
}
