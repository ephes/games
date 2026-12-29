import { choices, type Rnd, type Task } from '../../core/tasks.ts';

/**
 * The rules of "Popcorn". A corn of maize hops in its pot below three plates
 * with answers. The right one bursts and shoots it to the next floor, where it
 * floats above the new plates for as long as a child needs for such a task: who
 * answers now never touches the ground and gets a caramel for it. Who does not
 * lands softly and thinks as long as it takes.
 *
 * On every floor a friend is waiting as a corn. The right plate at the first go
 * makes it pop and it flies along from then on; the one in the pot always does.
 * After every few floors comes a caramel flight without any task. A full jar of
 * caramel fetches a friend that was left behind; if all are there, it turns one
 * of them golden.
 */

export const DT = 1 / 60;
export const WIDTH = 10;
export const FLOORS = 24;
/** Height from one floor to the next. */
export const FLOOR = 12;
/** Height of the plates above the ground of their floor. */
export const PLATE = 3.6;
/** The caramel flights lead to these floors, the last one to the moon. */
export const FLIGHTS = [5, 10, 15, 20, FLOORS];
/** How much farther up it is where a flight leads. */
export const GAP = 44;
/** Caramels that fill the jar. */
export const JAR = 10;

const GRAVITY = 25;
const HOP = 6.5;
/** How far above the plates it floats. */
const FLOAT = 1.2;
const CRUISE = 13;
const STEER = 10;
/** Half the width of a plate. */
export const PLATE_W = 1.35;
export const RADIUS = 0.5;
/** Seconds a new task is on show before a touch counts as an answer to it. */
const LOOK = 0.35;

/** Height of the ground of a floor. */
export const groundOf = (floor: number): number =>
  floor * FLOOR + FLIGHTS.filter(f => f <= floor).length * GAP;

/** The other way round, with fractions between two floors. */
export function floorAt(y: number): number {
  let f = 0;
  while (f < FLOORS && groundOf(f + 1) <= y) f++;
  const from = groundOf(f);
  return f + (y - from) / (f < FLOORS ? groundOf(f + 1) - from : FLOOR);
}

export interface Plate {
  x: number;
  y: number;
  value: number;
  /** Counts up once it is broken. */
  broken: number;
}
export interface Sweet {
  x: number;
  y: number;
  gone: boolean;
}
export type Event =
  | { is: 'bounce' | 'sweet' | 'flight' | 'moon' }
  | { is: 'flown'; got: number; of: number }
  | {
      is: 'right';
      plate: Plate;
      floor: number;
      /** Whether the friend of the floor comes along. */
      friend: boolean;
      /** Answered before it touched the ground. */
      air: boolean;
    }
  | { is: 'wrong'; plate: Plate; task: Task }
  /** A full jar: fetches a friend, turns one golden, or finds nothing to do. */
  | { is: 'jar'; friend: number; does: 'fetch' | 'gild' | 'nothing' }
  | { is: 'task'; task: Task };

export interface Teacher {
  next(): Task;
  answer(t: Task, value: number): boolean;
  /** Seconds a child gets to answer in the air. */
  thinkTime?(t: Task): number;
}

/** What a climb that goes on brings along. */
export interface Luggage {
  /** The floors whose friends are with it. */
  crew: number[];
  jar: number;
  /** The album: 0 never met, 1 met, 2 golden. */
  friends?: readonly number[];
}

/** From side to side, a little longer at the sides than in the middle. */
const sway = (t: number, times: number): number =>
  Math.max(-1, Math.min(1, Math.sin(t * times * Math.PI * 2) * 1.35));

/**
 * Caramel on the way, a different figure for every flight. They all keep to the
 * sides, so that only those who steer catch much.
 */
function figure(n: number, from: number, to: number): Sweet[] {
  const list: Sweet[] = [];
  const long = to - from;
  for (let y = from, i = 0; y < to; y += 1.25, i++) {
    const t = (y - from) / long;
    let x: number;
    if (n === 0) x = 5 + sway(t, 1.2) * 3.5;
    else if (n === 1) x = 5 - sway(t, 1.5) * 3.7;
    else if (n === 2) x = 5 - sway(t, 1.2) * 3.6 + (i % 2 ? 0.6 : -0.6);
    else if (n === 3) {
      // Heaps left and right, with just enough time to change over.
      if (i % 10 > 5) continue;
      x = Math.floor(i / 10) % 2 ? 8 : 2;
      x += i % 2 ? 0.5 : -0.5;
    } else x = 5 + sway(t, 1.5) * 3.8;
    list.push({ x: Math.max(0.9, Math.min(9.1, x)), y, gone: false });
  }
  return list;
}

export class Climb {
  time = 0;
  x = WIDTH / 2;
  y: number;
  vx = 0;
  vy = 0;
  /** -1 to 1, in a caramel flight. */
  steer = 0;
  /** Flies to this column instead, if set. */
  aim: number | null = null;
  floor: number;
  task: Task;
  plates: Plate[] = [];
  /** Has not touched the ground since the last right answer. */
  air = true;
  /** Floats above the plates and waits for an answer. */
  floats = false;
  /** In a caramel flight. */
  flying = false;
  /** Right answers in a row without touching the ground. */
  chain = 0;
  /** The current task was answered wrongly before. */
  missed = false;
  mistakes = 0;
  crew: number[];
  jar: number;
  /** What the album says about every friend, kept up to date. */
  friends: number[];
  candy: Sweet[] = [];
  done = false;
  /** Has been steered in this caramel flight. */
  steered = false;
  events: Event[] = [];
  /** The plate it is jumping for. */
  picked: Plate | null = null;
  private sinks = false;
  private seen = 0;
  private steps = 0;
  private got = 0;
  private teacher: Teacher;
  private rnd: Rnd;

  constructor(
    teacher: Teacher,
    floor = 0,
    rnd: Rnd = Math.random,
    { crew, jar, friends = [] }: Luggage = { crew: [], jar: 0 }
  ) {
    this.teacher = teacher;
    this.rnd = rnd;
    this.floor = Math.min(floor, FLOORS - 1);
    this.crew = crew.filter(f => f < this.floor);
    this.jar = jar;
    this.friends = Array.from({ length: FLOORS }, (_, i) => friends[i] ?? 0);
    this.air = this.floor > 0;
    this.y = this.base + (this.air ? PLATE + FLOAT : 0);
    if (!this.air) this.vy = HOP;
    this.task = this.ask();
  }

  get base(): number {
    return groundOf(this.floor);
  }
  /** How far it reaches for caramel; every friend helps. */
  get reach(): number {
    return 0.95 + this.crew.length * 0.045;
  }
  /** The friends that were left behind on the way so far. */
  get behind(): number[] {
    return Array.from({ length: this.floor }, (_, i) => i).filter(
      i => !this.crew.includes(i)
    );
  }

  private ask(): Task {
    const task = this.teacher.next();
    const y = this.base + PLATE;
    this.seen = 0;
    this.plates.push(
      ...choices(task, 3, this.rnd).map((value, i) => ({
        x: 1.75 + i * 3.25,
        y,
        value,
        broken: 0
      }))
    );
    this.events.push({ is: 'task', task });
    return task;
  }

  /** Jumps for the left, middle or right plate; false if it is not there. */
  pick(column: number): boolean {
    if (this.flying || this.done || this.seen < LOOK) return false;
    const p = this.plates.find(
      p =>
        !p.broken &&
        p.y > this.base &&
        Math.round((p.x - 1.75) / 3.25) === column
    );
    if (!p) return false;
    this.picked = p;
    this.floats = false;
    this.sinks = false;
    this.kick(p);
    return true;
  }

  /** Gives it the speed to come down on the plate from above. */
  private kick(p: Plate): void {
    const over = p.y + 0.9 - this.y;
    const top = this.y + Math.max(0, this.vy) ** 2 / (2 * GRAVITY);
    if (top < p.y + 0.35 || this.vy > 0)
      this.vy = Math.sqrt(2 * GRAVITY * Math.max(over, 0.4));
    // Too far to the side for the little time that is left.
    else if (Math.abs(p.x - this.x) > this.left(p) * 12) this.vy = 8;
  }
  /** Seconds until it comes down to the height of a plate. */
  private left(p: Plate): number {
    const under = this.vy ** 2 + 2 * GRAVITY * (this.y - p.y);
    return (this.vy + Math.sqrt(Math.max(0, under))) / GRAVITY;
  }

  step(): void {
    this.time += DT;
    this.seen += DT;
    for (const p of this.plates) if (p.broken) p.broken += DT;
    this.plates = this.plates.filter(p => p.broken < 1.2);
    if (this.flying) this.fly();
    else {
      // Once the child has decided, it goes faster.
      if (this.picked && ++this.steps % 3 === 0) this.hop();
      if (!this.flying) this.hop();
    }
    this.x = Math.max(RADIUS, Math.min(WIDTH - RADIUS, this.x));
  }

  private fly(): void {
    let wish = this.steer;
    if (wish || this.aim !== null) this.steered = true;
    // Left alone, it stays in the middle.
    else if (!this.steered) wish = (WIDTH / 2 - this.x) * 0.3;
    if (this.aim !== null)
      wish = Math.max(-1, Math.min(1, (this.aim - this.x) * 1.8));
    this.vx += (wish * STEER - this.vx) * 0.22;
    this.x += this.vx * DT;
    this.vy += (CRUISE - this.vy) * 0.05;
    this.y += this.vy * DT;
    for (const s of this.candy)
      if (
        !s.gone &&
        Math.abs(s.y - this.y) < 0.9 &&
        Math.abs(s.x - this.x) < this.reach
      ) {
        s.gone = true;
        this.got++;
        this.events.push({ is: 'sweet' });
        this.fill();
      }
    if (this.y < this.base - 4) return;
    this.flying = false;
    this.events.push({ is: 'flown', got: this.got, of: this.candy.length });
    this.candy = [];
    this.launch();
    if (this.floor < FLOORS) this.task = this.ask();
  }

  /** One more caramel; a full jar is used at once. */
  private fill(): void {
    if (++this.jar < JAR) return;
    this.jar = 0;
    // Those the album does not know yet come first.
    const back = this.behind.sort(
      (a, b) => this.friends[a]! - this.friends[b]! || a - b
    )[0];
    if (back !== undefined) {
      this.join(back);
      this.events.push({ is: 'jar', friend: back, does: 'fetch' });
      return;
    }
    const plain = this.crew.find(f => this.friends[f]! < 2);
    if (plain !== undefined) this.friends[plain] = 2;
    this.events.push({
      is: 'jar',
      friend: plain ?? 0,
      does: plain === undefined ? 'nothing' : 'gild'
    });
  }
  private join(friend: number): void {
    this.crew.push(friend);
    this.friends[friend] ||= 1;
  }

  /** Above the plates, until the time to think is over. */
  private hover(): void {
    const time = this.teacher.thinkTime?.(this.task) ?? 3;
    const rest = this.seen < time;
    // Then it sinks through the gap where no friend is waiting.
    const x = rest ? WIDTH / 2 : this.floor % 2 ? 3.38 : 6.62;
    this.vx += ((x - this.x) * 4 - this.vx) * 0.15;
    this.x += this.vx * DT;
    const top = this.base + PLATE + FLOAT + Math.sin(this.time * 3.2) * 0.16;
    this.vy = (top - this.y) * 5;
    this.y += this.vy * DT;
    if (!rest && Math.abs(x - this.x) < 0.25) {
      this.floats = false;
      this.sinks = true;
      this.vy = 0;
    }
  }

  private hop(): void {
    if (this.floats) return this.hover();
    const before = this.y;
    const p = this.picked;
    if (p) {
      // Falls below it only if something was in the way.
      if (this.vy <= 0 && this.y < p.y) this.kick(p);
      const v = (p.x - this.x) / Math.max(DT, this.left(p));
      this.vx = Math.max(-24, Math.min(24, v));
    } else if (this.sinks) this.vx = 0;
    else this.vx += ((WIDTH / 2 - this.x) * 3 - this.vx) * 0.12;
    this.x += this.vx * DT;
    this.vy = Math.max(
      this.sinks ? -7 : -19,
      this.vy - GRAVITY * (this.sinks ? 0.4 : 1) * DT
    );
    this.y += this.vy * DT;
    if (this.vy > 0) return;
    if (this.air && !p && !this.sinks && !this.done && this.floor < FLOORS) {
      this.floats = this.y > this.base + PLATE;
      if (this.floats) return;
    }
    if (p && before >= p.y && this.y <= p.y && Math.abs(p.x - this.x) < PLATE_W)
      this.choose(p);
    else if (this.y <= this.base) this.land();
  }

  private land(): void {
    this.y = this.base;
    this.vy = HOP;
    this.air = false;
    this.sinks = false;
    if (this.floor >= FLOORS) {
      if (!this.done) this.events.push({ is: 'moon' });
      this.done = true;
      return;
    }
    this.chain = 0;
    this.events.push({ is: 'bounce' });
  }

  private choose(p: Plate): void {
    this.y = p.y;
    this.picked = null;
    p.broken = DT;
    // The first answer counts; after a mistake the solution was on show.
    const ok = this.missed
      ? p.value === this.task.result
      : this.teacher.answer(this.task, p.value);
    if (!ok) {
      this.mistakes++;
      this.missed = true;
      this.air = false;
      this.chain = 0;
      this.vy = 0;
      this.events.push({
        is: 'wrong',
        plate: p,
        task: this.task
      });
      return;
    }
    // The first one sits in the same pot and comes along in any case.
    const friend = !this.missed || this.floor === 0;
    const air = !this.missed && this.air;
    if (air) this.chain++;
    if (friend) this.join(this.floor);
    this.missed = false;
    this.sinks = false;
    for (const q of this.plates) q.broken ||= DT;
    this.events.push({ is: 'right', plate: p, floor: this.floor, friend, air });
    if (air) this.fill();
    const from = this.y;
    this.floor++;
    this.air = true;
    if (FLIGHTS.includes(this.floor)) {
      this.flying = true;
      this.aim = null;
      this.got = 0;
      this.steered = false;
      this.vy = 26;
      this.candy = figure(
        FLIGHTS.indexOf(this.floor),
        from + 11,
        this.base - 6
      );
      this.events.push({ is: 'flight' });
      return;
    }
    this.launch();
    this.task = this.ask();
  }

  /** Up to where it floats above the plates of its floor. */
  private launch(): void {
    const top = this.base + PLATE + FLOAT;
    this.vy = Math.sqrt(2 * GRAVITY * (top - this.y));
  }
}
