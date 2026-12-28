import { describe, expect, it } from 'vitest';
import { type Facts, grade, Trainer } from '../../core/tasks.ts';
import {
  CAKE,
  type Event,
  type Item,
  type Lane,
  type Mode,
  RAMP,
  Run
} from './sim.ts';
import { seeded } from '../../../tests/seeded.ts';

function start(mode: Mode, seed: number): { run: Run; trainer: Trainer } {
  const facts: Facts = {};
  const rnd = seeded(seed);
  const trainer = new Trainer(
    () => ({ rows: [3, 6, 7], upTo: 10 }),
    () => facts,
    (k, r, o) => void grade(facts, k, r, o),
    rnd
  );
  return { run: new Run(mode, trainer, rnd), trainer };
}

/** Plays like an attentive child: looks at the next row and reacts. */
function play(
  run: Run,
  solves: (n: number) => boolean,
  steps: number
): Event[] {
  const seen: Event[] = [];
  let answered = 0;
  let last: unknown = null;
  let plan: Lane = 0;
  for (let n = 0; n < steps && !run.over; n++) {
    const ahead = run.items.filter(
      i => !i.gone && i.z > run.dist && /block|low|high/.test(i.kind)
    );
    const z = Math.min(...ahead.map(i => i.z));
    const row = ahead.filter(i => i.z === z);
    // A cake without a board is a wall, from a little before its front on.
    const wall = (l: Lane): boolean =>
      [0, 0.35, 0.7].some(s => {
        const high = run.under(l, s * run.speed);
        return (
          high === CAKE && run.y < CAKE - 0.4 && run.under(l, 0) - run.y <= 0
        );
      }) || run.under(l) - run.y > 0.4;
    const ramp = (l: Lane): boolean =>
      run.items.some(
        i =>
          i.kind === 'cake' &&
          i.lane === l &&
          i.ramp &&
          i.z < run.dist + run.speed * 0.8 &&
          i.z + RAMP > run.dist - 1
      );
    const gate = run.gate;
    if (gate && gate.z < z) {
      if (last !== gate) {
        last = gate;
        const good = gate.answers.indexOf(gate.task.result);
        plan = ((solves(answered++) ? good : (good + 1) % 3) - 1) as Lane;
      }
    } else if (row.length) {
      const at = (l: Lane): Item | undefined => row.find(i => i.lane === l);
      const cost = (l: Lane): number =>
        at(l)?.kind === 'block' || (wall(l) && !ramp(l))
          ? 99
          : (at(l) ? 0.5 : 0) + Math.abs(l - run.lane);
      plan = ([-1, 0, 1] as Lane[]).sort((a, b) => cost(a) - cost(b))[0]!;
      const here = at(run.lane);
      const secs = (z - run.dist) / run.speed;
      if (here && plan === run.lane) {
        if (here.kind === 'low' && secs < 0.3 && run.y === 0) run.up();
        if (here.kind === 'high' && secs < 0.25 && run.flat === 0) run.down();
      }
    }
    if (!gate && wall(run.lane) && !ramp(run.lane) && run.under(run.lane) === 0)
      plan = ([0, -1, 1] as Lane[]).find(l => !wall(l) || ramp(l)) ?? plan;
    if (plan !== run.lane && n % 6 === 0) run.steer(plan > run.lane ? 1 : -1);
    run.step();
    seen.push(...run.events.splice(0));
  }
  return seen;
}

/** Rolls on, unhurt, until `done`; gives up after three minutes. */
function until(run: Run, done: () => boolean): void {
  for (let n = 0; !done(); n++) {
    if (n > 60 * 180) throw new Error('Nothing happened');
    run.safe = 1;
    run.step();
  }
}

describe('Rolle, Kloß!', () => {
  it('can always be passed by someone who reacts in time', () => {
    for (const mode of ['gemuetlich', 'flott'] as const)
      for (let seed = 1; seed <= 25; seed++) {
        const { run } = start(mode, seed);
        const events = play(run, () => true, 60 * 240);
        const hits = events.filter(e => e.is === 'hit');
        expect(hits, `${mode} ${seed}`).toEqual([]);
        // Tasks in four minutes without ever using full speed.
        expect(run.solved).toBeGreaterThanOrEqual(mode === 'flott' ? 18 : 16);
      }
  });

  it('never puts an obstacle between a new task and its plates', () => {
    const { run } = start('flott', 4);
    let checked = 0;
    for (let n = 0; n < 60 * 120; n++) {
      run.hearts = 3;
      run.safe = 1;
      run.step();
      if (run.events.splice(0).some(e => e.is === 'task')) {
        checked++;
        expect(run.clearAhead()).toBe(true);
        expect((run.gate!.z - run.dist) / run.pace).toBeGreaterThan(3.2);
      }
    }
    expect(checked).toBeGreaterThan(5);
  });

  it('ends after as many mistakes as there are hearts', () => {
    const { run, trainer } = start('flott', 2);
    const events = play(run, () => false, 60 * 300);
    expect(run.over).toBe(true);
    expect(events.filter(e => e.is === 'wrong')).toHaveLength(3);
    expect(events.at(-1)).toEqual({ is: 'over' });
    expect(trainer.missed.size).toBeGreaterThan(0);
  });

  it('gives a heart back for five right answers in a row', () => {
    const { run } = start('flott', 3);
    const events = play(run, n => n !== 0, 60 * 200);
    expect(events.some(e => e.is === 'heart')).toBe(true);
    expect(run.hearts).toBe(3);
  });

  it('lets full speed shorten the wait', () => {
    const wait = (boost: boolean): number => {
      const { run } = start('flott', 3);
      until(run, () => run.gate !== null);
      if (boost) run.up();
      expect(run.gate!.boost).toBe(boost);
      expect(run.y).toBe(0);
      const t = run.time;
      until(run, () => run.gate === null);
      return run.time - t;
    };
    expect(wait(true)).toBeLessThan(wait(false) * 0.6);
  });

  it('uses the lid once', () => {
    const { run } = start('flott', 3);
    run.shield = true;
    for (let n = 0; n < 60 * 60 && run.shield; n++) run.step();
    expect(run.shield).toBe(false);
    expect(run.hearts).toBe(3);
  });

  describe('cakes', () => {
    /** Only one cake, right ahead in the middle lane. */
    function cake(ramp: boolean): Run {
      const { run } = start('flott', 3);
      run.items = [
        {
          kind: 'cake',
          z: run.dist + 6,
          lane: 0,
          y: 0,
          look: 0,
          gone: false,
          len: 20,
          ramp
        }
      ];
      return run;
    }
    const roll = (run: Run, secs: number): void => {
      for (let n = 0; n < secs * 60; n++) run.step();
    };

    it('are climbed over a board and left again at the end', () => {
      const run = cake(true);
      roll(run, 1);
      expect(run.y).toBe(CAKE);
      roll(run, 2);
      expect(run.y).toBe(0);
      expect(run.hearts).toBe(3);
    });

    it('can be reached with a jump', () => {
      const run = cake(false);
      roll(run, 0.28);
      run.up();
      roll(run, 0.8);
      expect(run.y).toBe(CAKE);
      expect(run.hearts).toBe(3);
    });

    it('hurt once when hit in front', () => {
      const run = cake(false);
      roll(run, 3);
      expect(run.hearts).toBe(2);
    });

    it('are a wall from the side', () => {
      const run = cake(false);
      run.steer(1);
      roll(run, 1);
      run.steer(-1);
      expect(run.lane).toBe(1);
      expect(run.hearts).toBe(3);
      expect(run.events.some(e => e.is === 'bonk')).toBe(true);
    });
  });
});
