import { describe, expect, it } from 'vitest';
import { type Facts, grade, Trainer } from '../../core/tasks.ts';
import { seeded } from '../../../tests/seeded.ts';
import { readProgress } from './index.ts';
import {
  Climb,
  type Event,
  FLIGHTS,
  floorAt,
  FLOORS,
  groundOf,
  JAR,
  type Luggage
} from './sim.ts';

function start(
  seed: number,
  floor = 0,
  luggage?: Luggage
): { climb: Climb; facts: Facts } {
  const facts: Facts = {};
  const rnd = seeded(seed);
  const trainer = new Trainer(
    () => ({ rows: [4, 7, 8], upTo: 10 }),
    () => facts,
    (k, r) => void grade(facts, k, r),
    rnd
  );
  return { climb: new Climb(trainer, floor, rnd, luggage), facts };
}

const column = (c: Climb, right: boolean): number =>
  Math.round(
    (c.plates.find(
      p => !p.broken && p.y > c.base && (p.value === c.task.result) === right
    )!.x -
      1.75) /
      3.25
  );

/** Answers after `wait` seconds and follows the caramel. */
function play(
  c: Climb,
  { wait = 0.5, wrongFirst = false, until = (): boolean => c.done } = {}
): Event[] {
  const seen: Event[] = [];
  let task = c.task;
  let asked = 0;
  for (let n = 0; n < 60 * 60 * 5 && !until(); n++) {
    if (c.task !== task) {
      task = c.task;
      asked = 0;
    }
    if (c.flying) {
      c.aim = c.candy.find(s => !s.gone && s.y > c.y)?.x ?? null;
      asked = 0;
    } else if (c.floor < FLOORS && (asked += 1 / 60) >= wait && !c.picked)
      c.pick(column(c, !wrongFirst || c.missed));
    c.step();
    seen.push(...c.events.splice(0));
  }
  return seen;
}

describe('Popcorn', () => {
  it('can be climbed from the pot to the moon', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { climb } = start(seed);
      const events = play(climb, { wait: 0.4 + (seed % 5) });
      expect(climb.done, `seed ${seed}`).toBe(true);
      expect(events.filter(e => e.is === 'right')).toHaveLength(FLOORS);
      expect(events.filter(e => e.is === 'flight')).toHaveLength(
        FLIGHTS.length
      );
      expect(climb.crew).toHaveLength(FLOORS);
      expect(climb.mistakes).toBe(0);
    }
  });

  it('never touches the ground if every answer comes in the air', () => {
    const { climb } = start(2);
    const events = play(climb, { wait: 3 });
    const after = events.slice(events.findIndex(e => e.is === 'right'));
    expect(after.filter(e => e.is === 'bounce')).toHaveLength(0);
    // The first one is answered in the pot.
    expect(after.filter(e => e.is === 'right' && e.air)).toHaveLength(
      FLOORS - 1
    );
    expect(climb.chain).toBe(FLOORS - 1);
  });

  it('floats as long as a child needs, then gives any time on the ground', () => {
    const { climb, facts } = start(7);
    climb.step();
    play(climb, { until: () => climb.floor === 1 });
    const known = climb.task.key;
    for (const [box, least] of [
      [0, 8],
      [4, 4.6]
    ] as const) {
      facts[known] = { box, right: 0, wrong: 0 };
      const { climb: c } = start(7, 1);
      Object.assign(c, { task: climb.task });
      Object.assign(c, { teacher: Reflect.get(climb, 'teacher') });
      let secs = 0;
      for (; c.air; secs += 1 / 60) c.step();
      expect(secs).toBeGreaterThan(least);
      expect(secs).toBeLessThan(least + 2);
    }
    const before = structuredClone(facts);
    for (let n = 0; n < 60 * 30; n++) climb.step();
    expect(climb.floor).toBe(1);
    expect(facts).toEqual(before);
    play(climb, { until: () => climb.floor === 2 });
    expect(climb.crew).toEqual([0, 1]);
  });

  it('hits the plate chosen last at any moment', () => {
    for (let wait = 0.36; wait < 11; wait += 0.13) {
      const { climb } = start(4, 2);
      for (let t = 0; t < wait; t += 1 / 60) climb.step();
      climb.pick(column(climb, false));
      climb.step();
      const at = column(climb, true);
      climb.pick(at);
      const events = play(climb, { wait: 99, until: () => climb.floor === 3 });
      expect(events.some(e => e.is === 'wrong')).toBe(false);
      expect(climb.floor, `after ${wait} s`).toBe(3);
    }
  });

  it('takes a touch right after a task for a slip, not for an answer', () => {
    const { climb } = start(4);
    climb.step();
    expect(climb.pick(1)).toBe(false);
  });

  it('counts only the first answer and leaves all friends but the first', () => {
    const { climb, facts } = start(3);
    const events = play(climb, { wrongFirst: true, until: () => climb.flying });
    expect(events.filter(e => e.is === 'wrong')).toHaveLength(5);
    expect(climb.crew).toEqual([0]);
    const all = Object.values(facts);
    expect(all.reduce((n, f) => n + f.wrong, 0)).toBe(5);
    expect(all.reduce((n, f) => n + f.right, 0)).toBe(0);
  });

  it('uses a full jar to fetch a friend, or else to turn one golden', () => {
    const friends = Array(FLOORS).fill(1);
    friends[3] = 0;
    const jarOf = (crew: number[]): [Climb, Event[]] => {
      const { climb } = start(3, 6, { crew, jar: JAR - 1, friends });
      return [climb, play(climb, { until: () => climb.floor === 7 })];
    };
    // Friend 3 is missing in the album, 1 only on this way.
    const [some, back] = jarOf([0, 2, 4, 5]);
    expect(back).toContainEqual({ is: 'jar', friend: 3, does: 'fetch' });
    expect(some.crew).toEqual([0, 2, 4, 5, 6, 3]);
    expect(some.behind).toEqual([1]);
    expect(some.friends[3]).toBe(1);
    expect(some.jar).toBe(0);
    const [all, gold] = jarOf([0, 1, 2, 3, 4, 5]);
    expect(gold).toContainEqual({ is: 'jar', friend: 0, does: 'gild' });
    expect(all.friends[0]).toBe(2);
  });

  it('gives most caramel to those who steer', () => {
    for (const floor of FLIGHTS) {
      const got = (steer: boolean): number => {
        const crew = Array.from({ length: floor - 1 }, (_, i) => i);
        const { climb } = start(5, floor - 1, { crew, jar: 0 });
        play(climb, { until: () => climb.flying });
        let n = 0;
        for (; climb.flying; climb.step()) {
          if (steer)
            climb.aim = climb.candy.find(s => !s.gone && s.y > climb.y)?.x ?? 5;
          n += climb.events.splice(0).filter(e => e.is === 'sweet').length;
        }
        return n;
      };
      expect(got(false), `to ${floor}`).toBeLessThan(JAR);
      expect(got(true), `to ${floor}`).toBeGreaterThan(got(false) * 2);
    }
  });

  it('catches more caramel with more friends', () => {
    const got = (crew: number[]): number => {
      const { climb } = start(5, 9, { crew, jar: 0 });
      let n = 0;
      play(climb, { until: () => climb.flying });
      for (; climb.flying; climb.step())
        n += climb.events.splice(0).filter(e => e.is === 'sweet').length;
      return n;
    };
    expect(got([0, 1, 2, 3, 4, 5, 6, 7, 8])).toBeGreaterThan(got([]));
  });

  it('knows the floor of every height', () => {
    for (let f = 0; f <= FLOORS; f++) expect(floorAt(groundOf(f))).toBe(f);
    expect(floorAt((groundOf(4) + groundOf(5)) / 2)).toBeCloseTo(4.5);
  });

  it('reads saves of the first version and damaged ones', () => {
    const old = readProgress({ floor: 7, moons: 2, best: 0, sweets: 31 });
    expect(old).toMatchObject({
      floor: 7,
      moons: 2,
      best: 0,
      from: 0,
      crew: [],
      jar: 0,
      steered: false
    });
    expect(old.friends).toEqual(Array(FLOORS).fill(0));
    expect(
      readProgress({
        floor: 3,
        from: 9,
        crew: [1, 1, 'x', 9],
        friends: 'x',
        jar: 1e6
      })
    ).toMatchObject({ from: 3, crew: [1], jar: JAR - 1 });
  });
});
