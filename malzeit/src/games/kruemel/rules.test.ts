import { describe, expect, it } from 'vitest';
import { type Facts, grade, Trainer } from '../../core/tasks.ts';
import { readProgress } from './index.ts';
import {
  CUSHION,
  type Event,
  FLOOD,
  H,
  LEVELS,
  NEST,
  PICK,
  RADIUS,
  Raid,
  type Spot,
  TREATS,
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
      (r.phase === 'steal' &&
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

/**
 * Piles up to `high` right biscuits before it goes home, hides from the
 * lemonade in time and stands still while the cat looks.
 */
function play(r: Raid, minutes: number, high: number): Event[] {
  const seen: Event[] = [];
  for (let n = 0; n < 3600 * minutes && !r.done; n++) {
    if (n % 6 === 0 && r.phase !== 'steal') {
      const right = r.biscuits.find(b => b.value === r.task.result);
      r.aim = r.phase === 'big' ? { ...CUSHION } : { ...(right ?? NEST) };
    } else if (n % 6 === 0) {
      const dry = [NEST, ...r.cups].sort((a, b) => gap(a, r) - gap(b, r))[0]!;
      const target =
        r.flood < gap(dry, r) / 3.5 + 2
          ? dry
          : r.pile.length >= high || r.left === 0
            ? NEST
            : r.biscuits.find(b => b.value === r.task.result);
      if (!target || r.watched) r.aim = null;
      else r.aim = gap(target, r) < 0.4 ? { ...target } : way(r, target);
    }
    r.step();
    seen.push(...r.events.splice(0));
  }
  return seen;
}
/** Puts the ant onto a biscuit, the right one or a wrong one. */
function grab(r: Raid, right = true): void {
  for (let n = 0; n < 120 && !r.open; n++) r.step();
  const b = r.biscuits.find(
    x => !x.gone && (x.value === r.task.result) === right
  )!;
  r.x = b.x;
  r.y = b.y;
  r.step();
}
function until(r: Raid, mood: Raid['cat']['mood']): void {
  for (let n = 0; n < 60 * 20 && r.cat.mood !== mood; n++) r.step();
  expect(r.cat.mood).toBe(mood);
}

describe('Krümelklau', () => {
  it('can be finished on every blanket, one by one or with high piles', () => {
    LEVELS.forEach((l, i) => {
      for (let seed = 1; seed <= 2; seed++)
        for (const high of [1, 3, 20]) {
          const { raid } = start(i, seed);
          const seen = play(raid, 8, high);
          const name = `${l.name} ${seed} ${high}`;
          expect(raid.done, name).toBe(true);
          expect(raid.brought, name).toBe(l.goal);
          expect(raid.treats, name).toBe(TREATS);
          expect(raid.washed, name).toBe(0);
          // Whoever stands still is never seen.
          expect(raid.caught, name).toBe(0);
          expect(
            seen.some(e => e.is === 'seen'),
            name
          ).toBe(false);
        }
    });
  });

  it('keeps the nest and the cups dry, and nothing else', () => {
    const { raid } = start(1, 3);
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

  it('has no lemonade on the first blanket', () => {
    const { raid } = start(0, 3);
    raid.aim = { x: 2, y: 2 };
    for (let n = 0; n < 60 * 90; n++) raid.step();
    expect(raid.front).toBeNull();
    expect(raid.washed).toBe(0);
  });

  it('lets the cat see only thieves that move', () => {
    const { raid } = start(0, 6);
    grab(raid);
    until(raid, 'peeks');
    until(raid, 'sleeps');
    expect(raid.pile).toHaveLength(1);
    until(raid, 'peeks');
    raid.aim = { x: 2, y: 12 };
    until(raid, 'hunts');
    raid.aim = null;
    until(raid, 'eats');
    expect(raid.caught).toBe(1);
    expect(raid.pile).toHaveLength(0);
    // The task goes on, and nothing that is home was lost.
    until(raid, 'sleeps');
    expect(raid.open).toBe(true);
    expect(raid.ants).toBe(3);
  });

  it('counts no wrong biscuit it was only thrown onto, but takes the right one', () => {
    for (const right of [true, false]) {
      const { raid } = start(0, 6);
      grab(raid);
      for (let n = 0; n < 120 && !raid.open; n++) raid.step();
      const b = raid.biscuits.find(
        x => (x.value === raid.task.result) === right
      )!;
      Object.assign(raid, { x: 10, y: 12, turn: 0 });
      raid.biscuits = [Object.assign(b, { x: 11.2, y: 12 })];
      Object.assign(raid.cat, { x: 9, y: 12, mood: 'hunts', since: 1 });
      for (let n = 0; n < 90; n++) raid.step();
      expect(raid.caught).toBe(1);
      expect(raid.mistakes).toBe(0);
      expect(raid.pile).toHaveLength(right ? 1 : 0);
    }
  });

  it('leaves whoever carries nothing alone', () => {
    const { raid } = start(0, 6);
    raid.aim = { x: 15, y: 8 };
    for (let n = 0; n < 60 * 30; n++) raid.step();
    expect(raid.cat.mood).toBe('sleeps');
  });

  it('gives up the hunt at a cup', () => {
    const { raid } = start(1, 6);
    grab(raid);
    until(raid, 'peeks');
    raid.aim = { x: 2, y: 12 };
    until(raid, 'hunts');
    raid.aim = null;
    Object.assign(raid, raid.cups[0]!);
    until(raid, 'returns');
    expect(raid.pile).toHaveLength(1);
    expect(raid.caught).toBe(0);
  });

  it('gives time to read every task while the cat is carried', () => {
    for (const ants of [3, 11, 18, 30]) {
      const { raid } = start(0, 5);
      Object.assign(raid, { phase: 'carry', open: false, ants, x: 10, y: 5.8 });
      raid.biscuits = [];
      for (let k = 0; k < TREATS; k++) {
        // Straight down the middle, never letting go, whatever lies there.
        raid.aim = { x: 10, y: 24 };
        let shown = 0;
        for (let n = 0; n < 900 && raid.treats === k; n++) {
          if (raid.open && !raid.missed) shown++;
          if (raid.open && raid.missed) grab(raid);
          else raid.step();
        }
        expect(raid.treats).toBe(k + 1);
        expect(shown, `${ants} ants, treat ${k}`).toBeGreaterThan(60 * 1.2);
      }
    }
  });

  it('rewards bringing several at once', () => {
    const { raid } = start(0, 2);
    for (let i = 0; i < 3; i++) grab(raid);
    expect(raid.pile).toHaveLength(3);
    expect(raid.pace).toBeLessThan(5.6);
    Object.assign(raid, { x: NEST.x, y: NEST.y });
    raid.step();
    expect(raid.brought).toBe(3);
    expect(raid.tower).toBe(3);
    // One for each, two for the pile.
    expect(raid.ants).toBe(3 + 5);
  });

  it('counts a mistake once, and the crunch makes the cat stir', () => {
    const { raid, facts } = start(1, 4);
    const key = raid.task.key;
    grab(raid, false);
    grab(raid, false);
    expect(raid.pile).toHaveLength(0);
    expect(raid.cat.mood).toBe('sleeps');
    expect(facts[key]).toMatchObject({ right: 0, wrong: 1 });
    grab(raid);
    expect(raid.pile).toEqual([{ value: expect.any(Number), clean: false }]);
    expect(facts[key]).toMatchObject({ right: 0, wrong: 1 });
    grab(raid, false);
    raid.step();
    expect(raid.cat.mood).toBe('stirs');
    Object.assign(raid, { x: NEST.x, y: NEST.y });
    raid.step();
    expect(raid.brought).toBe(1);
    expect(raid.ants).toBe(3);
    // Home in time: the music may go on.
    raid.events = [];
    raid.step();
    expect(raid.cat.mood).toBe('sleeps');
    expect(raid.events).toContainEqual({ is: 'calm' });
  });

  it('carries the cat away with three right biscuits', () => {
    const { raid, facts } = start(0, 5);
    while (raid.phase === 'steal') {
      grab(raid);
      if (raid.left === 0) Object.assign(raid, { x: NEST.x, y: NEST.y });
      raid.step();
    }
    expect(raid.tower).toBe(raid.level.goal);
    Object.assign(raid, CUSHION);
    for (let n = 0; n < 60 * 8; n++) raid.step();
    expect(raid.things).toHaveLength(0);
    expect(raid.phase).toBe('carry');
    // Home does not count before the cat has had its biscuits.
    grab(raid, false);
    expect(raid.treats).toBe(0);
    expect(Object.values(facts).some(f => f.wrong > 0)).toBe(true);
    for (let i = 0; i < 3; i++) grab(raid);
    expect(raid.treats).toBe(3);
    raid.aim = { ...NEST };
    for (let n = 0; n < 60 * 12; n++) raid.step();
    expect(raid.done).toBe(true);
    expect(raid.stars).toBe(3);
  });

  it('reads old and damaged progress', () => {
    expect(readProgress({ stars: [3, 1], colony: 12 })).toEqual({
      stars: [3, 1, 0, 0, 0],
      colony: 12,
      tower: 0
    });
    expect(readProgress({ stars: 'x', colony: -1, tower: NaN })).toEqual({
      stars: [0, 0, 0, 0, 0],
      colony: 0,
      tower: 0
    });
  });
});
