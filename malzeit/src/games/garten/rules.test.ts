import { describe, expect, it } from 'vitest';
import * as g from './garden.ts';
import type { Task } from '../../core/tasks.ts';
import { seeded } from '../../../tests/seeded.ts';

const empty = (): g.Garden => g.readGarden({});
const soak = (x: g.Garden, at: number): void => {
  while (!g.ripe(x.beds[at]!)) g.water(x, at);
};
const task = (a: number, b: number): Task => ({
  a,
  b,
  result: a * b,
  key: `${Math.min(a, b)}x${Math.max(a, b)}`
});

describe('Naschgarten', () => {
  it('starts with two beds, two crops, and something to do', () => {
    const x = empty();
    g.fillOrders(x, seeded(1));
    expect(x.beds).toEqual([null, null]);
    expect(x.crops).toEqual(['radies', 'moehre']);
    expect(x.orders).toHaveLength(2);
    expect(x.orders.every(o => x.crops.includes(o.crop))).toBe(true);
  });

  it('gives as many as the product says, or half after a mistake', () => {
    const x = empty();
    g.plant(x, 0, 'radies', { a: 6, b: 7 });
    expect(g.harvest(x, 0, true)).toBeNull();
    soak(x, 0);
    expect(g.harvest(x, 0, true)).toEqual({ n: 42, coins: 3 });
    expect(x.stock.radies).toBe(42);
    expect(x.coins).toBe(3);
    expect(x.beds[0]).toBeNull();
    g.plant(x, 1, 'radies', { a: 3, b: 3 });
    soak(x, 1);
    expect(g.harvest(x, 1, false)).toEqual({ n: 5, coins: 0 });
    expect(x.coins).toBe(3);
  });

  it('grows with every right cloud, and only then', () => {
    const x = empty();
    g.plant(x, 0, 'moehre', { a: 2, b: 2 });
    const seen = [g.growth(x.beds[0]!)];
    while (!g.ripe(x.beds[0]!)) {
      g.water(x, 0);
      seen.push(g.growth(x.beds[0]!));
    }
    expect(seen).toEqual([...seen].sort());
    expect(seen).toHaveLength(3);
    expect(seen.at(-1)).toBe(1);
    g.water(x, 0);
    expect(x.beds[0]!.drops).toBe(2);
  });

  it('lets precious crops need more rain than plain ones', () => {
    const drops = g.CROPS.map(c => c.drops);
    expect(drops).toEqual([...drops].sort());
    expect(drops[0]).toBe(1);
  });

  it('waters everything in a shower and turns the biggest bed golden', () => {
    const x = empty();
    expect(g.rain(x)).toEqual([]);
    x.beds.push(null);
    g.plant(x, 0, 'radies', { a: 2, b: 2 });
    g.plant(x, 1, 'moehre', { a: 6, b: 6 });
    x.seeds = 6;
    g.plant(x, 2, 'radies', { a: 9, b: 9 });
    expect(g.rain(x)).toEqual([1]);
    expect(x.beds.map(b => b!.drops)).toEqual([1, 1, 1]);
    expect(x.beds[1]!.gold).toBe(true);
    // The next rainbow ends elsewhere, never at a giant.
    expect(g.rain(x)).toEqual([0]);
    expect(x.beds.map(b => b!.drops)).toEqual([1, 2, 2]);
    expect(g.rain(x)).toEqual([]);
    expect(g.harvest(x, 1, true)!.coins).toBe(2 + 9);
    x.helpers = ['regentonne'];
    g.plant(x, 1, 'moehre', { a: 6, b: 6 });
    delete x.beds[0]!.gold;
    expect(g.rain(x)).toEqual([1, 0]);
  });

  it('makes honey of right clouds once there are bees', () => {
    const x = empty();
    g.plant(x, 0, 'moehre', { a: 2, b: 2 });
    x.helpers = ['bienen'];
    g.water(x, 0);
    expect(x.coins).toBe(1);
    g.water(x, 0, false);
    expect(x.coins).toBe(1);
  });

  it('has a task from the first moment, but only in a new garden', () => {
    const x = empty();
    g.welcome(x, { a: 3, b: 4 });
    expect(g.thirstiest(x)).toBe(0);
    const y = empty();
    y.harvests = 1;
    g.welcome(y, { a: 3, b: 4 });
    expect(y.beds).toEqual([null, null]);
  });

  it('sends the clouds to a giant, else to what is nearly ripe', () => {
    const x = empty();
    expect(g.thirstiest(x)).toBe(-1);
    x.beds.push(null);
    g.plant(x, 0, 'moehre', { a: 2, b: 2 });
    g.plant(x, 1, 'radies', { a: 2, b: 2 });
    expect(g.thirstiest(x)).toBe(1);
    x.seeds = 6;
    g.plant(x, 2, 'radies', { a: 1, b: 1 });
    expect(g.thirstiest(x)).toBe(2);
    soak(x, 2);
    soak(x, 1);
    expect(g.thirstiest(x)).toBe(0);
    soak(x, 0);
    expect(g.thirstiest(x)).toBe(-1);
  });

  it('offers a small task and a big one, and loses none', () => {
    const drawn = [task(6, 6), task(5, 7), task(4, 8), task(9, 9), task(2, 2)];
    const list = [...drawn];
    const rest: Task[] = [];
    const pair = g.twoTasks(() => list.shift()!, rest);
    expect(pair.map(t => t.result)).toEqual([36, 81]);
    expect(rest.map(t => t.result)).toEqual([35, 32]);
    // Two tiny ones are no choice.
    const small = [task(1, 2), task(2, 2), task(1, 4), task(4, 6)];
    const big = g.twoTasks(() => small.shift()!, rest);
    expect(big.map(t => t.result)).toEqual([2, 24]);
    // Nothing better to be had: still two different ones.
    const ones = [1, 2, 3, 4, 5, 6, 7].map(i => task(1, i));
    const last = g.twoTasks(() => ones.shift()!, rest);
    expect(last.map(t => t.result)).toEqual([1, 7]);
  });

  it('says how many are still to be grown for the orders', () => {
    const x = empty();
    expect(g.missing(x, 'radies')).toBe(0);
    x.orders = [
      { who: 1, crop: 'radies', n: 40, pay: 6 },
      { who: 2, crop: 'moehre', n: 9, pay: 6 }
    ];
    x.stock.radies = 10;
    g.plant(x, 0, 'radies', { a: 3, b: 4 });
    expect(g.missing(x, 'radies')).toBe(18);
    x.stock.moehre = 20;
    expect(g.missing(x, 'moehre')).toBe(0);
  });

  const giant = (x: g.Garden, crop: string, results: number[]): g.Haul => {
    x.seeds = g.seedsFor(x);
    g.plant(x, 0, crop, { a: 1, b: 1 });
    soak(x, 0);
    return results.map(r => g.pull(x, 0, r)).at(-1)!;
  };

  it('grows a giant after six right answers, later after more', () => {
    const x = empty();
    for (let i = 0; i < 5; i++) g.learn(x);
    expect(g.giantReady(x)).toBe(false);
    g.learn(x);
    expect(g.giantReady(x)).toBe(true);
    g.plant(x, 0, 'radies', { a: 1, b: 1 });
    expect(x.beds[0]!.giant).toBe(true);
    expect(x.seeds).toBe(0);
    g.plant(x, 1, 'radies', { a: 2, b: 2 });
    expect(x.beds[1]!.giant).toBeUndefined();
    // It has to be ripe, and is pulled out, not counted like the others.
    expect(g.pull(x, 0, 20)).toBeNull();
    expect(x.beds[0]!.pulls).toBeUndefined();
    soak(x, 0);
    soak(x, 1);
    expect(g.harvest(x, 0, true)).toBeNull();
    expect(g.pull(x, 1, 20)).toBeNull();
    for (const r of [20, 30, 10]) expect(g.pull(x, 0, r)).toBeNull();
    const first = g.pull(x, 0, 30)!;
    expect(first).toMatchObject({ kilos: 90, record: false });
    expect(first.friend?.id).toBe('maus');
    expect(x.coins).toBe(first.pay);
    expect(x.beds[0]).toBeNull();
    expect(g.residents(x).map(a => a.id)).toEqual(['maus']);
    expect(g.seedsFor(x)).toBe(9);
    x.giants = { radies: 1, moehre: 1, erdbeere: 1, tomate: 1, mais: 1 };
    expect(g.seedsFor(x)).toBe(18);
  });

  it('keeps the pulls at a giant when the child leaves', () => {
    const x = empty();
    x.seeds = 6;
    g.plant(x, 0, 'moehre', { a: 1, b: 1 });
    soak(x, 0);
    for (const r of [56, 8, 20]) g.pull(x, 0, r);
    const y = g.readGarden(JSON.parse(JSON.stringify(x)));
    expect(y.beds[0]!.pulls).toEqual([56, 8, 20]);
    expect(g.kilosOf(y.beds[0]!)).toBe(84);
    expect(g.pull(y, 0, 16)!.kilos).toBe(100);
  });

  it('keeps the heaviest giant and welcomes each friend once', () => {
    const x = empty();
    const grow = (kilos: number): g.Haul =>
      giant(x, 'moehre', [1, 1, 1, kilos]);
    expect(grow(97).friend?.id).toBe('frosch');
    const second = grow(77);
    expect(second.friend).toBeUndefined();
    expect(second.record).toBe(false);
    expect(x.giants.moehre).toBe(100);
    expect(grow(117).record).toBe(true);
    expect(x.giants.moehre).toBe(120);
  });

  it('lets the friend of a crop help with every harvest of it', () => {
    const x = empty();
    giant(x, 'radies', [9, 9, 9, 9]);
    const before = x.coins;
    g.plant(x, 0, 'radies', { a: 6, b: 7 });
    soak(x, 0);
    expect(g.harvest(x, 0, true)).toMatchObject({
      n: 42,
      coins: 6,
      friend: { id: 'maus' }
    });
    expect(x.coins).toBe(before + 6);
    g.plant(x, 0, 'moehre', { a: 6, b: 7 });
    soak(x, 0);
    expect(g.harvest(x, 0, true)).toEqual({ n: 42, coins: 3 });
  });

  it('grants wishes only to those who live here, once, and for coins', () => {
    const x = empty();
    x.coins = 5000;
    expect(g.grant(x, 'maus')).toBe(false);
    x.giants = { radies: 90 };
    x.coins = 79;
    expect(g.grant(x, 'maus')).toBe(false);
    x.coins = 80;
    expect(g.grant(x, 'maus')).toBe(true);
    expect([x.coins, x.wishes]).toEqual([0, ['maus']]);
    x.coins = 5000;
    expect(g.grant(x, 'maus')).toBe(false);
    expect(g.feast(x)).toBe(false);
    for (const a of g.ANIMALS) {
      x.giants[a.crop] = 50;
      g.grant(x, a.id);
    }
    expect(g.feast(x)).toBe(true);
    expect(g.readGarden(JSON.parse(JSON.stringify(x)))).toEqual(x);
    // Nobody plays on a meadow where they do not live.
    expect(g.readGarden({ wishes: ['maus', 'yeti'] }).wishes).toEqual([]);
  });

  it('lets the friend of the crop pull last, after those at home', () => {
    const x = empty();
    x.giants = { kuerbis: 50, mais: 50 };
    for (const c of g.CROPS) {
      const crew = g.team(x, c.id);
      expect(crew).toHaveLength(g.PULLS);
      expect(new Set(crew).size).toBe(g.PULLS);
      expect(crew[g.PULLS - 1]!.crop).toBe(c.id);
    }
    expect(g.team(x, 'radies').slice(0, 2)).toEqual(g.residents(x));
  });

  it('reads saves from before giants, wishes and rain that counts', () => {
    const { seeds, giants, wishes, ...old } = empty();
    expect([seeds, giants, wishes]).toEqual([0, {}, []]);
    const T = 1_800_000_000_000;
    const x = g.readGarden({
      ...old,
      harvests: 9,
      beds: [
        { crop: 'radies', a: 6, b: 7, planted: T, ripe: T + 15_000 },
        { crop: 'mais', a: 2, b: 2, planted: T, ripe: T * 5, giant: true }
      ]
    });
    expect(x).toMatchObject({ harvests: 9, seeds: 0, giants: {}, wishes: [] });
    // What grew by the clock then is ripe now.
    expect(x.beds.every(b => b && g.ripe(b))).toBe(true);
    expect(x.beds[1]!.giant).toBe(true);
    const y = g.readGarden({
      seeds: 99,
      giants: { radies: 70, gold: 1, mais: -2 }
    });
    expect(y.seeds).toBe(18);
    expect(y.giants).toEqual({ radies: 70 });
  });

  it('sells only what is there', () => {
    const x = empty();
    x.orders = [{ who: 1, crop: 'radies', n: 10, pay: 6 }];
    x.stock.radies = 9;
    expect(g.deliver(x, 0, seeded(1))).toBe(0);
    x.stock.radies = 12;
    expect(g.deliver(x, 0, seeded(1))).toBe(6);
    expect(x.coins).toBe(6);
    expect(x.stock.radies).toBe(2);
    expect(x.orders).toHaveLength(1);
  });

  it('never sells for more coins than there are', () => {
    const x = empty();
    expect(g.buyBed(x)).toBe(false);
    x.coins = 25;
    expect(g.buyBed(x)).toBe(true);
    expect([x.coins, x.beds.length]).toEqual([0, 3]);
    x.coins = 9999;
    while (g.buyBed(x));
    expect(x.beds).toHaveLength(g.MAX_BEDS);
    expect(g.buyCrop(x, 'mais')).toBe(true);
    expect(g.buyCrop(x, 'mais')).toBe(false);
    expect(g.buyHelper(x, 'igel', seeded(2))).toBe(true);
    expect(x.orders).toHaveLength(3);
    expect(new Set(x.orders.map(o => o.who)).size).toBe(3);
  });

  it('reads its own save back and repairs a damaged one', () => {
    const x = empty();
    g.fillOrders(x, seeded(3));
    g.plant(x, 0, 'moehre', { a: 6, b: 7 });
    g.rain(x);
    x.seeds = 6;
    g.plant(x, 1, 'radies', { a: 1, b: 1 });
    expect(x.beds[0]!.gold && x.beds[1]!.giant).toBe(true);
    x.giants = { mais: 64 };
    x.wishes = ['eichhorn'];
    expect(g.readGarden(JSON.parse(JSON.stringify(x)))).toEqual(x);
    const y = g.readGarden({
      coins: -4,
      beds: [
        { crop: 'gold', a: 1, b: 1 },
        { crop: 'radies', a: 99, b: 1 },
        7,
        { crop: 'mais', a: 1, b: 1, giant: true, drops: 99, pulls: 'all' },
        { crop: 'mais', a: 1, b: 1, giant: true, drops: 3, pulls: [9, 9, 9, 9] }
      ],
      crops: 'all',
      stock: null,
      orders: [null, { who: 99, crop: 'radies', n: 1, pay: 1 }]
    });
    expect(y.beds.slice(0, 3)).toEqual([null, null, null]);
    expect(y.beds[3]).toMatchObject({ drops: 3 });
    expect(y.beds[3]!.pulls).toBeUndefined();
    // One pull is always left to do.
    expect(y.beds[4]!.pulls).toHaveLength(g.PULLS - 1);
    expect(y.coins).toBe(0);
    expect(y.orders).toEqual([]);
  });
});
