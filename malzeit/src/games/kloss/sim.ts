import { choices, type Rnd, type Task } from '../../core/tasks.ts';

/**
 * The rules of "Rolle, Kloß!" without any picture or sound. A dumpling rolls
 * down a laid table on three lanes. Stretches with obstacles and tasks take
 * turns: while a task is open there is nothing to dodge, so that there is
 * time to think. Long cakes can be rolled along on top, up a board or with a
 * jump; next to one there is no way into its lane.
 */

export const DT = 1 / 60;
export const LANE = 2;
const GRAVITY = 27;
const JUMP = 9.2;
const SQUASH = 0.7;
/** Rolls up edges as high as this without a bump. */
const STEP = 0.45;
/** Nothing further away than this is ever drawn. */
export const VIEW = 70;
/** Height of a cake and length of the board that leads up to it. */
export const CAKE = 1.4;
export const RAMP = 3.6;

export type Lane = -1 | 0 | 1;
/** `block` dodge, `low` jump over, `high` get flat below, `cake` climb. */
export type Kind = 'block' | 'low' | 'high' | 'cake' | 'pea' | 'lid' | 'magnet';
export interface Item {
  z: number;
  lane: Lane;
  kind: Kind;
  /** Which picture; only for looks. */
  look: number;
  /** Height above the table. */
  y: number;
  gone: boolean;
  /** A cake reaches from `z` this far, its board included. */
  len: number;
  ramp: boolean;
}
export interface Gate {
  z: number;
  task: Task;
  answers: [number, number, number];
  /** Game time at which the task appeared, in seconds. */
  since: number;
  /** Time of the last lane change since then. */
  decided: number;
  boost: boolean;
}
export type Mode = 'gemuetlich' | 'flott';
export type Event =
  | { is: 'task'; gate: Gate }
  | { is: 'right'; lane: Lane; streak: number; boost: boolean }
  | { is: 'wrong'; lane: Lane; rightLane: Lane; task: Task }
  | { is: 'pea'; lane: Lane; y: number }
  | { is: 'hit'; item: Item; shield: boolean }
  | {
      is:
        | 'jump'
        | 'squash'
        | 'land'
        | 'boost'
        | 'climb'
        | 'bonk'
        | 'lid'
        | 'magnet'
        | 'over';
    }
  | { is: 'heart' }
  | { is: 'stage'; stage: number };

export interface Rules {
  hearts: number;
  start: number;
  top: number;
  /** Factor on the time to think. */
  think: number;
}
export const RULES: Record<Mode, Rules> = {
  gemuetlich: { hearts: 5, start: 10, top: 15, think: 1 },
  flott: { hearts: 3, start: 12, top: 21, think: 0.8 }
};
/** Tasks from one table setting to the next. */
export const PER_STAGE = 6;

export interface Teacher {
  next(): Task;
  answer(t: Task, value: number, o: { ms?: number }): boolean;
  thinkTime(t: Task): number;
}

export class Run {
  readonly rules: Rules;
  time = 0;
  dist = 0;
  speed: number;
  lane: Lane = 0;
  x = 0;
  y = 0;
  vy = 0;
  /** Height of what is below: the table, a board or a cake. */
  floor = 0;
  flat = 0;
  hearts: number;
  shield = false;
  magnet = 0;
  /** Unhurt for this long after a bump. */
  safe = 0;
  /** Counts down while the solution is shown after a mistake. */
  lesson = 0;
  peas = 0;
  streak = 0;
  solved = 0;
  stage = 0;
  over = false;
  items: Item[] = [];
  gate: Gate | null = null;
  events: Event[] = [];
  /** Where the current stretch ends and the next task appears. */
  private taskAt: number;
  private teacher: Teacher;
  private rnd: Rnd;

  constructor(mode: Mode, teacher: Teacher, rnd: Rnd = Math.random) {
    this.rules = RULES[mode];
    this.teacher = teacher;
    this.rnd = rnd;
    this.hearts = this.rules.hearts;
    this.speed = this.rules.start;
    this.taskAt = this.stretch(VIEW * 0.36, 2);
  }

  /** The pace grows with the solved tasks, quickly at first. */
  get pace(): number {
    const { start, top } = this.rules;
    return top - (top - start) * 0.965 ** this.solved;
  }

  // --- Building the table ---------------------------------------------------

  private int(n: number): number {
    return Math.floor(this.rnd() * n);
  }

  private add(
    kind: Kind,
    z: number,
    lane: Lane,
    y = 0,
    len = 0,
    ramp = false
  ): void {
    const look = this.int(12);
    this.items.push({ kind, z, lane, y, look, gone: false, len, ramp });
  }

  /**
   * A buffet: one cake with a board to climb, one without beside it, and one
   * lane on the table. The peas on top are worth the way up.
   */
  private buffet(z: number): number {
    const up = (this.int(3) - 1) as Lane;
    // The way up is a lane at the side or in the middle, the wall next to it.
    const wall = (up === 0 ? (this.int(2) ? 1 : -1) : 0) as Lane;
    const free = -(up + wall) as Lane;
    // The wall comes first: whoever rolls towards it can still go both ways.
    const start = z + this.pace * 0.4;
    const len = RAMP + this.pace * 1.9;
    const end = start + len + this.pace * 0.9;
    this.add('cake', z, wall, 0, end - z);
    this.add('cake', start, up, 0, len, true);
    for (let p = 0; p < 5; p++)
      this.add('pea', start + RAMP + 1 + p * 1.5, up, CAKE);
    // Peas on the longer one invite to roll over to it.
    for (let p = 0; p < 6; p++)
      this.add('pea', start + len - this.pace * 0.4 + p * 1.5, wall, CAKE);
    this.add('low', start + len * 0.6, free);
    return end + this.pace * 0.75;
  }

  /** Lays `rows` rows of obstacles from `z` on; returns where they end. */
  private stretch(z: number, rows: number): number {
    // Time between two rows: always enough for two lanes and a jump.
    const gap = Math.max(1.05, 1.55 - this.solved * 0.02) * this.pace;
    let peaLane = (this.int(3) - 1) as Lane;
    // The third task and every second one after it open a buffet.
    const cakes = this.solved >= 1 && this.solved % 2 === 1;
    for (let i = 0; i < rows; i++, z += gap) {
      const lanes: Lane[] = [-1, 0, 1];
      const free = lanes[this.int(3)]!;
      const others = lanes.filter(l => l !== free);
      let lift = 0;
      switch (this.solved < 2 ? this.int(3) : this.int(7)) {
        case 0:
          this.add('block', z, others[this.int(2)]!);
          break;
        case 1:
          for (const l of lanes) this.add('low', z, l);
          lift = 1;
          break;
        case 2:
        case 3:
          for (const l of others) this.add('block', z, l);
          break;
        case 4:
          for (const l of lanes) this.add('high', z, l);
          break;
        default:
          // Jump in one lane or dodge into the free one.
          this.add('block', z, others[0]!);
          this.add('low', z, others[1]!);
      }
      // Peas show a way that works.
      const n = 5;
      for (let p = 0; p < n; p++) {
        const at = (p - (n - 1) / 2) * 1.5;
        const arc = lift * Math.max(0, 1.5 - (at / 3) ** 2 * 1.5);
        this.add('pea', z + at, free, arc);
      }
      if (peaLane !== free && i > 0)
        this.add('pea', z - gap / 2, Math.trunc((peaLane + free) / 2) as Lane);
      peaLane = free;
      if (this.rnd() < 0.09)
        this.add(this.rnd() < 0.5 ? 'lid' : 'magnet', z + gap / 2, free, 0.3);
    }
    return cakes ? this.buffet(z) : z - gap * 0.35;
  }

  private ask(): void {
    const task = this.teacher.next();
    const think = this.teacher.thinkTime(task) * this.rules.think;
    const z = this.dist + Math.max(VIEW, this.pace * think);
    this.gate = {
      z,
      task,
      answers: choices(task, 3, this.rnd) as [number, number, number],
      since: this.time,
      decided: this.time,
      boost: false
    };
    // Something to do on the way, but nothing that hints at an answer, and
    // the last bit belongs to the plates.
    const until = z - this.pace * 2;
    let lane = this.lane;
    for (let at = this.dist + VIEW * 0.4; at < until; at += this.pace * 0.9) {
      for (let p = 0; p < 3; p++)
        if (at + p * 1.5 < until) this.add('pea', at + p * 1.5, lane);
      lane = (lane === 0 ? (this.int(2) ? 1 : -1) : 0) as Lane;
    }
    this.taskAt = this.stretch(
      z + this.pace * 1.4,
      Math.min(4, 2 + Math.floor(this.solved / 8))
    );
    this.events.push({ is: 'task', gate: this.gate });
  }

  // --- Steering -------------------------------------------------------------

  steer(by: -1 | 1): void {
    if (this.over || this.lesson > 0) return;
    const to = this.lane + by;
    if (to < -1 || to > 1) return;
    // The side of a cake is a wall for someone on the table.
    if (this.under(to as Lane) - this.y > STEP) {
      this.events.push({ is: 'bonk' });
      return;
    }
    this.lane = to as Lane;
    if (this.gate) this.gate.decided = this.time;
  }

  /** Jump, or roll at full speed when a task is open and the answer clear. */
  up(): void {
    if (this.over || this.lesson > 0) return;
    if (this.gate && this.clearAhead()) {
      if (!this.gate.boost) {
        this.gate.boost = true;
        this.events.push({ is: 'boost' });
      }
      return;
    }
    if (this.y > this.floor) return;
    this.vy = JUMP;
    this.flat = 0;
    this.events.push({ is: 'jump' });
  }

  down(): void {
    if (this.over || this.lesson > 0) return;
    if (this.y > this.floor) this.vy = Math.min(this.vy, -JUMP * 1.4);
    this.flat = SQUASH;
    this.events.push({ is: 'squash' });
  }

  /** Go on without waiting for the end of the explanation. */
  skipLesson(): void {
    if (this.lesson > 0) this.lesson = Math.min(this.lesson, 0.01);
  }

  /** Height of the ground in a lane, here or `ahead` metres further. */
  under(lane: Lane, ahead = 0): number {
    let high = 0;
    for (const i of this.items) {
      if (i.kind !== 'cake' || i.gone || i.lane !== lane) continue;
      const into = this.dist + ahead - i.z;
      if (into < 0 || into > i.len) continue;
      high = Math.max(high, i.ramp ? CAKE * Math.min(1, into / RAMP) : CAKE);
    }
    return high;
  }

  /** No obstacle between here and the open task. */
  clearAhead(): boolean {
    return !this.items.some(
      i =>
        /block|low|high|cake/.test(i.kind) &&
        !i.gone &&
        i.z + i.len > this.dist - 1 &&
        i.z < (this.gate?.z ?? Infinity)
    );
  }

  // --- One step -------------------------------------------------------------

  step(): void {
    if (this.over) return;
    this.time += DT;
    if (this.lesson > 0) {
      this.lesson -= DT;
      this.speed *= 0.9;
      return;
    }
    const boost = this.gate?.boost ? 2.6 : 1;
    const wish = this.pace * boost * (this.safe > 1 ? 0.55 : 1);
    this.speed += (wish - this.speed) * 0.07;
    this.dist += this.speed * DT;
    this.x += (this.lane * LANE - this.x) * 0.24;
    this.floor = this.under(this.lane);
    if (this.floor - this.y > STEP) this.crash();
    if (this.vy <= 0 && this.y < this.floor) {
      // Rolling up the board, or just made it onto the edge.
      if (this.y === 0) this.events.push({ is: 'climb' });
      this.y = this.floor;
      this.vy = 0;
    }
    if (this.y > this.floor || this.vy > 0) {
      this.y += this.vy * DT;
      this.vy -= GRAVITY * DT;
      if (this.y <= this.floor) {
        this.y = this.floor;
        this.vy = 0;
        this.events.push({ is: 'land' });
      }
    } else this.flat = Math.max(0, this.flat - DT);
    this.safe = Math.max(0, this.safe - DT);
    this.magnet = Math.max(0, this.magnet - DT);

    if (!this.gate && this.dist >= this.taskAt) this.ask();
    if (this.gate && this.dist >= this.gate.z) this.pass(this.gate);
    for (const i of this.items) if (!i.gone) this.touch(i);
    this.items = this.items.filter(i => i.z + i.len > this.dist - 8);
  }

  private pass(g: Gate): void {
    this.gate = null;
    const value = g.answers[this.lane + 1]!;
    const ms = Math.max(0, (g.decided - g.since) * 1000);
    // Without a lane change nobody knows how long the thinking took.
    const ok = this.teacher.answer(g.task, value, ms > 0 ? { ms } : {});
    if (ok) {
      this.solved++;
      this.streak++;
      this.peas += 5 + Math.min(5, this.streak) + (g.boost ? 3 : 0);
      this.events.push({
        is: 'right',
        lane: this.lane,
        streak: this.streak,
        boost: g.boost
      });
      if (this.streak % 5 === 0 && this.hearts < this.rules.hearts) {
        this.hearts++;
        this.events.push({ is: 'heart' });
      }
      if (this.solved % PER_STAGE === 0) {
        this.stage++;
        this.events.push({ is: 'stage', stage: this.stage });
      }
      return;
    }
    this.streak = 0;
    this.events.push({
      is: 'wrong',
      lane: this.lane,
      rightLane: (g.answers.indexOf(g.task.result) - 1) as Lane,
      task: g.task
    });
    this.lesson = 3.2;
    this.safe = 1.2;
    this.lose();
  }

  private lose(): void {
    this.hearts--;
    if (this.hearts > 0) return;
    this.over = true;
    this.events.push({ is: 'over' });
  }

  /** Against the front of a cake. */
  private crash(): void {
    const cake = this.items.find(
      i =>
        i.kind === 'cake' &&
        !i.gone &&
        i.lane === this.lane &&
        this.dist >= i.z &&
        this.dist <= i.z + i.len
    )!;
    cake.gone = true;
    this.floor = 0;
    if (this.safe <= 0) this.bump(cake);
  }

  private bump(i: Item): void {
    this.events.push({ is: 'hit', item: i, shield: this.shield });
    this.safe = 1.6;
    if (this.shield) this.shield = false;
    else {
      this.speed *= 0.3;
      this.lose();
    }
  }

  private touch(i: Item): void {
    if (i.kind === 'cake') return;
    const dz = i.z - this.dist;
    const dx = Math.abs(i.lane * LANE - this.x);
    if (i.kind === 'pea') {
      const pull = this.magnet > 0 && dz < 5;
      if (
        pull
          ? dz < 1.2
          : Math.abs(dz) < 0.7 && dx < 1 && Math.abs(i.y - this.y) < 1.1
      ) {
        if (dz < -0.7) return;
        i.gone = true;
        this.peas++;
        this.events.push({ is: 'pea', lane: i.lane, y: i.y });
      }
      return;
    }
    if (Math.abs(dz) > 0.45 || dx > 0.95) return;
    if (i.kind === 'lid' || i.kind === 'magnet') {
      if (this.y > 1.4) return;
      i.gone = true;
      if (i.kind === 'lid') this.shield = true;
      else this.magnet = 9;
      this.events.push({ is: i.kind });
      return;
    }
    if (i.kind === 'low' && this.y > STEP) return;
    if (i.kind === 'high' && this.flat > 0 && this.y < 0.3) return;
    if (this.safe > 0) return;
    // One bump, even if the thing spans all lanes.
    for (const o of this.items)
      if (o.z === i.z && o.kind !== 'pea' && o.kind !== 'cake') o.gone = true;
    this.bump(i);
  }
}
