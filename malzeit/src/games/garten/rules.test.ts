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
    g.plant(x, 1, 'radies', { a: 6, b: 7 }, T);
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
