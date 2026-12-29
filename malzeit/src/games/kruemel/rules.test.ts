import { describe, expect, it } from 'vitest';
import { type Facts, grade, Trainer } from '../../core/tasks.ts';
import { readProgress } from './index.ts';
import { THINGS } from './costume.ts';
import {
  BEAM,
  CUSHION,
  type Event,
  FEWER,
  FLOOD,
  GIFT,
  GLOW,
  H,
  LEVELS,
  NEST,
  PICK,
  RADIUS,
  Raid,
  SLOTS,
  type Spot,
  TREATS,
  W,
  WARN
} from './sim.ts';
import { seeded } from '../../../tests/seeded.ts';

function start(
  level: number,
  seed: number,
  found: number[] = []
): { raid: Raid; facts: Facts } {
  const facts: Facts = {};
  const rnd = seeded(seed);
  const trainer = new Trainer(
    () => ({ rows: [6, 9], upTo: 10 }),
    () => facts,
    (k, r, o) => void grade(facts, k, r, o),
    rnd
  );
  return { raid: new Raid(level, trainer, rnd, found), facts };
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
        r.flood < WARN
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
function until(
  r: Raid,
  mood: Raid['cat']['mood'],
  before: () => void = () => {}
): void {
  for (let n = 0; n < 60 * 20 && r.cat.mood !== mood; n++) {
    before();
    r.step();
  }
  expect(r.cat.mood).toBe(mood);
}

/** Walks up and down, far from everything. */
function pace(r: Raid): void {
  r.aim = { x: r.time % 1 < 0.5 ? 5 : 8, y: 12 };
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
          // It lifts its head for careful children as well.
          expect(raid.looks, name).toBeGreaterThan(i === 0 ? 1 : 0);
          expect(raid.gained.length, name).toBe(
            high === 1 ? 1 : high === 3 ? 2 : 4
          );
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

  it('never looks while the lemonade is coming', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const { raid } = start(1, seed);
      grab(raid);
      raid.biscuits = [];
      for (let n = 0; n < 60 * 120; n++) {
        if (raid.pile.length === 0) raid.pile = [{ value: 1, clean: true }];
        // The nest would take the biscuit, so it hides below a cup.
        if (raid.flood < WARN) raid.aim = { ...raid.cups[2]!.home };
        else pace(raid);
        raid.step();
        if (raid.flood < WARN) expect(raid.watched).toBe(false);
      }
      expect(raid.looks).toBeGreaterThan(2);
    }
  });

  it('forgets a crunch the lemonade has drowned', () => {
    const { raid } = start(1, 4);
    grab(raid);
    raid.flood = 9;
    grab(raid, false);
    raid.step();
    expect(raid.cat.mood).toBe('sleeps');
    Object.assign(raid, { x: 6, y: 12, flood: 30 });
    raid.biscuits = [];
    for (let n = 0; n < 300; n++) raid.step();
    expect(raid.cat.mood).toBe('sleeps');
  });

  it('has no lemonade on the first blanket', () => {
    const { raid } = start(0, 3);
    raid.aim = { x: 2, y: 2 };
    for (let n = 0; n < 60 * 90; n++) raid.step();
    expect(raid.front).toBeNull();
    expect(raid.washed).toBe(0);
  });

  it('wakes the cat by steps, never by thinking', () => {
    const { raid } = start(0, 6);
    grab(raid);
    Object.assign(raid, { x: 6, y: 12 });
    raid.biscuits = [];
    for (let n = 0; n < 60 * 90; n++) raid.step();
    expect(raid.pile).toHaveLength(1);
    expect(raid.looks).toBe(0);
    pace(raid);
    until(raid, 'stirs', () => pace(raid));
  });

  it('sees exactly what is in its light and moves', () => {
    const { raid } = start(0, 6);
    grab(raid);
    raid.biscuits = [];
    Object.assign(raid, { x: 6, y: 12, startled: true });
    until(raid, 'peeks');
    // Creeps in the dark and stops when the light comes.
    let walked = 0;
    let lit = 0;
    for (let n = 0; n < 60 * 9 && raid.cat.mood !== 'sleeps'; n++) {
      const k = raid.cat;
      const off = Math.atan2(raid.y - k.y, raid.x - k.x) - k.beam;
      const inside = Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < BEAM;
      expect(raid.lit).toBe(inside && k.mood === 'peeks' && k.since > GLOW);
      if (raid.lit) lit++;
      if (inside) raid.aim = null;
      else pace(raid);
      raid.step();
      if (raid.moving) walked++;
      expect(raid.cat.mood).not.toBe('hunts');
    }
    expect(raid.cat.mood).toBe('sleeps');
    expect(walked).toBeGreaterThan(40);
    expect(lit).toBeGreaterThan(30);

    // Whoever goes on in the light is hunted and loses what it carries.
    Object.assign(raid, { x: 6, y: 12, startled: true });
    until(raid, 'peeks');
    until(raid, 'hunts', () => pace(raid));
    expect(raid.lit).toBe(false);
    raid.aim = null;
    until(raid, 'eats');
    expect(raid.caught).toBe(1);
    expect(raid.pile).toHaveLength(0);
    // The task goes on, and nothing that is home was lost.
    until(raid, 'sleeps');
    expect(raid.ants).toBe(3);
  });

  it('looks in more than one way', () => {
    const seen = new Set<string>();
    let short = 99;
    let long = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const { raid } = start(3, seed);
      let at = 0;
      for (const e of play(raid, 8, 3)) seen.add(e.is);
      const again = start(0, seed).raid;
      grab(again);
      again.biscuits = [];
      for (let k = 0; k < 6; k++) {
        Object.assign(again, { x: 6, y: 12, startled: true });
        again.step();
        at = again.time;
        until(again, 'sleeps');
        short = Math.min(short, again.time - at);
        long = Math.max(long, again.time - at);
      }
    }
    for (const e of ['dream', 'blink', 'rest', 'phew'])
      expect(seen).toContain(e);
    expect(short).toBeLessThan(1.5);
    expect(long).toBeGreaterThan(5);
    expect(long).toBeLessThan(9);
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

  it('sniffs at a cup that walks away below its nose', () => {
    const { raid } = start(1, 6);
    grab(raid);
    raid.biscuits = [];
    const cup = raid.cups[0]!;
    Object.assign(raid, { x: cup.x, y: cup.y });
    Object.assign(raid.cat, { mood: 'hunts', since: 0 });
    until(raid, 'sniffs');
    raid.aim = { x: cup.home.x + 6, y: cup.home.y + 6 };
    raid.events = [];
    until(raid, 'returns');
    // Once is enough, however far the cup walks.
    expect(raid.events.filter(e => e.is === 'sniff')).toHaveLength(1);
    expect(raid.pile).toHaveLength(1);
    expect(raid.caught).toBe(0);
    // The cup came along; once left behind it goes back to its place.
    expect(gap(cup, cup.home)).toBeGreaterThan(2);
    expect(raid.dry).toBe(true);
    Object.assign(raid, { x: 10, y: 20 });
    raid.aim = null;
    for (let n = 0; n < 120; n++) raid.step();
    expect(gap(cup, cup.home)).toBe(0);
    // Without danger it stays where it is.
    Object.assign(raid, { x: cup.x, y: cup.y });
    raid.aim = { x: 10, y: 12 };
    for (let n = 0; n < 60; n++) raid.step();
    expect(gap(cup, cup.home)).toBe(0);
  });

  it('dresses the cat for high piles, and for everybody at the end', () => {
    const bring = (r: Raid, n: number): number[] => {
      for (let i = 0; i < n; i++) grab(r);
      Object.assign(r, { x: NEST.x, y: NEST.y });
      r.events = [];
      r.step();
      return r.events.flatMap(e => (e.is === 'dress' ? [e.thing] : []));
    };
    const { raid } = start(1, 6);
    expect(raid.worn).toEqual([-1, -1, -1, -1]);
    expect(raid.gift).toBe(GIFT);
    expect(bring(raid, 2)).toHaveLength(0);
    expect(bring(raid, 3)).toHaveLength(1);
    // Only a higher one brings more; there are not enough biscuits left.
    expect(raid.gift).toBe(0);
    expect(bring(raid, 3)).toHaveLength(0);
    expect(raid.gained).toHaveLength(1);
    expect(raid.worn.filter(t => t >= 0)).toEqual(raid.gained);
    expect(bring(start(1, 7).raid, 5)).toHaveLength(3);

    // What was found before is on from the start and is not found twice.
    const more = start(1, 6, [4, 5, 6]).raid;
    expect(more.worn).toEqual([4, 5, 6, -1]);
    expect(bring(more, 4)).toContain(7);
    expect(more.gained).toEqual([7]);
    // With a complete costume it puts on something from another blanket.
    const full = start(1, 6, [4, 5, 6, 7, 14]).raid;
    expect(full.gift).toBe(0);
    expect(bring(full, 3)).toEqual([14]);
    expect(full.worn).toEqual([4, 5, 14, 7]);
    expect(full.gained).toEqual([]);
    expect(bring(start(1, 6, [4, 5, 6, 7]).raid, 3)).toEqual([]);
    expect(THINGS).toHaveLength(LEVELS.length * SLOTS);
  });

  it('has a clockwork mouse the cat cannot resist', () => {
    const { raid } = start(3, 2);
    grab(raid);
    raid.biscuits = [];
    const m = raid.mouse!;
    Object.assign(raid.cat, { mood: 'hunts', since: 0 });
    Object.assign(raid, { x: m.x, y: m.y });
    raid.step();
    expect(raid.cat.mood).toBe('plays');
    expect(m.mood).toBe('runs');
    // Walks past the cat with its biscuit.
    for (let n = 0; n < 60 * 5; n++) {
      pace(raid);
      raid.step();
    }
    expect(raid.cat.mood).toBe('plays');
    expect(raid.caught).toBe(0);
    until(raid, 'sleeps');
    for (let n = 0; n < 60 * 12; n++) raid.step();
    expect(m.mood).toBe('waits');
  });

  it('lets the cat walk in its sleep, and still carries it off its cushion', () => {
    const { raid } = start(4, 2);
    const xs: number[] = [];
    for (let n = 0; n < 60 * 20; n++) {
      raid.step();
      xs.push(raid.cat.x);
      expect(raid.cat.mood).toBe('sleeps');
    }
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(8);
    grab(raid);
    Object.assign(raid, { x: raid.cat.x, y: raid.cat.y + 1 });
    raid.step();
    expect(raid.cat.mood).toBe('stirs');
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
    // Home in time: it looks all the same, but finds nobody.
    raid.events = [];
    raid.aim = { x: 10, y: 14 };
    until(raid, 'peeks');
    until(raid, 'sleeps');
    expect(raid.events).toContainEqual({ is: 'phew' });
    expect(raid.events).not.toContainEqual({ is: 'seen' });
  });

  it('shows its light to everybody on the first blanket', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { raid } = start(0, seed);
      let lit = 0;
      let shone = 0;
      let mood = '';
      let from = 0;
      // Thinks for 5 seconds and carries home one by one. Stops when the cat
      // stirs, or never looks up at all.
      const stops = seed % 2 === 0;
      for (let n = 0; n < 60 * 240 && raid.phase === 'steal'; n++) {
        if (raid.cat.mood !== mood) {
          if (mood === 'peeks' && raid.cat.mood === 'sleeps')
            expect(raid.time - from).toBeGreaterThan(1.5);
          mood = raid.cat.mood;
          from = raid.time;
        }
        if (stops && raid.watched) raid.aim = null;
        else if (n % 6 === 0) {
          const b = raid.biscuits.find(b => b.value === raid.task.result);
          const thinks = raid.time - raid.since < 5;
          const to = raid.pile.length ? NEST : thinks ? null : b;
          raid.aim = to
            ? gap(to, raid) < 0.4
              ? { ...to }
              : way(raid, to)
            : null;
        }
        raid.step();
        if (raid.lit && !raid.dry && raid.pile.length) {
          lit++;
          if (!shone) shone = raid.brought + 1;
        }
      }
      expect(raid.phase, `seed ${seed}`).not.toBe('steal');
      expect(shone, `seed ${seed}`).toBeGreaterThan(0);
      expect(shone, `seed ${seed}`).toBeLessThan(5);
      expect(lit, `seed ${seed}`).toBeGreaterThan(stops ? 45 : 15);
      if (stops) expect(raid.caught).toBe(0);
    }
  });

  it('does not hunt for what is picked up in the middle of its light', () => {
    const { raid } = start(2, 6);
    grab(raid);
    raid.biscuits = [];
    raid.beetles = [];
    Object.assign(raid, { x: 6, y: 12, startled: true });
    until(raid, 'stirs');
    raid.pile = [];
    for (let n = 0; n < 600 && !raid.lit; n++) raid.step();
    expect(raid.lit).toBe(true);
    raid.step();
    raid.pile = [{ value: 1, clean: true }];
    for (let n = 0; n < 600 && raid.lit; n++) {
      pace(raid);
      raid.step();
      expect(raid.cat.mood).toBe('peeks');
    }
    // Once the light has been away it counts like any other.
    raid.step();
    raid.cat.beam = Math.atan2(raid.y - raid.cat.y, raid.x - raid.cat.x);
    for (let n = 0; n < 60 && raid.cat.mood === 'peeks'; n++) {
      pace(raid);
      raid.step();
    }
    expect(raid.cat.mood).toBe('hunts');
  });

  it('gives the third star only to whoever was never caught', () => {
    const { raid } = start(0, 6);
    expect(raid.neat).toBe(true);
    grab(raid);
    Object.assign(raid, { x: 6, y: 12 });
    Object.assign(raid.cat, { x: 6, y: 12, mood: 'hunts', since: 1 });
    raid.step();
    expect(raid.caught).toBe(1);
    expect(raid.neat).toBe(false);
  });

  it('is awake from the first stir until it sleeps again', () => {
    const { raid } = start(0, 6);
    for (const mood of ['sleeps', 'carried'] as const) {
      raid.cat.mood = mood;
      expect(raid.awake).toBe(false);
    }
    for (const mood of ['stirs', 'peeks', 'hunts', 'sniffs'] as const) {
      raid.cat.mood = mood;
      expect(raid.awake).toBe(true);
    }
  });

  it('blinks after a wrong biscuit on the way, and everybody stands still', () => {
    const { raid } = start(0, 5);
    Object.assign(raid, { phase: 'carry', open: false, x: 10, y: 5.8 });
    raid.biscuits = [];
    grab(raid, false);
    expect(raid.hush).toBeGreaterThan(1);
    raid.aim = { ...NEST };
    const { y } = raid;
    for (let n = 0; n < 60; n++) raid.step();
    expect(raid.y).toBe(y);
    for (let n = 0; n < 60; n++) raid.step();
    expect(raid.events).toContainEqual({ is: 'lull' });
    expect(raid.y).toBeGreaterThan(y);
  });

  it('wants fewer biscuits where it was carried off before', () => {
    const teacher = {
      next: () => ({ a: 6, b: 7, result: 42, key: '6x7' }),
      answer: () => true
    };
    const raid = new Raid(2, teacher, seeded(3), [], true);
    Object.assign(raid, { phase: 'carry', open: false, x: 10, y: 5.8 });
    raid.biscuits = [];
    for (let i = 0; i < FEWER; i++) grab(raid);
    raid.aim = { ...NEST };
    for (let n = 0; n < 60 * 12; n++) raid.step();
    expect(raid.done).toBe(true);
    expect(raid.treats).toBe(FEWER);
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
      tower: 0,
      things: []
    });
    expect(
      readProgress({
        stars: 'x',
        colony: -1,
        tower: NaN,
        things: [7, 'a', 99, -1, 2, 2, 1.5]
      })
    ).toEqual({
      stars: [0, 0, 0, 0, 0],
      colony: 0,
      tower: 0,
      things: [2, 7]
    });
    expect(readProgress({ things: 3 }).things).toEqual([]);
  });
});
