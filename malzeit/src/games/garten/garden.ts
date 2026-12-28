import type { Rnd, Task } from '../../core/tasks.ts';

/**
 * The rules of "Naschgarten". A bed is a multiplication: so many rows with so
 * many plants each. Whoever knows the product may harvest all of them.
 */

export interface Crop {
  id: string;
  /** Plural, as in "je 7 Erdbeeren". */
  name: string;
  /** Seconds until ripe. */
  grow: number;
  /** Coins to unlock it. */
  price: number;
  /** Coins for a single piece. */
  worth: number;
}
export const CROPS: Crop[] = [
  { id: 'radies', name: 'Radieschen', grow: 15, price: 0, worth: 0.25 },
  { id: 'moehre', name: 'Möhren', grow: 25, price: 0, worth: 0.35 },
  { id: 'erdbeere', name: 'Erdbeeren', grow: 40, price: 40, worth: 0.5 },
  { id: 'tomate', name: 'Tomaten', grow: 60, price: 90, worth: 0.7 },
  { id: 'mais', name: 'Maiskolben', grow: 90, price: 180, worth: 1 },
  { id: 'kuerbis', name: 'Kürbisse', grow: 140, price: 320, worth: 1.5 }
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
}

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
  g.beds[at] = {
    crop,
    a: t.a,
    b: t.b,
    planted: now,
    ripe: now + cropOf(crop).grow * 1000 * quick
  };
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
  if (!bed || bed.ripe > now) return 0;
  const n = all ? bed.a * bed.b : Math.ceil((bed.a * bed.b) / 2);
  g.stock[bed.crop] = (g.stock[bed.crop] ?? 0) + n;
  if (all) g.coins += bonus(bed);
  g.beds[at] = null;
  g.harvests++;
  return n;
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
    return { crop: b.crop, a, b: n, planted, ripe };
  });
  while (beds.length < 2) beds.push(null);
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
    delivered: count(d.delivered)
  };
}
