import { choices, type Rnd, shuffle, type Task } from '../../core/tasks.ts';

/**
 * The rules of "Rolle, Kloß!" without any picture or sound. A dumpling rolls
 * down a laid table on three lanes. Stretches with obstacles and tasks take
 * turns: while a task is open there is nothing to dodge, so that there is
 * time to think. What lies on that way sounds, crunches and bounces, the same
 * in all three lanes. Long cakes can be rolled along on top, up a board or
 * with a jump; next to one there is no way into its lane.
 *
 * Every right answer makes the dumpling grow. The third one makes it a giant
 * that nothing can stop: it hunts golden pots among the dishes behind the
 * plates and rolls right through a big cake onto the next table. Every table
 * has a twist of its own, and from the fifth on they are mixed.
 */

export const DT = 1 / 60;
export const LANE = 2;
const GRAVITY = 27;
const JUMP = 9.2;
const SQUASH = 0.7;
/** A jelly throws up to three metres high, for one second. */
const BOUNCE = 13.5;
/** Time from a jelly to the towers it carries over, in seconds. */
const OVER = 0.5;
/** Rolls up edges as high as this without a bump. */
const STEP = 0.45;
/** Nothing further away than this is ever drawn. */
export const VIEW = 70;
/** The plates are never drawn further away than this. */
export const PLATES = 56;
/** Height of a cake and length of the board that leads up to it. */
export const CAKE = 1.4;
export const RAMP = 3.6;
/** Right answers until the dumpling is a giant. */
export const GROW = 3;
/** Pace of a giant, and how far to both sides it rolls things over. */
const GIANT = 1.5;
const WIDE = 2.5;
/** A golden pot has to be met; it hops aside for a giant in another lane. */
const AIM = 1.1;
const STOMP = 7;
/** Rows of dishes on the first table, and the time between two of them. */
const FEAST = 18;
const ROW = 0.4;
/** Things weigh less at midnight. */
const FEATHER = 0.55;
/** How hard a gummy throws up, and the notes of the bars on the way. */
const HOP = 7;
const TUNE = [0, 2, 4, 7, 4, 7, 4, 2];

export type Lane = -1 | 0 | 1;
/**
 * `block` dodge, `low` jump over, `high` get flat below, `cake` climb,
 * `jelly` bounces, `tower` only a jelly carries over it, `apple` rolls towards
 * the dumpling: dodge or jump. A `lake` of cocoa is crossed on biscuits
 * (`keks`). `pot` and `torte`, the end of a table, are for giants. `bar`,
 * `puff` and `gummy` make the way to the plates sound, crunch and bounce.
 */
export type Kind =
  | 'block'
  | 'low'
  | 'high'
  | 'cake'
  | 'jelly'
  | 'tower'
  | 'apple'
  | 'lake'
  | 'keks'
  | 'pot'
  | 'torte'
  | 'bar'
  | 'puff'
  | 'gummy'
  | 'pea'
  | 'heart'
  | 'lid'
  | 'magnet';
/** What costs a heart. */
export const hurts = (i: Item): boolean =>
  /^(block|low|high|cake|tower|apple)$/.test(i.kind);

/** What makes a table different from the others. */
export type Twist = 'apples' | 'lake' | 'moon';
export interface Table {
  /** Colours and room. */
  look: number;
  twists: readonly Twist[];
}
/** The first tables, each with something new. */
export const TABLES: readonly Table[] = [
  { look: 0, twists: [] },
  { look: 1, twists: ['apples'] },
  { look: 2, twists: ['lake'] },
  { look: 3, twists: ['moon'] }
];
/** Larger pieces of a table that take turns behind the rows of obstacles. */
type Piece = 'leap' | 'buffet' | 'rush' | 'lake' | 'hops';
const PIECE: Record<Twist, Piece> = {
  apples: 'rush',
  lake: 'lake',
  moon: 'hops'
};
const LANES: readonly Lane[] = [-1, 0, 1];
/** Rows of dishes in the feast of each look. */
const DISHES: readonly (readonly Kind[])[][] = [
  [
    ['tower', 'block', 'tower'],
    ['low', 'low', 'low'],
    ['block', 'tower', 'block'],
    ['high', 'high', 'high'],
    ['block', 'block', 'block'],
    ['jelly', 'tower', 'jelly']
  ],
  [
    ['apple', 'apple', 'apple'],
    ['block', 'apple', 'block'],
    ['apple', 'jelly', 'apple'],
    ['low', 'low', 'low'],
    ['tower', 'apple', 'tower']
  ],
  [
    ['tower', 'tower', 'tower'],
    ['jelly', 'block', 'jelly'],
    ['block', 'tower', 'block'],
    ['tower', 'jelly', 'tower']
  ],
  [
    ['high', 'high', 'high'],
    ['block', 'jelly', 'block'],
    ['jelly', 'tower', 'jelly'],
    ['block', 'block', 'block'],
    ['low', 'low', 'low']
  ]
];
/**
 * The way to the plates: `b` a bar that sounds, `p` puffs, `g` gummies, `e`
 * peas, `h` peas as high as a jump, always in all lanes, so that nothing gives
 * the answer away. The high peas come second, since for a
 * quick child who knows its tables the way is only two beats long.
 */
const WAYS = ['bh.bbb', 'ph.bbbb', 'eh.g.bb', 'bh.ppbb', 'ph.bbg.'];
export interface Item {
  z: number;
  lane: Lane;
  kind: Kind;
  /** Which picture; only for looks. */
  look: number;
  /** Height above the table. */
  y: number;
  gone: boolean;
  /** Cakes, lakes and biscuits reach from `z` this far, boards included. */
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
  | { is: 'smash'; item: Item; count: number }
  | { is: 'pot'; item: Item; got: number; of: number }
  | { is: 'bar'; note: number }
  | { is: 'puff'; item: Item }
  | { is: 'giant' }
  | {
      is:
        | 'jump'
        | 'squash'
        | 'land'
        | 'stomp'
        | 'bounce'
        | 'hop'
        | 'splash'
        | 'dry'
        | 'boost'
        | 'climb'
        | 'bonk'
        | 'lid'
        | 'magnet'
        | 'over';
    }
  | { is: 'heart' }
  | { is: 'stage'; table: Table; smashed: number; got: number; of: number };

export interface Rules {
  hearts: number;
  start: number;
  top: number;
  /** Factor on the time to think. */
  think: number;
  /** Right answers in a row that give a lost heart back. */
  heal: number;
  /** With this few hearts, one lies behind the right plate after a mistake. */
  mercy: number;
}
export const RULES: Record<Mode, Rules> = {
  gemuetlich: { hearts: 5, start: 11.5, top: 19, think: 1, heal: 1, mercy: 4 },
  flott: { hearts: 3, start: 13.5, top: 25, think: 0.8, heal: 5, mercy: 1 }
};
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
  table: Table = TABLES[0]!;
  /** Right answers since the last time it was a giant. */
  size = 0;
  giant = false;
  /** Things rolled over by this giant, and in the whole run. */
  smashed = 0;
  toppled = 0;
  /** Golden pots met by this giant, and how many there are. */
  pots = 0;
  potsOf = 0;
  /** The cocoa it is crossing, and whether it is in it right now. */
  lake: Item | null = null;
  wet = false;
  private dunked = false;
  over = false;
  items: Item[] = [];
  gate: Gate | null = null;
  events: Event[] = [];
  /** Where the current stretch ends and the next task appears. */
  private taskAt: number;
  /** Pieces still to come on this table, the next one last. */
  private deck: Piece[] = [];
  private lastPiece: Piece | null = null;
  private teacher: Teacher;
  private rnd: Rnd;

  constructor(mode: Mode, teacher: Teacher, rnd: Rnd = Math.random) {
    this.rules = RULES[mode];
    this.teacher = teacher;
    this.rnd = rnd;
    this.hearts = this.rules.hearts;
    this.speed = this.rules.start;
    // Room to find out how it rolls.
    this.trail();
    this.taskAt = this.stretch(this.pace * 3.7, 1);
  }

  /** Every table starts faster, and every solved task adds a little. */
  get pace(): number {
    const { start, top } = this.rules;
    return top - (top - start) * 0.82 ** this.stage * 0.985 ** this.solved;
  }

  has(twist: Twist): boolean {
    return this.table.twists.includes(twist);
  }
  private get gravity(): number {
    return GRAVITY * (this.has('moon') ? FEATHER : 1);
  }
  /** How high a jump goes. */
  get peak(): number {
    return JUMP ** 2 / (2 * this.gravity);
  }
  /** As if thrown up by a jelly; lower at midnight, else it leaves the picture. */
  private get bounce(): number {
    return this.has('moon') ? 10.5 : BOUNCE;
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

  /** Only peas at the beginning of a table, once to the side and back. */
  private trail(): void {
    const side = this.int(2) ? 1 : -1;
    for (let i = 0; i < 9; i++) {
      const lane = i < 3 || i > 5 ? 0 : side;
      this.add('pea', this.dist + this.pace * (1 + i * 0.25), lane);
    }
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

  /**
   * Dishes in all lanes for the giant, a golden pot in every third row, and a
   * cake as wide as the table.
   */
  private feast(z: number): void {
    const rows = DISHES[this.table.look]!;
    const gap = this.pace * ROW;
    const n = FEAST + 2 * Math.min(this.stage, 4);
    const turn = this.int(rows.length);
    let at: Lane = 0;
    this.pots = this.potsOf = 0;
    for (let i = 0; i < n; i++, z += gap) {
      const gold = i % 3 === 2;
      if (gold) {
        // The first one stands in the middle, never two in the same lane.
        if (this.potsOf++) {
          const next = LANES.filter(
            l => l !== at && (this.stage > 0 || Math.abs(l - at) === 1)
          );
          at = next[this.int(next.length)]!;
        }
        this.add('pot', z, at);
      }
      LANES.forEach((l, k) => {
        if (!gold || l !== at)
          this.add(rows[(i + turn) % rows.length]![k]!, z, l);
      });
    }
    this.add('torte', z + gap, 0);
  }

  /** Over a wall of towers with the help of a jelly. */
  private leap(z: number): number {
    const at = LANES[this.int(3)]!;
    for (const l of LANES) {
      this.add(l === at ? 'jelly' : 'block', z, l);
      this.add('tower', z + this.pace * OVER, l);
    }
    // Peas along the flight.
    for (let p = 1; p < 9; p++) {
      const t = p / 9;
      this.add(
        'pea',
        z + this.pace * t,
        at,
        this.bounce * t - (this.gravity / 2) * t * t
      );
    }
    return z + this.pace * 2;
  }

  /** The lane next to this one, on a side by chance. */
  private beside(lane: Lane): Lane {
    return (lane === 0 ? (this.int(2) ? 1 : -1) : 0) as Lane;
  }

  /** Apples come rolling, row after row, with a way through. */
  private rush(z: number): number {
    const gap = this.pace * 0.95;
    let free = LANES[this.int(3)]!;
    for (let i = 0; i < 4; i++, z += gap) {
      const others = LANES.filter(l => l !== free);
      if (i) for (const l of others) this.add('apple', z, l);
      else this.add('apple', z, others[this.int(2)]!);
      for (let p = 0; p < 3; p++) this.add('pea', z + (p - 1) * 1.5, free);
      if (this.int(4)) free = this.beside(free);
    }
    return z;
  }

  /** A lake of cocoa with a winding bridge of biscuits. */
  private flood(z: number): number {
    const part = this.pace * 1.2;
    const n = 3;
    let lane = LANES[this.int(3)]!;
    this.add('lake', z, 0, 0, part * n);
    for (let i = 0; i < n; i++) {
      // Both biscuits lie side by side for a moment, to change over.
      const from = z + i * part - (i ? this.pace * 0.7 : 0.8);
      this.add('keks', from, lane, 0, z + (i + 1) * part - from + 0.8);
      for (let p = 0; p < 4; p++)
        this.add('pea', z + (i + 0.12 + p * 0.17) * part, lane);
      lane = this.beside(lane);
    }
    return z + part * n + this.pace * 0.6;
  }

  /** At midnight: walls of cups in all lanes, to fly over in one leap. */
  private hops(z: number): number {
    const gap = this.pace * 1.75;
    for (let i = 0; i < 2; i++, z += gap) this.wall(z);
    return z - gap * 0.35;
  }

  private wall(z: number): void {
    for (const l of LANES) this.add('block', z, l);
  }

  /** Lays `rows` rows of obstacles from `z` on; returns where they end. */
  private stretch(z: number, rows: number, piece: Piece | null = null): number {
    const moon = this.has('moon');
    // Time between two rows: always enough for two lanes and a jump.
    const gap =
      Math.max(moon ? 1.6 : 1.05, 1.55 - this.solved * 0.02) * this.pace;
    /** How high the peas lead over something. */
    const leap = moon ? 2.5 : 1.5;
    let peaLane = LANES[this.int(3)]!;
    for (let i = 0; i < rows; i++, z += gap) {
      const free = LANES[this.int(3)]!;
      const others = LANES.filter(l => l !== free);
      let lift = 0;
      if (this.has('apples') && this.rnd() < 0.6)
        for (const l of others) this.add('apple', z, l);
      else if (moon && this.rnd() < 0.5) {
        this.wall(z);
        lift = 1;
      } else
        switch (this.solved < 2 ? this.int(3) : this.int(7)) {
          case 0:
            this.add('block', z, others[this.int(2)]!);
            break;
          case 1:
            for (const l of LANES) this.add('low', z, l);
            lift = 1;
            break;
          case 2:
          case 3:
            for (const l of others) this.add('block', z, l);
            break;
          case 4:
            // At midnight everything can be jumped over.
            for (const l of LANES) this.add(moon ? 'low' : 'high', z, l);
            if (moon) lift = 1;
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
        const arc = lift * Math.max(0, leap - (at / 3) ** 2 * leap);
        this.add('pea', z + at, free, arc);
      }
      if (peaLane !== free && i > 0)
        this.add('pea', z - gap / 2, Math.trunc((peaLane + free) / 2) as Lane);
      peaLane = free;
      if (this.rnd() < 0.09)
        this.add(this.rnd() < 0.5 ? 'lid' : 'magnet', z + gap / 2, free, 0.3);
    }
    switch (piece) {
      case 'buffet':
        return this.buffet(z);
      case 'lake':
        return this.flood(z);
      case 'rush':
        return this.rush(z) - gap * 0.35;
      case 'hops':
        return this.hops(z);
      case 'leap':
        return this.leap(z) - gap * 0.35;
      default:
        return z - gap * 0.35;
    }
  }

  /** The next piece: what is new here and one old one come first, mixed. */
  private piece(): Piece {
    if (!this.deck.length) {
      const old = shuffle<Piece>(['leap', 'buffet'], this.rnd);
      const own = this.table.twists.map(t => PIECE[t]);
      const first = shuffle([...own, old[0]!], this.rnd);
      this.deck = [old[1]!, ...first];
      // Never the same one twice in a row.
      if (this.deck.at(-1) === this.lastPiece)
        this.deck.unshift(this.deck.pop()!);
    }
    return (this.lastPiece = this.deck.pop()!);
  }

  private ask(): void {
    const task = this.teacher.next();
    const think = this.teacher.thinkTime(task) * this.rules.think;
    const z = this.dist + Math.max(PLATES, this.pace * think);
    this.gate = {
      z,
      task,
      answers: choices(task, 3, this.rnd) as [number, number, number],
      since: this.time,
      decided: this.time,
      boost: false
    };
    // The last bit belongs to the plates.
    this.way(this.dist + this.pace * 1.2, z - this.pace * 1.6);
    // Behind the third plate waits the feast, for all to see.
    this.taskAt = Infinity;
    if (this.size === GROW - 1) this.feast(z + this.pace * 1.3);
    // Room enough also for someone who arrives at full speed.
    else this.goOn(z + this.pace * 1.6, this.piece());
    this.events.push({ is: 'task', gate: this.gate });
  }

  /** Something that sounds, crunches and bounces while there is time to think. */
  private way(from: number, until: number): void {
    const beat = this.pace * 0.4;
    let way = this.int(WAYS.length);
    let at = 0;
    let note = 0;
    for (let z = from; z < until; z += beat) {
      const what = WAYS[way]![at]!;
      if (what === 'b') {
        this.add('bar', z, 0);
        this.items.at(-1)!.look = TUNE[note++ % TUNE.length]!;
      } else if (what === 'h') this.arc(z);
      else if (what !== '.')
        for (const l of LANES)
          this.add(
            what === 'p' ? 'puff' : what === 'g' ? 'gummy' : 'pea',
            z,
            l
          );
      if (++at < WAYS[way]!.length) continue;
      at = 0;
      way = (way + 1 + this.int(WAYS.length - 1)) % WAYS.length;
    }
  }

  /** Peas along the top of a jump, out of reach for someone who only rolls. */
  private arc(z: number): void {
    for (const t of [-0.16, 0, 0.16])
      for (const l of LANES)
        this.add(
          'pea',
          z + this.pace * t,
          l,
          this.peak - (this.gravity / 2) * t * t
        );
  }

  private goOn(z: number, piece: Piece | null): void {
    // A leap is over quickly, so there is one more row in front of it.
    const rows = (piece === 'leap' ? 3 : 2) + (this.stage > 2 ? 1 : 0);
    this.taskAt = this.stretch(z, rows, piece);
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

  /** Always a jump; only `take` rolls at full speed. */
  up(): void {
    if (this.over || this.lesson > 0) return;
    if (this.y > this.floor) return;
    this.vy = this.giant ? STOMP : JUMP;
    this.flat = 0;
    this.events.push({ is: 'jump' });
  }

  /** Straight to this plate at full speed, if nothing is in the way. */
  take(lane: Lane): boolean {
    const g = this.gate;
    if (!g || this.over || this.lesson > 0 || !this.clearAhead()) return false;
    if (lane !== this.lane) {
      this.lane = lane;
      g.decided = this.time;
    }
    if (!g.boost) {
      g.boost = true;
      this.events.push({ is: 'boost' });
    }
    return true;
  }

  down(): void {
    if (this.over || this.lesson > 0 || this.giant) return;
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
        hurts(i) &&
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
    const boost = this.gate?.boost ? 2.6 : this.giant ? GIANT : 1;
    const slow = (this.safe > 1 ? 0.55 : 1) * (this.wet ? 0.6 : 1);
    const wish = this.pace * boost * slow;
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
      this.vy -= this.gravity * DT;
      if (this.y <= this.floor) {
        this.y = this.floor;
        this.vy = 0;
        if (this.giant) this.stomp();
        else this.events.push({ is: 'land' });
      }
    } else this.flat = Math.max(0, this.flat - DT);
    this.safe = Math.max(0, this.safe - DT);
    this.magnet = Math.max(0, this.magnet - DT);

    this.wade();
    if (!this.gate && this.dist >= this.taskAt) this.ask();
    if (this.gate && this.dist >= this.gate.z) this.pass(this.gate);
    for (const i of this.items) if (!i.gone) this.touch(i);
    this.items = this.items.filter(i => i.z + i.len > this.dist - 8);
  }

  /** Is there something of this kind below, in this lane or in all? */
  private on(kind: 'lake' | 'keks', lane: Lane): Item | undefined {
    return this.items.find(
      i =>
        i.kind === kind &&
        i.lane === lane &&
        this.dist >= i.z &&
        this.dist <= i.z + i.len
    );
  }

  /** Cocoa does not hurt, but it is slow, and the peas lie on the biscuits. */
  private wade(): void {
    const lake = this.on('lake', 0) ?? null;
    const wet = !!lake && this.y <= 0.05 && !this.on('keks', this.lane);
    if (wet && !this.wet) {
      this.dunked = true;
      this.events.push({ is: 'splash' });
    }
    this.wet = wet;
    if (this.lake && !lake) {
      if (!this.dunked) {
        this.peas += 8;
        this.events.push({ is: 'dry' });
      }
      this.dunked = false;
    }
    this.lake = lake;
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
      if (
        this.streak % this.rules.heal === 0 &&
        this.hearts < this.rules.hearts
      ) {
        this.hearts++;
        this.events.push({ is: 'heart' });
      }
      if (++this.size === GROW) {
        this.giant = true;
        this.smashed = 0;
        this.events.push({ is: 'giant' });
      }
      return;
    }
    this.streak = 0;
    this.events.push({
      is: 'wrong',
      lane: this.lane,
      rightLane: this.rightLane(g),
      task: g.task
    });
    this.lesson = 3.2;
    this.safe = 1.2;
    if (this.size === GROW - 1) {
      // The feast waits for the next right answer.
      this.items = this.items.filter(i => i.z < this.dist);
      this.goOn(this.dist + this.pace * 2.2, null);
    } else {
      // Room to get going again, and to fetch the heart.
      const more = this.pace;
      for (const i of this.items) if (i.z > this.dist) i.z += more;
      this.taskAt += more;
    }
    this.lose();
    if (this.hearts <= this.rules.mercy)
      this.add('heart', this.dist + this.pace * 1.1, this.rightLane(g), 0.2);
  }

  private rightLane(g: Gate): Lane {
    return (g.answers.indexOf(g.task.result) - 1) as Lane;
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

  /** Through the big cake onto the next table, as small as at the start. */
  private nextTable(): void {
    const { smashed, pots: got, potsOf: of } = this;
    if (got === of) {
      this.peas += 10;
      this.shield = true;
    }
    this.giant = false;
    this.size = 0;
    this.stage++;
    this.table = TABLES[this.stage] ?? this.mixed();
    this.deck = [];
    this.safe = 1;
    this.items = [];
    // The lake is new and has no rows of its own, so it comes at once.
    const first = this.has('lake') ? 'lake' : null;
    this.lastPiece = first;
    // Time for the cream to go and to read what is new here.
    this.trail();
    this.goOn(this.dist + this.pace * 4.2, first);
    this.events.push({ is: 'stage', table: this.table, smashed, got, of });
  }

  /** After the first four: another look than before and two twists at once. */
  private mixed(): Table {
    const looks = TABLES.map(t => t.look).filter(l => l !== this.table.look);
    const look = looks[this.int(looks.length)]!;
    const day: Twist[] = ['apples', 'lake'];
    return {
      look,
      twists: look === 3 ? ['moon', day[this.int(2)]!] : day
    };
  }

  /** A giant lands: what stands close by falls over, pots do not. */
  private stomp(): void {
    this.events.push({ is: 'stomp' });
    for (const i of this.items)
      if (
        !i.gone &&
        i.kind !== 'pot' &&
        i.kind !== 'torte' &&
        i.z < this.dist + this.pace * ROW * 2.5
      )
        this.smash(i);
  }

  private smash(i: Item): void {
    i.gone = true;
    this.smashed++;
    this.toppled++;
    this.peas++;
    this.events.push({ is: 'smash', item: i, count: this.smashed });
  }

  private touch(i: Item): void {
    if (i.kind === 'cake') return;
    const dz = i.z - this.dist;
    const dx = Math.abs(i.lane * LANE - this.x);
    if (this.giant && i.kind !== 'pea') {
      if (dz > 1.2) return;
      if (i.kind === 'torte') this.nextTable();
      else if (i.kind === 'pot') {
        // Too late once it is past.
        if (dx > AIM || dz < -0.8) return;
        i.gone = true;
        this.peas += 3;
        this.pots++;
        this.events.push({
          is: 'pot',
          item: i,
          got: this.pots,
          of: this.potsOf
        });
      } else if (dx <= WIDE) this.smash(i);
      return;
    }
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
    if (i.kind === 'bar') {
      if (dz > 0 || this.y > 0.3) return;
      i.gone = true;
      this.events.push({ is: 'bar', note: i.look });
      return;
    }
    // At full speed a step is longer than most things.
    const reach = this.gate?.boost ? this.speed * DT : 0.45;
    if (Math.abs(dz) > reach || dx > 0.95) return;
    if (i.kind === 'puff') {
      if (this.y > 0.8) return;
      i.gone = true;
      this.events.push({ is: 'puff', item: i });
      return;
    }
    if (i.kind === 'gummy') {
      // Someone in a hurry does not stop for it.
      if (this.vy > 0 || this.y > 0.8 || this.gate?.boost) return;
      this.vy = this.has('moon') ? HOP * 0.72 : HOP;
      this.y = Math.max(this.y, 0.1);
      this.flat = 0;
      this.events.push({ is: 'hop' });
      return;
    }
    if (i.kind === 'heart') {
      i.gone = true;
      if (this.hearts < this.rules.hearts) this.hearts++;
      this.events.push({ is: 'heart' });
      return;
    }
    if (i.kind === 'lid' || i.kind === 'magnet') {
      if (this.y > 1.4) return;
      i.gone = true;
      if (i.kind === 'lid') this.shield = true;
      else this.magnet = 9;
      this.events.push({ is: i.kind });
      return;
    }
    if (i.kind === 'jelly') {
      // Also catches someone who jumped onto it.
      if (this.vy > 0 || this.y > 1.7) return;
      this.vy = this.bounce;
      this.y = Math.max(this.y, 0.1);
      this.flat = 0;
      this.events.push({ is: 'bounce' });
      return;
    }
    if (!hurts(i)) return;
    if (i.kind === 'tower' && this.y > 2) return;
    if (i.kind === 'block' && this.y > 1.9) return;
    if (i.kind === 'apple' && this.y > 1) return;
    if (i.kind === 'low' && this.y > STEP) return;
    if (i.kind === 'high' && this.flat > 0 && this.y < 0.3) return;
    if (this.safe > 0) return;
    // One bump, even if the thing spans all lanes.
    for (const o of this.items)
      if (o.z === i.z && hurts(o) && o.kind !== 'cake') o.gone = true;
    this.bump(i);
  }
}
