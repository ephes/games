import type { Rnd, Task } from '../../core/tasks.ts';

/**
 * The rules of "Naschgarten". A bed is a multiplication: so many rows with so
 * many plants each. Whoever knows the product may harvest all of them.
 */

export interface Crop {
  id: string;
  /** Plural, as in "je 7 Erdbeeren". */
  name: string;
  /** What a single huge one is called. */
  giant: string;
  /** Right clouds until ripe; nothing grows by waiting. */
  drops: number;
  /** Coins to unlock it. */
  price: number;
  /** Coins for a single piece. */
  worth: number;
}
export const CROPS: Crop[] = [
  {
    id: 'radies',
    name: 'Radieschen',
    giant: 'Riesenradieschen',
    drops: 1,
    price: 0,
    worth: 0.25
  },
  {
    id: 'moehre',
    name: 'Möhren',
    giant: 'Riesenmöhre',
    drops: 2,
    price: 0,
    worth: 0.35
  },
  {
    id: 'erdbeere',
    name: 'Erdbeeren',
    giant: 'Riesenerdbeere',
    drops: 2,
    price: 40,
    worth: 0.5
  },
  {
    id: 'tomate',
    name: 'Tomaten',
    giant: 'Riesentomate',
    drops: 3,
    price: 90,
    worth: 0.7
  },
  {
    id: 'mais',
    name: 'Maiskolben',
    giant: 'Riesenmais',
    drops: 3,
    price: 180,
    worth: 1
  },
  {
    id: 'kuerbis',
    name: 'Kürbisse',
    giant: 'Riesenkürbis',
    drops: 4,
    price: 320,
    worth: 1.5
  }
];
export const cropOf = (id: string): Crop =>
  CROPS.find(c => c.id === id) ?? CROPS[0]!;

export interface Helper {
  id: 'bienen' | 'regentonne' | 'igel';
  name: string;
  text: string;
  price: number;
}
export const HELPERS: Helper[] = [
  {
    id: 'bienen',
    name: 'Bienenkorb',
    text: 'Jede richtige Wolke bringt 1 Taler.',
    price: 80
  },
  {
    id: 'regentonne',
    name: 'Regentonne',
    text: 'Nach Regen werden 2 Beete golden.',
    price: 150
  },
  {
    id: 'igel',
    name: 'Igel Ingo',
    text: 'Mehr Kundschaft, mehr Taler.',
    price: 260
  }
];

/** Coins for the third, fourth, fifth and sixth bed. */
export const BED_PRICES = [25, 60, 120, 220];
export const MAX_BEDS = 2 + BED_PRICES.length;

export interface Bed {
  crop: string;
  a: number;
  b: number;
  /** Rain it had so far. */
  drops: number;
  /** One single plant that grows as big as the bed. */
  giant?: true;
  /** What the pulls at the giant came to so far. */
  pulls?: number[];
  /** Where the rainbow ended: the harvest brings more coins. */
  gold?: true;
  /** Counted wrong once: snails take half, and it is not asked again. */
  missed?: true;
}
export interface Order {
  who: number;
  crop: string;
  n: number;
  pay: number;
}
export interface Garden {
  coins: number;
  beds: (Bed | null)[];
  crops: string[];
  helpers: string[];
  stock: Record<string, number>;
  orders: Order[];
  /** Beds harvested so far. */
  harvests: number;
  delivered: number;
  /** Right answers since the last giant was sown. */
  seeds: number;
  /** Kilos of the heaviest giant so far, by crop. */
  giants: Record<string, number>;
  /** Animals whose wish came true. */
  wishes: string[];
}

/**
 * The friends who come to help with a giant. The first giant of a crop brings
 * a new one, who stays, helps with this crop from then on and has a wish.
 */
export const ANIMALS = [
  {
    id: 'maus',
    name: 'Maus Minna',
    crop: 'radies',
    wish: 'eine Schaukel',
    price: 80
  },
  {
    id: 'frosch',
    name: 'Frosch Fiete',
    crop: 'moehre',
    wish: 'einen Teich',
    price: 130
  },
  {
    id: 'spatz',
    name: 'Spatz Paule',
    crop: 'erdbeere',
    wish: 'ein Vogelhaus',
    price: 190
  },
  {
    id: 'ente',
    name: 'Ente Elli',
    crop: 'tomate',
    wish: 'eine Badewanne',
    price: 270
  },
  {
    id: 'eichhorn',
    name: 'Eichhorn Emil',
    crop: 'mais',
    wish: 'ein Baumhaus',
    price: 370
  },
  {
    id: 'dachs',
    name: 'Dachs Dörte',
    crop: 'kuerbis',
    wish: 'eine Hängematte',
    price: 480
  }
] as const;
export type Animal = (typeof ANIMALS)[number];
export const residents = (g: Garden): Animal[] =>
  ANIMALS.filter(a => g.giants[a.crop]);
/** Who helps with this crop, if anybody does already. */
export const helperOf = (g: Garden, crop: string): Animal | undefined =>
  residents(g).find(a => a.crop === crop);

/** Pulls until a giant gives way, each a task and one more friend. */
export const PULLS = 4;
/** Who pulls with Moritz, in order; the one who belongs to the crop is last. */
export function team(g: Garden, crop: string): Animal[] {
  const last = ANIMALS.find(a => a.crop === crop) ?? ANIMALS[0];
  const others = ANIMALS.filter(a => a !== last);
  // Who lives here already comes first.
  others.sort((a, b) => +!g.giants[a.crop] - +!g.giants[b.crop]);
  return [...others.slice(0, PULLS - 1), last];
}

const MOST_SEEDS = 18;
/** Right answers until the next seed grows into a giant; the first is near. */
export const seedsFor = (g: Garden): number =>
  Math.min(MOST_SEEDS, 6 + 3 * Object.keys(g.giants).length);
export const giantReady = (g: Garden): boolean => g.seeds >= seedsFor(g);

export const PEOPLE = [
  'Oma Erna',
  'Bäcker Bruno',
  'Köchin Leyla',
  'Herr Mümmel',
  'Tante Trude',
  'Familie Yıldız',
  'Lehrerin Ida',
  'Kapitän Knut'
];

const orderCount = (g: Garden): number => (g.helpers.includes('igel') ? 3 : 2);

export function newOrder(g: Garden, rnd: Rnd): Order {
  const crop = cropOf(g.crops[Math.floor(rnd() * g.crops.length)]!);
  // Mostly what one or two beds give, later more.
  const steps = 9 + Math.min(8, Math.floor(g.delivered / 4));
  const n = 8 + Math.floor(rnd() * steps) * 4 + Math.floor(rnd() * 4);
  const extra = g.helpers.includes('igel') ? 1.25 : 1;
  const taken = g.orders.map(o => o.who);
  let who = Math.floor(rnd() * PEOPLE.length);
  while (taken.includes(who)) who = (who + 1) % PEOPLE.length;
  return {
    who,
    crop: crop.id,
    n,
    pay: Math.max(3, Math.round((n * crop.worth + 3) * extra))
  };
}

export function fillOrders(g: Garden, rnd: Rnd): void {
  while (g.orders.length < orderCount(g)) g.orders.push(newOrder(g, rnd));
}

/** How many of a crop are ordered beyond what is there or in a bed. */
export function missing(g: Garden, crop: string): number {
  let have = g.stock[crop] ?? 0;
  for (const b of g.beds)
    if (b && b.crop === crop && !b.giant) have += b.a * b.b;
  return Math.max(
    0,
    ...g.orders.filter(o => o.crop === crop).map(o => o.n - have)
  );
}

/** What a big bed should bring, if the tasks allow it. */
const BIG = 24;
type Size = Pick<Task, 'a' | 'b' | 'result'>;
/**
 * Two tasks to choose from, first the small one, then the big one that pays
 * more. What was drawn but not used goes to `rest`, so that nothing the child
 * has to practise gets lost.
 */
export function twoTasks<T extends Size>(next: () => T, rest: T[]): [T, T] {
  const first = next();
  const others: T[] = [];
  const far = (t: T): number =>
    Math.max(t.result, first.result) / Math.min(t.result, first.result);
  // Clearly different, and the big one worth the trouble.
  const good = (t: T): boolean =>
    far(t) >= 1.6 && Math.max(t.result, first.result) >= BIG;
  while (others.length < 6 && !others.some(good)) others.push(next());
  const second =
    others.find(good) ?? others.reduce((x, y) => (far(y) > far(x) ? y : x));
  rest.push(...others.filter(t => t !== second));
  return first.result <= second.result ? [first, second] : [second, first];
}

export function plant(
  g: Garden,
  at: number,
  crop: string,
  t: Pick<Task, 'a' | 'b'>
): void {
  if (g.beds[at] !== null || !g.crops.includes(crop)) return;
  const giant = giantReady(g);
  if (giant) g.seeds = 0;
  g.beds[at] = {
    crop,
    a: t.a,
    b: t.b,
    drops: 0,
    ...(giant && { giant })
  };
}

/** The very first bed is under way already, so that there is a task at once. */
export function welcome(g: Garden, t: Pick<Task, 'a' | 'b'>): void {
  if (g.harvests || g.beds.some(b => b)) return;
  plant(g, 0, 'radies', t);
}

type Plant = Pick<Bed, 'crop' | 'drops' | 'giant'>;
/** Rain a bed needs altogether. */
export const needs = (b: Pick<Bed, 'crop' | 'giant'>): number =>
  b.giant ? 3 : cropOf(b.crop).drops;
export const ripe = (b: Plant): boolean => b.drops >= needs(b);
/** From a sprout to 1, which is ripe. */
export const growth = (b: Plant): number =>
  0.2 + 0.8 * Math.min(1, b.drops / needs(b));

/** The growing bed that is nearest to its harvest, a giant before others. */
export function thirstiest(g: Garden): number {
  let at = -1;
  let least = Infinity;
  g.beds.forEach((b, i) => {
    if (!b || ripe(b)) return;
    const left = needs(b) - b.drops - (b.giant ? 9 : 0);
    if (left < least) {
      least = left;
      at = i;
    }
  });
  return at;
}

/** The right cloud rains on a bed; bees make honey of it, worth a coin. */
export function water(g: Garden, at: number, known = true): void {
  const bed = g.beds[at];
  if (!bed || ripe(bed)) return;
  bed.drops++;
  if (known && g.helpers.includes('bienen')) g.coins++;
}
/** A right answer counts towards the next giant. */
export function learn(g: Garden): void {
  g.seeds = Math.min(seedsFor(g), g.seeds + 1);
}

/** Right clouds until it rains on everything. */
export const SHOWER = 5;
/**
 * A shower does everything that grows some good, and where the rainbow ends a
 * bed turns golden: the biggest one. Returns the places of the golden beds.
 */
export function rain(g: Garden): number[] {
  for (const bed of g.beds) if (bed && !ripe(bed)) bed.drops++;
  const size = (i: number): number => g.beds[i]!.a * g.beds[i]!.b;
  const golden = [...g.beds.keys()]
    .filter(i => g.beds[i] && !g.beds[i].giant && !g.beds[i].gold)
    .sort((i, j) => size(j) - size(i))
    .slice(0, g.helpers.includes('regentonne') ? 2 : 1);
  for (const i of golden) g.beds[i]!.gold = true;
  return golden;
}

/** Coins on top for a bed that was counted right at once. */
export const bonus = (b: Pick<Bed, 'a' | 'b'>): number =>
  1 + Math.floor((b.a * b.b) / 20);
/** Coins on top for `n` pieces from a golden bed. */
export const goldFor = (n: number): number => Math.ceil(n / 4);

export interface Harvest {
  n: number;
  coins: number;
  /** Who helped and brought the coins on top twice. */
  friend?: Animal;
}
/** Takes everything in, or half after a mistake. */
export function harvest(g: Garden, at: number, all: boolean): Harvest | null {
  const bed = g.beds[at];
  if (!bed || bed.giant || !ripe(bed)) return null;
  const n = all ? bed.a * bed.b : Math.ceil((bed.a * bed.b) / 2);
  const friend = all ? helperOf(g, bed.crop) : undefined;
  const coins =
    (all ? bonus(bed) * (friend ? 2 : 1) : 0) + (bed.gold ? goldFor(n) : 0);
  g.stock[bed.crop] = (g.stock[bed.crop] ?? 0) + n;
  g.coins += coins;
  g.beds[at] = null;
  g.harvests++;
  return { n, coins, ...(friend && { friend }) };
}

/** Kilos a giant has come to so far. */
export const kilosOf = (b: Pick<Bed, 'pulls'>): number =>
  (b.pulls ?? []).reduce((x, y) => x + y, 0);

export interface Haul {
  kilos: number;
  pay: number;
  /** Who moves in, if it was the first giant of this crop. */
  friend?: Animal;
  record: boolean;
}
/**
 * One more pull at a giant. It is kept with the bed, so that a child may leave
 * and go on later. The last pull brings it out: as many kilos as the pulls
 * came to together.
 */
export function pull(g: Garden, at: number, result: number): Haul | null {
  const bed = g.beds[at];
  if (!bed?.giant || !ripe(bed)) return null;
  bed.pulls = [...(bed.pulls ?? []), result];
  if (bed.pulls.length < PULLS) return null;
  const kilos = kilosOf(bed);
  const before = g.giants[bed.crop] ?? 0;
  const friend = before ? undefined : ANIMALS.find(a => a.crop === bed.crop);
  const pay = 10 + Math.round((kilos * cropOf(bed.crop).worth) / 2);
  g.giants[bed.crop] = Math.max(before, kilos);
  g.coins += pay;
  g.beds[at] = null;
  g.harvests++;
  return {
    kilos,
    pay,
    ...(friend && { friend }),
    record: before > 0 && kilos > before
  };
}

export function deliver(g: Garden, at: number, rnd: Rnd): number {
  const o = g.orders[at];
  if (!o || (g.stock[o.crop] ?? 0) < o.n) return 0;
  g.stock[o.crop]! -= o.n;
  g.coins += o.pay;
  g.delivered++;
  g.orders[at] = newOrder({ ...g, orders: g.orders.filter(x => x !== o) }, rnd);
  return o.pay;
}

export function decline(g: Garden, at: number, rnd: Rnd): void {
  const o = g.orders[at];
  if (!o) return;
  g.orders[at] = newOrder(g, rnd);
}

function pay(g: Garden, price: number): boolean {
  if (g.coins < price) return false;
  g.coins -= price;
  return true;
}
export const bedPrice = (g: Garden): number | undefined =>
  BED_PRICES[g.beds.length - 2];

export function buyBed(g: Garden): boolean {
  const price = bedPrice(g);
  if (price === undefined || !pay(g, price)) return false;
  g.beds.push(null);
  return true;
}
export function buyCrop(g: Garden, id: string): boolean {
  const c = CROPS.find(x => x.id === id);
  if (!c || g.crops.includes(id) || !pay(g, c.price)) return false;
  g.crops.push(id);
  return true;
}
export function buyHelper(g: Garden, id: string, rnd: Rnd): boolean {
  const h = HELPERS.find(x => x.id === id);
  if (!h || g.helpers.includes(id) || !pay(g, h.price)) return false;
  g.helpers.push(id);
  fillOrders(g, rnd);
  return true;
}

/** Makes the wish of an animal that lives here come true. */
export function grant(g: Garden, id: string): boolean {
  const a = residents(g).find(x => x.id === id);
  if (!a || g.wishes.includes(id) || !pay(g, a.price)) return false;
  g.wishes.push(id);
  return true;
}
/** Everybody lives here and has what they wished for. */
export const feast = (g: Garden): boolean => g.wishes.length === ANIMALS.length;

// --- Reading a save ---------------------------------------------------------------

const count = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
const known = (v: unknown): v is string => CROPS.some(c => c.id === v);

export function readGarden(d: Record<string, unknown>): Garden {
  const crops = Array.isArray(d.crops) ? d.crops : [];
  const list = Array.isArray(d.beds) ? d.beds.slice(0, MAX_BEDS) : [];
  const stock = (d.stock ?? {}) as Record<string, unknown>;
  const beds = list.map((b: Partial<Bed> | null): Bed | null => {
    if (!b || !known(b.crop)) return null;
    const a = count(b.a);
    const n = count(b.b);
    if (a < 1 || a > 12 || n < 1 || n > 12) return null;
    const kind = {
      crop: b.crop,
      ...(b.giant === true && { giant: true as const })
    };
    const pulls = (Array.isArray(b.pulls) ? b.pulls : [])
      .map(count)
      .filter(x => x > 0 && x <= 144)
      .slice(0, PULLS - 1);
    return {
      ...kind,
      a,
      b: n,
      // Saves from when beds grew by the clock: those are ripe by now.
      drops: Math.min(
        needs(kind),
        typeof b.drops === 'number' ? count(b.drops) : needs(kind)
      ),
      ...(kind.giant && pulls.length > 0 && { pulls }),
      ...(b.gold === true && !kind.giant && { gold: true as const }),
      ...(b.missed === true && !kind.giant && { missed: true as const })
    };
  });
  while (beds.length < 2) beds.push(null);
  const kilos = (d.giants ?? {}) as Record<string, unknown>;
  const giants = Object.fromEntries(
    CROPS.map(c => [c.id, count(kilos[c.id])] as const).filter(x => x[1])
  );
  return {
    coins: count(d.coins),
    beds,
    crops: CROPS.filter(c => c.price === 0 || crops.includes(c.id)).map(
      c => c.id
    ),
    helpers: HELPERS.filter(
      h => Array.isArray(d.helpers) && d.helpers.includes(h.id)
    ).map(h => h.id),
    stock: Object.fromEntries(CROPS.map(c => [c.id, count(stock[c.id])])),
    orders: (Array.isArray(d.orders) ? d.orders : [])
      .filter(
        (o: Partial<Order> | null) =>
          !!o &&
          known(o.crop) &&
          count(o.n) > 0 &&
          count(o.pay) > 0 &&
          count(o.who) < PEOPLE.length
      )
      .slice(0, 3)
      .map((o: Order) => ({
        who: count(o.who),
        crop: o.crop,
        n: count(o.n),
        pay: count(o.pay)
      })),
    harvests: count(d.harvests),
    delivered: count(d.delivered),
    seeds: Math.min(MOST_SEEDS, count(d.seeds)),
    giants,
    wishes: ANIMALS.filter(
      a => giants[a.crop] && Array.isArray(d.wishes) && d.wishes.includes(a.id)
    ).map(a => a.id)
  };
}
