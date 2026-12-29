import { describe, expect, it } from 'vitest';
import * as g from './garden.ts';
import { seeded } from '../../../tests/seeded.ts';

const T = 1_800_000_000_000;
const empty = (): g.Garden => g.readGarden({});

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
    g.plant(x, 0, 'radies', { a: 6, b: 7 }, T);
    expect(g.harvest(x, 0, T + 1000, true)).toBe(0);
    expect(g.harvest(x, 0, T + 15_000, true)).toBe(42);
    expect(x.stock.radies).toBe(42);
    expect(x.coins).toBe(3);
    expect(x.beds[0]).toBeNull();
    g.plant(x, 1, 'radies', { a: 3, b: 3 }, T);
    expect(g.harvest(x, 1, T + 15_000, false)).toBe(5);
    expect(x.coins).toBe(3);
  });

  it('reads a watered bed back exactly as it was stored', () => {
    const x = empty();
    g.plant(x, 0, 'radies', { a: 6, b: 7 }, T);
    g.water(x, 0, T + 1234);
    expect(g.readGarden(JSON.parse(JSON.stringify(x))).beds).toEqual(x.beds);
  });

  it('grows faster with water, and keeps what has grown', () => {
    const x = empty();
    g.plant(x, 0, 'moehre', { a: 2, b: 2 }, T);
    const now = T + 5000;
    const before = g.growth(x.beds[0]!, now);
    const rest = x.beds[0]!.ripe - now;
    g.water(x, 0, now);
    expect(x.beds[0]!.ripe - now).toBeCloseTo(rest * 0.55);
    expect(g.growth(x.beds[0]!, now)).toBeGreaterThan(before);
  });

  it('lets rain help what grows, and only that', () => {
    const x = empty();
    expect(g.rain(x, T)).toBe(false);
    g.plant(x, 0, 'radies', { a: 2, b: 2 }, T);
    g.plant(x, 1, 'moehre', { a: 2, b: 2 }, T);
    const now = T + 16_000;
    expect(g.rain(x, now)).toBe(true);
    expect(x.beds[0]!.ripe).toBe(T + 15_000);
    expect(x.beds[1]!.ripe - now).toBe(5850);
  });

  it('has a task from the first moment, but only in a new garden', () => {
    const x = empty();
    g.welcome(x, { a: 3, b: 4 }, T);
    expect(g.growth(x.beds[0]!, T)).toBeCloseTo(8 / 15);
    expect(g.thirstiest(x, T)).toBe(0);
    const y = empty();
    y.harvests = 1;
    g.welcome(y, { a: 3, b: 4 }, T);
    expect(y.beds).toEqual([null, null]);
  });

  it('sends the clouds to the bed that needs them most', () => {
    const x = empty();
    expect(g.thirstiest(x, T)).toBe(-1);
    g.plant(x, 0, 'radies', { a: 2, b: 2 }, T);
    g.plant(x, 1, 'moehre', { a: 2, b: 2 }, T);
    expect(g.thirstiest(x, T)).toBe(1);
    expect(g.thirstiest(x, T + 24_000)).toBe(-1);
  });

  it('grows a giant after six right answers, later after twelve', () => {
    const x = empty();
    for (let i = 0; i < 5; i++) g.learn(x);
    expect(g.giantReady(x)).toBe(false);
    g.learn(x);
    expect(g.giantReady(x)).toBe(true);
    g.plant(x, 0, 'radies', { a: 2, b: 2 }, T);
    expect(x.beds[0]!.giant).toBe(true);
    expect(x.seeds).toBe(0);
    g.plant(x, 1, 'radies', { a: 2, b: 2 }, T);
    expect(x.beds[1]!.giant).toBeUndefined();
    // A giant is pulled out, not counted like the others.
    const later = T + 15_000;
    expect(g.harvest(x, 0, later, true)).toBe(0);
    expect(g.haul(x, 0, T, 90)).toBeNull();
    expect(g.haul(x, 1, later, 90)).toBeNull();
    const first = g.haul(x, 0, later, 90)!;
    expect(first.friend?.id).toBe('maus');
    expect(first.record).toBe(false);
    expect(x.coins).toBe(first.pay);
    expect(x.beds[0]).toBeNull();
    expect(g.residents(x).map(a => a.id)).toEqual(['maus']);
    expect(g.seedsFor(x)).toBe(12);
  });

  it('keeps the heaviest giant and welcomes each friend once', () => {
    const x = empty();
    const grow = (kilos: number): g.Haul => {
      x.seeds = 12;
      g.plant(x, 0, 'moehre', { a: 2, b: 2 }, T);
      return g.haul(x, 0, T + 25_000, kilos)!;
    };
    expect(grow(100).friend?.id).toBe('frosch');
    expect(grow(80)).toMatchObject({ friend: undefined, record: false });
    expect(x.giants.moehre).toBe(100);
    expect(grow(120).record).toBe(true);
    expect(x.giants.moehre).toBe(120);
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

  it('reads a save from before there were giants', () => {
    const { seeds, giants, ...old } = empty();
    expect([seeds, giants]).toEqual([0, {}]);
    expect(g.readGarden({ ...old, harvests: 9 })).toMatchObject({
      harvests: 9,
      seeds: 0,
      giants: {}
    });
    const y = g.readGarden({
      seeds: 99,
      giants: { radies: 70, gold: 1, mais: -2 }
    });
    expect(y.seeds).toBe(12);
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
    x.seeds = 6;
    g.plant(x, 1, 'radies', { a: 6, b: 7 }, T);
    expect(x.beds[1]!.giant).toBe(true);
    x.giants = { mais: 64 };
    expect(g.readGarden(JSON.parse(JSON.stringify(x)))).toEqual(x);
    const y = g.readGarden({
      coins: -4,
      beds: [{ crop: 'gold', a: 1, b: 1 }, { crop: 'radies', a: 99, b: 1 }, 7],
      crops: 'all',
      stock: null,
      orders: [null, { who: 99, crop: 'radies', n: 1, pay: 1 }]
    });
    expect(y.beds).toEqual([null, null, null]);
    expect(y.coins).toBe(0);
    expect(y.orders).toEqual([]);
  });

  it('lets a bed ripen even if the clock was once wrong', () => {
    const y = g.readGarden({
      beds: [{ crop: 'radies', a: 2, b: 2, planted: T, ripe: T * 5 }]
    });
    expect(y.beds[0]!.ripe).toBe(T + 15_000);
  });
});
