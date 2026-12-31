/** The rules of the voyage: no DOM, no canvas, no clock. */
import {
  type AnswerOptions,
  choices,
  type Rnd,
  type Task
} from '../../core/tasks.ts';

export interface Teacher {
  next(): Task;
  answer(t: Task, value: number, o?: AnswerOptions): boolean;
}

export type Item =
  | 'ship'
  | 'harpooner'
  | 'boat'
  | 'sails'
  | 'scope'
  | 'hold'
  | 'figure'
  | 'spear'
  | 'nest'
  | 'lantern'
  | 'parrot';
export interface Ware {
  id: Item;
  name: string;
  about: string;
  price: number;
}
/** The first three cost exactly what a new captain owns. */
export const START_COINS = 500;
export const NEEDED: Ware[] = [
  { id: 'ship', name: 'Schiff', about: 'Die Pequod', price: 300 },
  { id: 'harpooner', name: 'Harpunier', about: 'Wirft genau', price: 120 },
  { id: 'boat', name: 'Ruderboot', about: 'Hängt am Schiff', price: 80 }
];
export const EXTRAS: Ware[] = [
  { id: 'scope', name: 'Fernrohr', about: 'Mehr Zeit', price: 150 },
  { id: 'sails', name: 'Rote Segel', about: 'Schneller', price: 200 },
  { id: 'hold', name: 'Laderaum', about: '24 Fässer', price: 300 },
  { id: 'nest', name: 'Krähennest', about: 'Findet Wale eher', price: 350 },
  { id: 'spear', name: 'Superharpune', about: '1 Fass mehr', price: 500 },
  { id: 'lantern', name: 'Laterne', about: 'Leuchtet am Heck', price: 180 },
  { id: 'parrot', name: 'Papagei', about: 'Sitzt beim Käpt’n', price: 250 },
  { id: 'figure', name: 'Goldwal', about: 'Glänzt am Bug', price: 800 }
];

/** Ships that go out by themselves and bring coins; any of them can grow. */
export const SHIP_PRICE = 1000;
/** Seconds for one trip. */
export const TRIP = 30;
export const SHIPS = [
  'Möwe',
  'Seehund',
  'Albatros',
  'Nordstern',
  'Seekönig',
  'Delfin',
  'Sturmvogel',
  'Krabbe',
  'Morgenrot',
  'Pinguin',
  'Seestern',
  'Wellenreiter',
  'Otter',
  'Silberfisch',
  'Klabauter',
  'Windsbraut',
  'Pelikan',
  'Hummer',
  'Polarlicht',
  'Meerjungfrau'
];
/** What the next stage of a ship is called, from stage 2 on. */
export const STAGES = [
  '2. Harpunier',
  'Größere Segel',
  'Mehr Laderaum',
  '3. Harpunier',
  'Schneller Bug',
  'Superharpunen',
  'Dampfmaschine',
  'Riesenlager',
  'Goldrumpf'
];
export const MAX_STAGE = STAGES.length + 1;
/** Every right answer is a gust that saves the fleet so many seconds. */
export const GUST = 5;
export const WARES = [...NEEDED, ...EXTRAS];

/** What a barrel of oil brings at the pier. */
export const BARREL = 50;
/** Right answers for a whole hunt, and for the white whale. */
export const ROUNDS = 3;
export const MOBY_ROUNDS = 5;
export const MOBY_COINS = 1000;
/** Moby Dick shows himself after so many whales, again and again. */
export const MOBY_EVERY = 12;
/** The first level sails the first three, every other one a sea of its own. */
export const SEAS = [
  'Atlantik',
  'Südsee',
  'Eismeer',
  'Nachtmeer',
  'Korallenmeer',
  'Goldmeer',
  'Nebelmeer',
  'Vulkanmeer',
  'Smaragdmeer',
  'Zuckermeer',
  'Geistermeer',
  'Sternenmeer'
];
const HOME = 3;
export const LEVELS = SEAS.length - HOME + 1;
/** In every level prices and income are a thousand times those before. */
export const scaleOf = (level: number): number => 1000 ** level;
/** What it costs to open a level, counted from 0: a million for the second. */
export const levelPrice = (level: number): number => 1000 ** (level + 1);
export const seaOfLevel = (level: number): string =>
  SEAS[level && level + HOME - 1]!;

const UNITS = [
  'Mio.',
  'Mrd.',
  'Bio.',
  'Brd.',
  'Trio.',
  'Trd.',
  'Quad.',
  'Qrd.',
  'Quin.',
  'Qird.',
  'Sext.'
];
/** Coins to read: 23.400, 1,25 Mio., 3 Mrd.; never more than there are. */
export function coinsOf(n: number): string {
  let unit = -1;
  while (unit < UNITS.length - 1 && n >= 1000 ** (unit + 3) * (1 - 1e-12))
    unit++;
  if (unit < 0) return String(Math.floor(n)).replace(/\B(?=(\d{3})+$)/g, '.');
  const short = Math.floor((n / 1000 ** (unit + 2)) * 100 + 1e-6) / 100;
  return `${String(short).replace('.', ',')} ${UNITS[unit]!}`;
}

export interface Progress {
  coins: number;
  own: Item[];
  /** Oil on board; it is sold as soon as the ship is at the pier. */
  barrels: number;
  whales: number;
  /** How often Moby Dick was met to the end. */
  moby: number;
  /** Whales since Moby Dick was last met. */
  since: number;
  /** For every level the stages of its ships, from 1 on. */
  fleets: number[][];
  /** The level the captain is in, counted from 0. */
  at: number;
}
const count = (v: unknown, max = 1e9): number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0
    ? Math.min(max, Math.floor(v))
    : 0;
/** The save may be damaged or from another version, so check everything. */
export function readProgress(d: Record<string, unknown>): Progress {
  const has = Array.isArray(d.own) ? d.own : [];
  const own = WARES.map(w => w.id).filter(id => has.includes(id));
  // Older versions had one fleet, the first of them by the names of the ships.
  const old = typeof d.fleet === 'object' && !Array.isArray(d.fleet);
  const all: unknown[] = Array.isArray(d.fleets) ? d.fleets : [d.fleet];
  const fleets = (all.length ? all : [[]]).slice(0, LEVELS).map(f =>
    Object.values(f ?? {})
      .map(n => count(n, MAX_STAGE) + (old ? 1 : 0))
      .filter(n => n > 0)
      .slice(0, SHIPS.length)
  );
  const at = count(d.at, fleets.length - 1);
  const lacking = NEEDED.filter(w => !own.includes(w.id));
  return {
    // Always enough for what is needed to set sail.
    coins: Math.max(
      d.coins === undefined ? START_COINS : count(d.coins, 1e60),
      lacking.reduce((n, w) => n + w.price, 0)
    ),
    own,
    barrels: count(d.barrels, 24 * LEVELS),
    whales: count(d.whales),
    moby: count(d.moby),
    since: count(d.since),
    fleets,
    at
  };
}
export const ready = (p: Progress): boolean =>
  NEEDED.every(w => p.own.includes(w.id));
export const roomOf = (p: Progress): number =>
  (p.own.includes('hold') ? 24 : 12) * (p.at + 1);
export const seaOf = (p: Progress): number =>
  p.at ? p.at + HOME - 1 : Math.floor(p.whales / 6) % HOME;
/** The ships of the level the captain is in. */
export const fleetOf = (p: Progress): number[] => p.fleets[p.at]!;
export const wareCost = (p: Progress, w: Ware): number =>
  w.price * scaleOf(p.at);

/** Opens the next level and goes there. */
export function buyLevel(p: Progress): boolean {
  const next = p.fleets.length;
  if (!ready(p) || next >= LEVELS || p.coins < levelPrice(next)) return false;
  p.coins -= levelPrice(next);
  p.fleets.push([]);
  p.at = next;
  return true;
}
/** Goes to a level that is open already. */
export function travel(p: Progress, level: number): boolean {
  if (!p.fleets[level] || p.at === level) return false;
  p.at = level;
  return true;
}

/** Buys a ware if that is possible. */
export function buy(p: Progress, id: Item): boolean {
  const ware = WARES.find(w => w.id === id)!;
  if (p.own.includes(id) || p.coins < wareCost(p, ware)) return false;
  // Nobody may be left at the pier without a ship.
  if (!ready(p) && !NEEDED.includes(ware)) return false;
  p.coins -= wareCost(p, ware);
  p.own.push(id);
  return true;
}
/** What the next stage of a ship costs, or null at the last one. */
export const stagePrice = (stage: number, level = 0): number | null =>
  stage < MAX_STAGE ? stage * 1000 * scaleOf(level) : null;
/** Coins a ship brings from one trip: 100, 300, 600 and so on to 5500. */
export const payOf = (stage: number, level = 0): number =>
  50 * stage * (stage + 1) * scaleOf(level);
/** What the fleets of all levels earn in a minute, without any gust. */
export const perMinute = (p: Progress): number =>
  p.fleets.reduce(
    (sum, ships, level) => ships.reduce((n, s) => n + payOf(s, level), sum),
    0
  ) *
  (60 / TRIP);

export function buyShip(p: Progress): boolean {
  const price = SHIP_PRICE * scaleOf(p.at);
  const ships = fleetOf(p);
  if (!ready(p) || p.coins < price || ships.length >= SHIPS.length)
    return false;
  p.coins -= price;
  ships.push(1);
  return true;
}
export function upgrade(p: Progress, ship: number): boolean {
  const ships = fleetOf(p);
  const stage = ships[ship];
  const price = stage === undefined ? null : stagePrice(stage, p.at);
  if (price === null || p.coins < price) return false;
  p.coins -= price;
  ships[ship]!++;
  return true;
}

/** The trips of the fleet; only time in the game counts. */
export class Fleet {
  /** Seconds each ship has been out. */
  private out: number[];

  /** Ships there are already do not all come in at once. */
  constructor(ships = 0) {
    this.out = Array.from({ length: ships }, (_, i) => (i * 11) % TRIP);
  }
  /** From 0, leaving, to 1, back at the pier. */
  way(ship: number): number {
    return Math.min(1, (this.out[ship] ?? 0) / TRIP);
  }
  /** Lets time pass and returns the ships that have come in. */
  pass(ships: number, secs: number): number[] {
    const back: number[] = [];
    for (let i = 0; i < ships; i++) {
      const out = (this.out[i] ?? 0) + secs;
      if (out >= TRIP) back.push(i);
      this.out[i] = out >= TRIP ? 0 : out;
    }
    return back;
  }
}

/** Sells all oil and returns the coins for it. */
export function sell(p: Progress): number {
  const coins = p.barrels * BARREL * scaleOf(p.at);
  p.coins += coins;
  p.barrels = 0;
  return coins;
}
/** Books a whale that was hit; returns the barrels that found room. */
export function stow(p: Progress, barrels: number): number {
  const got = Math.min(barrels, roomOf(p) - p.barrels);
  p.barrels += got;
  p.whales++;
  p.since++;
  return got;
}

export type Phase =
  | 'pier'
  | 'sail'
  | 'sight' // a whale blows: quick, the boat!
  | 'lower' // the boat goes down
  | 'ready' // it waits for the captain to jump in
  | 'jump'
  | 'hunt'
  | 'home';
export type Harpoon = 'empty' | 'loaded' | 'flying' | 'hit' | 'bounced';

export interface Whale {
  value: number;
  /** 0 under water, 1 up. */
  up: number;
  /** Missed target: stays out of the way until the next task. */
  gone: boolean;
}

export type Event =
  | { is: 'sight'; moby: boolean }
  | { is: 'dived' }
  | { is: 'splash' }
  | { is: 'aboard'; moby: boolean }
  | { is: 'loaded'; task: Task }
  | { is: 'throw' }
  | { is: 'right'; whale: number; barrels: number; streak: number }
  | { is: 'wrong'; whale: number; task: Task }
  | { is: 'empty' }
  | { is: 'moby' }
  | { is: 'back' }
  | { is: 'docked' };

/** Steps a harpoon needs, and how long the result of a throw stays. */
export const FLIGHT = 26;
const HIT = 105;
const BOUNCED = 110;
const LOWER = 60;
const JUMP = 45;

export class Voyage {
  phase: Phase = 'pier';
  /** Distance from the pier, in ship lengths of about four. */
  x = 0;
  speed = 0;
  /** Where the captain steers: -1, 0 or 1. */
  steer = 0;
  /** Steps since the phase began. */
  t = 0;
  /** Steps the whale still waits for the boat. */
  patience = 0;
  moby = false;

  harpoon: Harpoon = 'empty';
  /** Steps since the harpoon changed. */
  ht = 0;
  target = -1;
  task: Task | null = null;
  missed = false;
  whales: Whale[] = [];
  /** Right answers in this hunt. */
  round = 0;
  streak = 0;
  events: Event[] = [];

  private nextAt = 0;
  private asked = 0;
  private teacher: Teacher;
  private own: () => Progress;
  private rnd: Rnd;

  constructor(teacher: Teacher, own: () => Progress, rnd: Rnd = Math.random) {
    this.teacher = teacher;
    this.own = own;
    this.rnd = rnd;
  }

  private to(phase: Phase): void {
    this.phase = phase;
    this.t = 0;
  }
  private aim(h: Harpoon): void {
    this.harpoon = h;
    this.ht = 0;
  }
  private plan(): void {
    this.nextAt =
      this.x +
      (9 + this.rnd() * 9) *
        ((this.has('nest') ? 0.5 : 1) / (1 + this.own().at / 2));
  }

  private has(id: Item): boolean {
    return this.own().own.includes(id);
  }
  get rounds(): number {
    return this.moby ? MOBY_ROUNDS : ROUNDS + Math.min(5, this.own().at);
  }
  get full(): boolean {
    return this.own().barrels >= roomOf(this.own());
  }

  setSail(): boolean {
    if (this.phase !== 'pier' || !ready(this.own())) return false;
    this.x = this.speed = 0;
    this.to('sail');
    // The first whale does not keep anybody waiting.
    this.nextAt = 9;
    return true;
  }
  goHome(): void {
    if (this.phase === 'sail' || this.phase === 'sight') this.to('home');
  }
  /** The boat is let down into the water. */
  lower(): void {
    if (this.phase === 'sight') this.to('lower');
  }
  /** The captain jumps into the boat, to the harpooner. */
  jump(): void {
    if (this.phase === 'ready') this.to('jump');
  }
  /** Loading brings the next task. */
  load(): void {
    if (this.phase !== 'hunt' || this.harpoon !== 'empty') return;
    const task = this.teacher.next();
    this.task = task;
    this.missed = false;
    this.asked = 0;
    this.target = -1;
    this.whales = choices(task, 3, this.rnd).map(value => ({
      value,
      up: 0,
      gone: false
    }));
    this.aim('loaded');
    this.events.push({ is: 'loaded', task });
  }
  fire(whale: number): void {
    const w = this.whales[whale];
    if (this.phase !== 'hunt' || this.harpoon !== 'loaded' || !w) return;
    if (w.gone || w.up < 0.5) return;
    this.target = whale;
    this.aim('flying');
    this.events.push({ is: 'throw' });
  }

  step(): void {
    this.t++;
    switch (this.phase) {
      case 'pier':
        break;
      case 'sail':
        this.sail(this.steer * (this.own().own.includes('sails') ? 5.2 : 3.6));
        if (this.x < 0) this.dock();
        else if (!this.full && this.x >= this.nextAt) {
          this.moby = this.own().since >= MOBY_EVERY;
          this.patience = 60 * (this.own().own.includes('scope') ? 24 : 15);
          this.to('sight');
          this.events.push({ is: 'sight', moby: this.moby });
        }
        break;
      case 'sight':
        this.sail(0);
        if (--this.patience <= 0) {
          this.to('sail');
          this.plan();
          this.events.push({ is: 'dived' });
        }
        break;
      case 'lower':
        this.sail(0);
        if (this.t >= LOWER) {
          this.to('ready');
          this.events.push({ is: 'splash' });
        }
        break;
      case 'ready':
        this.sail(0);
        break;
      case 'jump':
        if (this.t >= JUMP) {
          this.to('hunt');
          this.round = 0;
          this.task = null;
          this.whales = [];
          this.aim('empty');
          this.events.push({ is: 'aboard', moby: this.moby });
        }
        break;
      case 'hunt':
        this.hunt();
        break;
      case 'home':
        // The way back is known, so it is quick however far it was.
        this.sail(-Math.max(9, this.x / 1.5));
        if (this.x <= 0) this.dock();
    }
  }

  private sail(wish: number): void {
    this.speed += (wish - this.speed) * 0.05;
    this.x += this.speed / 60;
  }
  private dock(): void {
    this.x = this.speed = 0;
    this.to('pier');
    this.events.push({ is: 'docked' });
  }

  private hunt(): void {
    this.ht++;
    this.asked++;
    const down = this.harpoon === 'empty' || this.harpoon === 'hit';
    this.whales.forEach((w, i) => {
      const wish = w.gone || (down && i !== this.target) ? 0 : 1;
      w.up += (wish - w.up) * 0.1;
    });
    if (this.harpoon === 'flying' && this.ht >= FLIGHT) this.land();
    else if (this.harpoon === 'bounced' && this.ht >= BOUNCED) {
      this.whales[this.target]!.gone = true;
      this.target = -1;
      this.aim('loaded');
    } else if (this.harpoon === 'hit' && this.ht >= HIT) {
      this.whales = [];
      this.task = null;
      this.target = -1;
      if (this.round < this.rounds && (this.moby || !this.full)) {
        this.aim('empty');
        this.events.push({ is: 'empty' });
      } else {
        this.to('sail');
        this.speed = 0;
        this.plan();
        this.events.push({ is: 'back' });
      }
    }
  }

  private land(): void {
    const task = this.task!;
    const { value } = this.whales[this.target]!;
    const right = value === task.result;
    // Only the first throw says what the child knows.
    if (!this.missed)
      this.teacher.answer(task, value, { ms: (this.asked * 1000) / 60 });
    if (right) {
      this.round++;
      this.streak = this.missed ? 0 : this.streak + 1;
      this.aim('hit');
      this.events.push({
        is: 'right',
        whale: this.target,
        barrels: (this.missed ? 1 : 2) + (this.has('spear') ? 1 : 0),
        streak: this.streak
      });
      if (this.moby && this.round === this.rounds)
        this.events.push({ is: 'moby' });
    } else {
      this.missed = true;
      this.streak = 0;
      this.aim('bounced');
      this.events.push({ is: 'wrong', whale: this.target, task });
    }
  }
}
