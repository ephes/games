import { describe, expect, it } from 'vitest';
import { type Facts, grade, Trainer } from '../src/core/tasks.ts';
import { Climb, type Event, FLOOR, FLOORS } from '../src/games/popcorn/sim.ts';
import { seeded } from './seeded.ts';

function start(seed: number, floor = 0): { climb: Climb; facts: Facts } {
  const facts: Facts = {};
  const rnd = seeded(seed);
  const trainer = new Trainer(
    () => ({ rows: [4, 7, 8], upTo: 10 }),
    () => facts,
    (k, r) => void grade(facts, k, r),
    rnd
  );
  return { climb: new Climb(trainer, floor, rnd), facts };
}

/** Steers to the highest thing it can still reach with this jump. */
function play(c: Climb, minutes: number, wrongFirst = false): Event[] {
  const seen: Event[] = [];
  for (let n = 0; n < 60 * 60 * minutes && !c.arrived(); n++) {
    const reach = c.y + Math.max(0, c.vy) ** 2 / 50;
    const plate =
      c.settled &&
      c.pads.find(
        p =>
          !p.broken &&
          p.answer !== undefined &&
          (p.answer === c.task.result) === (!wrongFirst || c.missed)
      );
    const step = c.pads
      .filter(p => !p.broken && p.answer === undefined)
      .filter(p => p.y < reach - 0.15 && p.y > c.y - 6)
      .sort((a, b) => b.y - a.y)[0];
    if (plate) {
      c.aim = plate.x;
      if (Math.abs(c.x - plate.x) < 1) c.jump();
    } else if (step) c.aim = step.kind === 'ground' ? c.x : c.at(step);
    c.step();
    seen.push(...c.events.splice(0));
  }
  seen.push(...c.events.splice(0));
  return seen;
}

describe('Popcorn', () => {
  it('can be climbed from the pot to the moon', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { climb } = start(seed);
      const events = play(climb, 8);
      expect(climb.done, `seed ${seed}`).toBe(true);
      expect(events.filter(e => e.is === 'right')).toHaveLength(FLOORS);
      expect(events.at(-1)).toEqual({ is: 'moon' });
      expect(climb.mistakes).toBe(0);
    }
  });

  it('has no step that is higher than a bounce', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { climb: c } = start(seed, seed);
      while (c.floor === seed) {
        c.aim = c.pads.find(p => p.answer === c.task.result)!.x;
        if (Math.abs(c.x - c.aim) < 0.5) c.jump();
        c.step();
      }
      const ys = c.pads.map(p => p.y).sort((a, b) => a - b);
      for (let i = 1; i < ys.length; i++)
        expect(ys[i]! - ys[i - 1]!).toBeLessThan(3.3);
    }
  });

  it('never falls below the floor it has reached', () => {
    const { climb } = start(5, 6);
    climb.steer = 1;
    for (let n = 0; n < 60 * 40; n++) {
      if (n % 97 === 0) climb.steer *= -1;
      const floor = climb.floor;
      climb.step();
      if (floor === climb.floor && climb.floor === 6)
        expect(climb.y).toBeGreaterThanOrEqual(6 * FLOOR);
    }
  });

  it('answers nothing as long as the child does not jump', () => {
    const { climb, facts } = start(7);
    for (let n = 0; n < 60 * 20; n++) climb.step();
    expect(climb.settled).toBe(true);
    expect(climb.floor).toBe(0);
    expect(facts).toEqual({});
  });

  it('counts only the first answer and goes on after a mistake', () => {
    const { climb, facts } = start(3);
    const events = play(climb, 12, true);
    expect(climb.done).toBe(true);
    expect(events.filter(e => e.is === 'wrong').length).toBe(FLOORS);
    expect(events.some(e => e.is === 'right' && e.clean)).toBe(false);
    const all = Object.values(facts);
    expect(all.reduce((n, f) => n + f.wrong, 0)).toBe(FLOORS);
    expect(all.reduce((n, f) => n + f.right, 0)).toBe(0);
  });
});
