import { choices, type Rnd, type Task } from '../../core/tasks.ts';

/**
 * The rules of "Rolle, Kloß!" without any picture or sound. A dumpling rolls
 * down a laid table on three lanes. Stretches with obstacles and tasks take
 * turns: while a task is open there is nothing to dodge, so that there is
 * time to think.
 */

export const DT = 1 / 60;
export const LANE = 2;
const GRAVITY = 27;
const JUMP = 9.2;
const SQUASH = 0.7;
/** Nothing further away than this is ever drawn. */
export const VIEW = 70;

export type Lane = -1 | 0 | 1;
/** `block` dodge, `low` jump over, `high` get flat below. */
export type Kind = 'block' | 'low' | 'high' | 'pea' | 'lid' | 'magnet';
export interface Item {
  z: number;
  lane: Lane;
  kind: Kind;
  /** Which picture; only for looks. */
  look: number;
  /** Height above the table. */
  y: number;
  gone: boolean;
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
  | { is: 'jump' | 'squash' | 'land' | 'boost' | 'lid' | 'magnet' | 'over' }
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
  gemuetlich: { hearts: 5, start: 9, top: 14, think: 1.35 },
  flott: { hearts: 3, start: 12, top: 21, think: 1 }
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
    this.taskAt = this.stretch(VIEW * 0.55, 3);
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

  private add(kind: Kind, z: number, lane: Lane, y = 0): void {
    this.items.push({ kind, z, lane, y, look: this.int(12), gone: false });
  }

  /** Lays `rows` rows of obstacles from `z` on; returns where they end. */
  private stretch(z: number, rows: number): number {
    // Time between two rows: always enough for two lanes and a jump.
    const gap = Math.max(1.05, 1.55 - this.solved * 0.02) * this.pace;
    let peaLane = (this.int(3) - 1) as Lane;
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
    return z - gap * 0.35;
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
    this.taskAt = this.stretch(
      z + this.pace * 1.9,
      Math.min(4, 2 + Math.floor(this.solved / 8))
    );
    this.events.push({ is: 'task', gate: this.gate });
  }

  // --- Steering -------------------------------------------------------------

  steer(by: -1 | 1): void {
    if (this.over || this.lesson > 0) return;
    const to = this.lane + by;
    if (to < -1 || to > 1) return;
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
    if (this.y > 0) return;
    this.vy = JUMP;
    this.flat = 0;
    this.events.push({ is: 'jump' });
  }

  down(): void {
    if (this.over || this.lesson > 0) return;
    if (this.y > 0) this.vy = Math.min(this.vy, -JUMP * 1.4);
    this.flat = SQUASH;
    this.events.push({ is: 'squash' });
  }

  /** Go on without waiting for the end of the explanation. */
  skipLesson(): void {
    if (this.lesson > 0) this.lesson = Math.min(this.lesson, 0.01);
  }

  /** No obstacle between here and the open task. */
  clearAhead(): boolean {
    return !this.items.some(
      i =>
        (i.kind === 'block' || i.kind === 'low' || i.kind === 'high') &&
        !i.gone &&
        i.z > this.dist - 1 &&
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
    if (this.y > 0 || this.vy > 0) {
      this.y += this.vy * DT;
      this.vy -= GRAVITY * DT;
      if (this.y <= 0) {
        this.y = this.vy = 0;
        this.events.push({ is: 'land' });
      }
    } else this.flat = Math.max(0, this.flat - DT);
    this.safe = Math.max(0, this.safe - DT);
    this.magnet = Math.max(0, this.magnet - DT);

    if (!this.gate && this.dist >= this.taskAt) this.ask();
    if (this.gate && this.dist >= this.gate.z) this.pass(this.gate);
    for (const i of this.items) if (!i.gone) this.touch(i);
    this.items = this.items.filter(i => i.z > this.dist - 8);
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

  private touch(i: Item): void {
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
    if (i.kind === 'low' && this.y > 0.45) return;
    if (i.kind === 'high' && this.flat > 0 && this.y < 0.3) return;
    if (this.safe > 0) return;
    // One bump, even if the thing spans all lanes.
    for (const o of this.items)
      if (o.z === i.z && o.kind !== 'pea') o.gone = true;
    this.events.push({ is: 'hit', item: i, shield: this.shield });
    this.safe = 1.6;
    if (this.shield) this.shield = false;
    else {
      this.speed *= 0.3;
      this.lose();
    }
  }
}
