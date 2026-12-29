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
  /** Seconds until ripe. */
  grow: number;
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
    grow: 15,
    price: 0,
    worth: 0.25
  },
  {
    id: 'moehre',
    name: 'Möhren',
    giant: 'Riesenmöhre',
    grow: 25,
    price: 0,
    worth: 0.35
  },
  {
    id: 'erdbeere',
    name: 'Erdbeeren',
    giant: 'Riesenerdbeere',
    grow: 40,
    price: 40,
    worth: 0.5
  },
  {
    id: 'tomate',
    name: 'Tomaten',
    giant: 'Riesentomate',
    grow: 60,
    price: 90,
    worth: 0.7
  },
  {
    id: 'mais',
    name: 'Maiskolben',
    giant: 'Riesenmais',
    grow: 90,
    price: 180,
    worth: 1
  },
  {
    id: 'kuerbis',
    name: 'Kürbisse',
    giant: 'Riesenkürbis',
    grow: 140,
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
    text: 'Alles wächst schneller.',
    price: 80
  },
  {
    id: 'regentonne',
    name: 'Regentonne',
    text: 'Gießen hilft doppelt so viel.',
    price: 150
  },
  {
    id: 'igel',
    name: 'Igel Ingo',
    text: 'Bringt mehr Kundschaft und mehr Taler.',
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
  /** Milliseconds since 1970. */
  planted: number;
  ripe: number;
  /** One single plant that grows as big as the bed. */
  giant?: true;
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
}

/**
 * The friends who come to help with a giant. The first giant of a crop brings
 * a new one, who stays.
 */
export const ANIMALS = [
  { id: 'maus', name: 'Maus Minna', crop: 'radies' },
  { id: 'frosch', name: 'Frosch Fiete', crop: 'moehre' },
  { id: 'spatz', name: 'Spatz Paule', crop: 'erdbeere' },
  { id: 'ente', name: 'Ente Elli', crop: 'tomate' },
  { id: 'eichhorn', name: 'Eichhorn Emil', crop: 'mais' },
  { id: 'dachs', name: 'Dachs Dörte', crop: 'kuerbis' }
] as const;
export type Animal = (typeof ANIMALS)[number];
export const residents = (g: Garden): Animal[] =>
  ANIMALS.filter(a => g.giants[a.crop]);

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

/** Right answers until the next seed grows into a giant; the first is near. */
export const seedsFor = (g: Garden): number =>
  Object.keys(g.giants).length ? 12 : 6;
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
  // Mostly what one or two beds give.
  const n = 8 + Math.floor(rnd() * 9) * 4 + Math.floor(rnd() * 4);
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

export function plant(
  g: Garden,
  at: number,
  crop: string,
  t: Pick<Task, 'a' | 'b'>,
  now: number
): void {
  if (g.beds[at] !== null || !g.crops.includes(crop)) return;
  const quick = g.helpers.includes('bienen') ? 0.7 : 1;
  const giant = giantReady(g);
  if (giant) g.seeds = 0;
  g.beds[at] = {
    crop,
    a: t.a,
    b: t.b,
    planted: now,
    ripe: now + cropOf(crop).grow * 1000 * quick,
    ...(giant && { giant })
  };
}

/** The very first bed is under way already, so that there is a task at once. */
export function welcome(
  g: Garden,
  t: Pick<Task, 'a' | 'b'>,
  now: number
): void {
  if (g.harvests || g.beds.some(b => b)) return;
  plant(g, 0, 'radies', t, now - 8000);
}

/** The growing bed that has longest to go, unless all are nearly ripe. */
export function thirstiest(g: Garden, now: number, least = 1500): number {
  let at = -1;
  let most = least;
  g.beds.forEach((b, i) => {
    if (b && b.ripe - now > most) {
      most = b.ripe - now;
      at = i;
    }
  });
  return at;
}

/** 0 just planted to 1 ripe. */
export const growth = (b: Bed, now: number): number =>
  b.ripe <= b.planted
    ? 1
    : Math.min(1, Math.max(0, (now - b.planted) / (b.ripe - b.planted)));

/** A right answer while watering takes a part of the waiting time away. */
export function water(g: Garden, at: number, now: number): void {
  const bed = g.beds[at];
  if (!bed || bed.ripe <= now) return;
  const part = g.helpers.includes('regentonne') ? 0.9 : 0.45;
  const cut = Math.round((bed.ripe - now) * part);
  bed.ripe -= cut;
  bed.planted -= cut;
}
/** A right answer counts towards the next giant. */
export function learn(g: Garden): void {
  g.seeds = Math.min(seedsFor(g), g.seeds + 1);
}

/** A shower does everything that grows some good; says whether there was any. */
export function rain(g: Garden, now: number): boolean {
  let any = false;
  for (const bed of g.beds) {
    if (!bed || bed.ripe <= now) continue;
    const cut = Math.round((bed.ripe - now) * 0.35);
    bed.ripe -= cut;
    bed.planted -= cut;
    any = true;
  }
  return any;
}

/** Coins on top for a bed that was counted right at once. */
export const bonus = (b: Pick<Bed, 'a' | 'b'>): number =>
  1 + Math.floor((b.a * b.b) / 20);

/** Takes everything in, or half after a mistake. Returns how many. */
export function harvest(
  g: Garden,
  at: number,
  now: number,
  all: boolean
): number {
  const bed = g.beds[at];
  if (!bed || bed.giant || bed.ripe > now) return 0;
  const n = all ? bed.a * bed.b : Math.ceil((bed.a * bed.b) / 2);
  g.stock[bed.crop] = (g.stock[bed.crop] ?? 0) + n;
  if (all) g.coins += bonus(bed);
  g.beds[at] = null;
  g.harvests++;
  return n;
}

export interface Haul {
  kilos: number;
  pay: number;
  /** Who moves in, if it was the first giant of this crop. */
  friend?: Animal;
  record: boolean;
}
/** The giant is out: as many kilos as the pulls came to together. */
export function haul(
  g: Garden,
  at: number,
  now: number,
  kilos: number
): Haul | null {
  const bed = g.beds[at];
  if (!bed?.giant || bed.ripe > now) return null;
  const before = g.giants[bed.crop] ?? 0;
  const friend = before ? undefined : ANIMALS.find(a => a.crop === bed.crop);
  const pay = 10 + Math.round((kilos * cropOf(bed.crop).worth) / 2);
  g.giants[bed.crop] = Math.max(before, kilos);
  g.coins += pay;
  g.beds[at] = null;
  g.harvests++;
  return { kilos, pay, friend, record: before > 0 && kilos > before };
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
    const planted = count(b.planted);
    // Never longer than the plant needs, whatever the clock says.
    const ripe = Math.min(count(b.ripe), planted + cropOf(b.crop).grow * 1000);
    return {
      crop: b.crop,
      a,
      b: n,
      planted,
      ripe,
      ...(b.giant === true && { giant: true as const })
    };
  });
  while (beds.length < 2) beds.push(null);
  const giants = (d.giants ?? {}) as Record<string, unknown>;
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
    seeds: Math.min(12, count(d.seeds)),
    giants: Object.fromEntries(
      CROPS.map(c => [c.id, count(giants[c.id])] as const).filter(x => x[1])
    )
  };
}
