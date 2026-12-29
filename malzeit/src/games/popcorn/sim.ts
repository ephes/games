import { choices, type Rnd, type Task } from '../../core/tasks.ts';

/**
 * The rules of "Popcorn". A corn of maize hops in its pot below three plates
 * with answers. The right one bursts and shoots it to the next floor, where it
 * floats above the new plates for a while: who answers now never touches the
 * ground. Who does not lands softly and thinks as long as it takes.
 *
 * On every floor a friend is waiting as a corn. The right plate at the first go
 * makes it pop and it flies along from then on; the one in the pot always does.
 * After every few floors comes a caramel flight without any task: the more
 * friends, the wider the swarm and the more it catches. A full jar of caramel
 * saves the friend of one mistake.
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
export const JAR = 12;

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
      /** 1 for a friend that comes along, 2 for one caught in the air. */
      friend: 0 | 1 | 2;
    }
  | { is: 'wrong'; plate: Plate; task: Task; saved: boolean }
  | { is: 'task'; task: Task };

export interface Teacher {
  next(): Task;
  answer(t: Task, value: number): boolean;
}

/** What a climb that goes on brings along. */
export interface Luggage {
  /** The floors whose friends are with it. */
  crew: number[];
  jar: number;
}

/** Caramel on the way, a different figure for every flight. */
function figure(n: number, from: number, to: number): Sweet[] {
  const list: Sweet[] = [];
  const put = (x: number, y: number): void =>
    void list.push({ x: Math.max(0.9, Math.min(9.1, x)), y, gone: false });
  const long = to - from;
  for (let y = from, i = 0; y < to; y += 1.25, i++) {
    const t = (y - from) / long;
    const side = i % 2 ? 1 : -1;
    if (n === 0) put(5 + Math.sin(t * TURN * 1.6) * 3, y);
    else if (n === 1) {
      const z = (t * 3) % 2;
      put(1.8 + 6.4 * (z < 1 ? z : 2 - z), y);
    } else if (n === 2)
      put(5 + Math.sin(t * TURN) * 2.4 + side * (1 - Math.abs(t - 0.5)), y);
    else if (n === 3) put(5 + side * Math.sin(t * TURN * 1.5) * 3.4, y);
    else put(5 + Math.sin(t * TURN * 2.2) * 3.7 * (1 - t * 0.7), y);
  }
  return list;
}
const TURN = Math.PI * 2;

export class Climb {
  time = 0;
  x = WIDTH / 2;
  y: number;
  vx = 0;
  vy = 3.9;
  /** -1 to 1, in a caramel flight. */
  steer = 0;
  /** Flies to this column instead, if set. */
  aim: number | null = null;
  floor: number;
  task: Task;
  plates: Plate[] = [];
  /** Has not touched the ground since the last right answer. */
  air = true;
  /** In a caramel flight. */
  flying = false;
  /** Right answers in a row without touching the ground. */
  chain = 0;
  /** The current task was answered wrongly before. */
  missed = false;
  /** ... but the caramel saves the friend. */
  saved = false;
  mistakes = 0;
  crew: number[];
  jar: number;
  candy: Sweet[] = [];
  done = false;
  events: Event[] = [];
  /** The plate it is jumping for. */
  picked: Plate | null = null;
  private seen = 0;
  private steps = 0;
  private got = 0;
  private teacher: Teacher;
  private rnd: Rnd;

  constructor(
    teacher: Teacher,
    floor = 0,
    rnd: Rnd = Math.random,
    { crew, jar }: Luggage = { crew: [], jar: 0 }
  ) {
    this.teacher = teacher;
    this.rnd = rnd;
    this.floor = Math.min(floor, FLOORS - 1);
    this.crew = crew.filter(f => f < this.floor);
    this.jar = jar;
    this.y = this.base + PLATE + FLOAT;
    this.task = this.ask();
  }

  get base(): number {
    return groundOf(this.floor);
  }
  /** How far it reaches for caramel; every friend helps. */
  get reach(): number {
    return 1.3 + this.crew.length * 0.08;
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
        this.jar = Math.min(JAR, this.jar + 1);
        this.events.push({ is: 'sweet' });
      }
    if (this.y < this.base - 4) return;
    this.flying = false;
    this.events.push({ is: 'flown', got: this.got, of: this.candy.length });
    this.candy = [];
    this.launch();
    if (this.floor < FLOORS) this.task = this.ask();
  }

  private hop(): void {
    const before = this.y;
    const p = this.picked;
    if (p) {
      // Falls below it only if something was in the way.
      if (this.vy <= 0 && this.y < p.y) this.kick(p);
      const v = (p.x - this.x) / Math.max(DT, this.left(p));
      this.vx = Math.max(-24, Math.min(24, v));
    } else this.vx += ((WIDTH / 2 - this.x) * 3 - this.vx) * 0.12;
    this.x += this.vx * DT;
    const floats =
      this.air && !p && Math.abs(this.vy) < 4 && this.y > this.base + PLATE;
    this.vy = Math.max(
      -19,
      this.vy - GRAVITY * (floats && !this.done ? 0.28 : 1) * DT
    );
    this.y += this.vy * DT;
    if (this.vy > 0) return;
    if (p && before >= p.y && this.y <= p.y && Math.abs(p.x - this.x) < PLATE_W)
      this.choose(p);
    else if (this.y <= this.base) this.land();
  }

  private land(): void {
    this.y = this.base;
    this.vy = HOP;
    this.air = false;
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
      if (!this.missed && this.jar >= JAR) {
        this.jar = 0;
        this.saved = true;
      }
      this.mistakes++;
      this.missed = true;
      this.air = false;
      this.chain = 0;
      this.vy = 0;
      this.events.push({
        is: 'wrong',
        plate: p,
        task: this.task,
        saved: this.saved
      });
      return;
    }
    // The first one sits in the same pot and comes along in any case.
    const comes = !this.missed || this.saved || this.floor === 0;
    const friend = !this.missed && this.air ? 2 : comes ? 1 : 0;
    if (friend === 2) this.chain++;
    if (friend) this.crew.push(this.floor);
    this.missed = false;
    this.saved = false;
    for (const q of this.plates) q.broken ||= DT;
    this.events.push({ is: 'right', plate: p, floor: this.floor, friend });
    const from = this.y;
    this.floor++;
    this.air = true;
    if (FLIGHTS.includes(this.floor)) {
      this.flying = true;
      this.aim = null;
      this.got = 0;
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
