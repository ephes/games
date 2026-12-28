import { describe, expect, it } from 'vitest';
import { type Facts, grade, Trainer } from '../../core/tasks.ts';
import {
  type Event,
  FLOOD,
  H,
  LEVELS,
  NEST,
  PICK,
  RADIUS,
  Raid,
  type Spot,
  W
} from './sim.ts';
import { seeded } from '../../../tests/seeded.ts';

function start(level: number, seed: number): { raid: Raid; facts: Facts } {
  const facts: Facts = {};
  const rnd = seeded(seed);
  const trainer = new Trainer(
    () => ({ rows: [6, 9], upTo: 10 }),
    () => facts,
    (k, r, o) => void grade(facts, k, r, o),
    rnd
  );
  return { raid: new Raid(level, trainer, rnd), facts };
}
const gap = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Next place on the shortest way that touches nothing else, on a grid. */
function way(r: Raid, target: Spot): Spot {
  const S = 0.5;
  const nx = W / S;
  const blocked = (x: number, y: number): boolean => {
    const p = { x: x * S, y: y * S };
    if (p.x < 0.6 || p.y < 0.6 || p.x > W - 0.6 || p.y > H - 0.6) return true;
    if (gap(p, target) < 0.6 || gap(p, r) < 0.6) return false;
    return (
      r.things.some(t => gap(p, t) < t.r + RADIUS) ||
      (!r.carrying &&
        r.biscuits.some(
          b => !b.gone && !b.stale && b !== target && gap(p, b) < PICK
        ))
    );
  };
  // From the target outwards, until the ant is reached.
  const tx = Math.round(target.x / S);
  const ty = Math.round(target.y / S);
  const next = new Map<number, number>([[ty * nx + tx, -1]]);
  const queue = [ty * nx + tx];
  for (const at of queue) {
    const x = at % nx;
    const y = Math.floor(at / nx);
    if (gap({ x: x * S, y: y * S }, r) < 0.5) {
      let to = at;
      for (let i = 0; i < 2 && next.get(to)! >= 0; i++) to = next.get(to)!;
      if (next.get(to) === -1) return target;
      return { x: (to % nx) * S, y: Math.floor(to / nx) * S };
    }
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1]
    ] as const) {
      const k = (y + dy) * nx + x + dx;
      if (next.has(k) || blocked(x + dx, y + dy)) continue;
      next.set(k, at);
      queue.push(k);
    }
  }
  const at = (p: Spot): string => `${p.x.toFixed(1)}/${p.y.toFixed(1)}`;
  throw new Error(
    `no way from ${at(r)} to ${at(target)}; things ${r.things.map(t => `${at(t)} r ${t.r.toFixed(1)}`).join(', ')}; biscuits ${r.biscuits.map(at).join(', ')}`
  );
}

/** Fetches the right biscuit and hides in time. */
function play(r: Raid, minutes: number): Event[] {
  const seen: Event[] = [];
  for (let n = 0; n < 3600 * minutes && !r.done; n++) {
    if (n % 6 === 0) {
      const dry = [NEST, ...r.cups].sort((a, b) => gap(a, r) - gap(b, r))[0]!;
      const target =
        r.flood < gap(dry, r) / 4 + 1
          ? dry
          : r.carrying
            ? NEST
            : r.biscuits.find(b => b.value === r.task.result)!;
      r.aim = gap(target, r) < 0.4 ? { ...target } : way(r, target);
    }
    r.step();
    seen.push(...r.events.splice(0));
  }
  return seen;
}

describe('Krümelklau', () => {
  it('can be finished on every blanket', () => {
    LEVELS.forEach((l, i) => {
      for (let seed = 1; seed <= 5; seed++) {
        const { raid } = start(i, seed);
        play(raid, 8);
        expect(raid.done, `${l.name} ${seed}`).toBe(true);
        expect(raid.brought).toBe(l.goal);
        expect(raid.washed, `${l.name} ${seed}`).toBe(0);
        // Straight home is always faster than the cat.
        expect(raid.caught, `${l.name} ${seed}`).toBe(0);
      }
    });
  });

  it('keeps the nest and the cups dry, and nothing else', () => {
    const { raid } = start(0, 3);
    raid.aim = { ...raid.cups[0]! };
    raid.biscuits = [];
    for (let n = 0; n < 60 * 60; n++) raid.step();
    expect(raid.dry).toBe(true);
    expect(raid.washed).toBe(0);
    const c = raid.cups[0]!;
    raid.aim = { x: 10, y: c.y > 5 ? 1 : 12 };
    for (let n = 0; n < 60 * (raid.level.calm + FLOOD + 1); n++) raid.step();
    expect(raid.washed).toBe(1);
  });

  it('lets the cat catch whoever dawdles, but not in the nest or a cup', () => {
    const steal = (): Raid => {
      const { raid } = start(1, 6);
      const b = raid.biscuits.find(x => x.value === raid.task.result)!;
      raid.x = b.x;
      raid.y = b.y;
      raid.step();
      expect(raid.cat.mood).toBe('wakes');
      return raid;
    };
    const slow = steal();
    for (let n = 0; n < 60 * 10; n++) slow.step();
    expect(slow.caught).toBe(1);
    expect(slow.carrying).toBeNull();
    expect(
      slow.biscuits.some(b => !b.gone && b.value === slow.task.result)
    ).toBe(true);
    expect(slow.cat.mood).toMatch(/returns|sleeps/);
    const hidden = steal();
    Object.assign(hidden, hidden.cups[0]!);
    for (let n = 0; n < 60 * 10; n++) hidden.step();
    expect(hidden.caught).toBe(0);
    expect(hidden.carrying).not.toBeNull();
    expect(hidden.cat.mood).toBe('sleeps');
  });

  it('counts a mistake once and lets the right biscuit follow', () => {
    const { raid, facts } = start(1, 4);
    const go = (right: boolean): void => {
      const b = raid.biscuits.find(
        x => !x.gone && (x.value === raid.task.result) === right
      )!;
      raid.x = b.x;
      raid.y = b.y;
      raid.step();
    };
    const key = raid.task.key;
    go(false);
    go(false);
    expect(raid.carrying).toBeNull();
    expect(facts[key]).toMatchObject({ right: 0, wrong: 1 });
    go(true);
    expect(raid.carrying).not.toBeNull();
    raid.x = NEST.x;
    raid.y = NEST.y;
    raid.step();
    expect(raid.brought).toBe(1);
    expect(raid.ants).toBe(3);
    expect(facts[key]).toMatchObject({ right: 0, wrong: 1 });
  });
});
