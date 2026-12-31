import { describe, expect, it } from 'vitest';
import { seeded } from '../../../tests/seeded.ts';
import { type Facts, grade, Trainer } from '../../core/tasks.ts';
import {
  buy,
  buyLevel,
  buyShip,
  coinsOf,
  type Event,
  EXTRAS,
  Fleet,
  fleetOf,
  levelPrice,
  LEVELS,
  MAX_STAGE,
  MOBY_COINS,
  MOBY_EVERY,
  MOBY_ROUNDS,
  NEEDED,
  payOf,
  perMinute,
  type Progress,
  readProgress,
  ready,
  roomOf,
  ROUNDS,
  sell,
  SHIP_PRICE,
  SHIPS,
  START_COINS,
  stow,
  travel,
  TRIP,
  upgrade,
  Voyage
} from './sim.ts';

function start(seed = 1, d: Record<string, unknown> = {}) {
  const facts: Facts = {};
  const rnd = seeded(seed);
  const p = readProgress(d);
  if (!d.own) for (const w of NEEDED) buy(p, w.id);
  const trainer = new Trainer(
    () => ({ rows: [4, 7, 8], upTo: 10 }),
    () => facts,
    (k, r) => void grade(facts, k, r),
    rnd
  );
  return { v: new Voyage(trainer, () => p, rnd), p, trainer };
}
/** Books what happens as the game does, and plays by itself. */
function run(
  v: Voyage,
  p: Progress,
  until: () => boolean,
  { wrongFirst = false, idle = false } = {}
): Event[] {
  const seen: Event[] = [];
  for (let n = 0; n < 60 * 60 * 20; n++) {
    if (until()) return seen;
    v.steer = 1;
    if (!idle) {
      v.lower();
      v.jump();
      v.load();
      if (v.harpoon === 'loaded')
        v.fire(
          v.whales.findIndex(
            w =>
              !w.gone &&
              (w.value === v.task!.result) === (!wrongFirst || v.missed)
          )
        );
    }
    v.step();
    for (const e of v.events.splice(0)) {
      seen.push(e);
      if (e.is === 'right' && !v.moby) stow(p, e.barrels);
      if (e.is === 'moby') {
        p.since = 0;
        p.moby++;
        p.coins += MOBY_COINS;
      }
      if (e.is === 'docked') sell(p);
    }
  }
  throw new Error('it never came to an end');
}

describe('the pier', () => {
  it('sells ship, harpooner and boat for exactly the first coins', () => {
    const p = readProgress({});
    expect(p.coins).toBe(START_COINS);
    expect(buy(p, 'sails')).toBe(false);
    for (const w of NEEDED) expect(buy(p, w.id)).toBe(true);
    expect(p.coins).toBe(0);
    expect(ready(p)).toBe(true);
    expect(buy(p, 'ship')).toBe(false);
    expect(buy(p, 'scope')).toBe(false);
  });
  it('lets nobody go without all three', () => {
    const { v, p } = start(1, { own: ['ship', 'boat'] });
    expect(v.setSail()).toBe(false);
    expect(buy(p, 'harpooner')).toBe(true);
    expect(v.setSail()).toBe(true);
  });
  it('repairs a damaged save', () => {
    const p = readProgress({ coins: -3, own: ['ship', 7, 'x'], barrels: 'a' });
    expect(p).toMatchObject({ coins: 200, own: ['ship'], barrels: 0 });
    expect(readProgress({ coins: 0, own: NEEDED.map(w => w.id) }).coins).toBe(
      0
    );
  });
});

describe('the fleet', () => {
  it('sells ships until the harbour is full', () => {
    const { p } = start();
    p.coins = SHIP_PRICE - 1;
    expect(buyShip(p)).toBe(false);
    p.coins = 1e6;
    for (const _ of SHIPS) expect(buyShip(p)).toBe(true);
    expect(buyShip(p)).toBe(false);
    expect(p.coins).toBe(1e6 - SHIPS.length * SHIP_PRICE);
    expect(perMinute(p)).toBe(SHIPS.length * 200);
  });
  it('upgrades each ship for itself, and every stage earns more', () => {
    const { p } = start();
    p.coins = 1e6;
    buyShip(p);
    buyShip(p);
    expect(upgrade(p, 2)).toBe(false);
    for (let s = 1; s < MAX_STAGE; s++) {
      expect(upgrade(p, 1)).toBe(true);
      expect(payOf(s + 1) - payOf(s)).toBeGreaterThan(payOf(s) - payOf(s - 1));
    }
    expect(upgrade(p, 1)).toBe(false);
    expect(fleetOf(p)).toEqual([1, MAX_STAGE]);
    p.coins = 999;
    expect(upgrade(p, 0)).toBe(false);
  });
  it('comes back again and again', () => {
    const fleet = new Fleet();
    let trips = 0;
    for (let i = 0; i < 60 * (TRIP * 3 + 1); i++)
      trips += fleet.pass(2, 1 / 60).length;
    expect(trips).toBe(6);
  });
  it('survives a damaged save and keeps ships of the first version', () => {
    const read = (fleet: unknown): number[] => fleetOf(readProgress({ fleet }));
    expect(read([2, 'x', 0, 99])).toEqual([2, MAX_STAGE]);
    expect(read({ moewe: 0, seehund: 2 })).toEqual([1, 3]);
    expect(read(null)).toEqual([]);
    expect(read('ab')).toEqual([]);
  });
});

describe('the levels', () => {
  it('cost a million, then a thousand times as much each', () => {
    const { p } = start();
    expect(levelPrice(1)).toBe(1e6);
    expect(levelPrice(2)).toBe(1e9);
    p.coins = 1e6 - 1;
    expect(buyLevel(p)).toBe(false);
    p.coins = 1e6 + 1000;
    buyShip(p);
    expect(buyLevel(p)).toBe(true);
    expect(p).toMatchObject({ coins: 0, at: 1, fleets: [[1], []] });
    // The first ship goes on earning, a new one costs and brings much more.
    expect(perMinute(p)).toBe(200);
    p.coins = 1e6;
    expect(buyShip(p)).toBe(true);
    expect(perMinute(p)).toBe(200_200);
    expect(travel(p, 2)).toBe(false);
    expect(travel(p, 0)).toBe(true);
    expect(fleetOf(p)).toEqual([1]);
  });
  it('come to an end, and the save holds the largest numbers', () => {
    const { p } = start();
    for (let i = 1; i < LEVELS; i++) {
      p.coins = levelPrice(i);
      expect(buyLevel(p)).toBe(true);
      expect(p.coins).toBe(0);
      p.coins = 1000 ** i * 1000;
      expect(buyShip(p)).toBe(true);
    }
    p.coins = 1e50;
    expect(buyLevel(p)).toBe(false);
    expect(readProgress(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });
  it('have more whales', () => {
    const { v, p } = start(4);
    p.fleets.push([]);
    p.at = 1;
    v.setSail();
    run(v, p, () => p.whales > 0 && v.phase === 'sail');
    expect(p.whales).toBe(ROUNDS + 1);
    expect(sell(p)).toBe(2 * (ROUNDS + 1) * 50_000);
  });
  it('write coins so that they can be read', () => {
    expect(
      [0, 999, 23400, 999_999, 1e6, 1_259_999, 2.5e9, 1e12].map(coinsOf)
    ).toEqual([
      '0',
      '999',
      '23.400',
      '999.999',
      '1 Mio.',
      '1,25 Mio.',
      '2,5 Mrd.',
      '1 Bio.'
    ]);
    for (let i = 1; i < LEVELS; i++)
      expect(coinsOf(levelPrice(i))).toMatch(/^1 [A-Z][a-z]+\.$/);
  });
});

describe('the voyage', () => {
  it.each([1, 2, 3, 4, 5])('catches whales and sells the oil, seed %i', s => {
    const { v, p, trainer } = start(s);
    v.setSail();
    const seen = run(v, p, () => v.full && v.phase === 'sail');
    expect(p.barrels).toBe(roomOf(p));
    expect(p.whales).toBe(2 * ROUNDS);
    expect(trainer.wrong).toBe(0);
    expect(seen.filter(e => e.is === 'back')).toHaveLength(2);
    // With a full hold no whale shows up any more.
    for (let i = 0; i < 60 * 30; i++) v.step();
    expect(v.phase).toBe('sail');
    v.goHome();
    run(v, p, () => v.phase === 'pier');
    expect(p.barrels).toBe(0);
    expect(p.coins).toBe(600);
  });
  it('asks only after loading and waits as long as it takes', () => {
    const { v, p } = start();
    v.setSail();
    v.steer = 1;
    run(v, p, () => v.phase === 'sight', { idle: true });
    v.lower();
    run(v, p, () => v.phase === 'ready', { idle: true });
    v.jump();
    run(v, p, () => v.phase === 'hunt', { idle: true });
    v.fire(0);
    for (let i = 0; i < 6000; i++) v.step();
    expect(v.task).toBeNull();
    v.load();
    const { task } = v;
    expect(new Set(v.whales.map(w => w.value)).size).toBe(3);
    for (let i = 0; i < 6000; i++) v.step();
    expect(v.task).toBe(task);
    expect(v.harpoon).toBe('loaded');
  });
  it('lets a whale dive that waits too long, and sends another', () => {
    const { v, p } = start();
    v.setSail();
    v.steer = 1;
    let dives = 0;
    for (let i = 0; i < 60 * 90; i++) {
      v.step();
      dives += v.events.splice(0).filter(e => e.is === 'dived').length;
    }
    expect(dives).toBeGreaterThan(1);
    expect(p.whales).toBe(0);
  });
  it('counts a task once as wrong and still gives a barrel', () => {
    const { v, p, trainer } = start(3);
    v.setSail();
    const seen = run(v, p, () => p.whales === ROUNDS && v.phase === 'sail', {
      wrongFirst: true
    });
    expect(seen.filter(e => e.is === 'wrong')).toHaveLength(ROUNDS);
    expect(trainer.wrong).toBe(ROUNDS);
    expect(trainer.right).toBe(0);
    expect(p.barrels).toBe(ROUNDS);
  });
  it('meets Moby Dick, who gets away and leaves a treasure', () => {
    const { v, p } = start(2, {
      own: [...NEEDED, ...EXTRAS].map(w => w.id),
      coins: 0,
      since: MOBY_EVERY
    });
    v.setSail();
    const seen = run(v, p, () => p.moby === 1 && v.phase === 'sail');
    expect(seen.filter(e => e.is === 'right')).toHaveLength(MOBY_ROUNDS);
    expect(p).toMatchObject({ coins: MOBY_COINS, whales: 0, since: 0 });
  });
});
