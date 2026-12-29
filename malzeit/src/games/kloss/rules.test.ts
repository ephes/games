import { describe, expect, it } from 'vitest';
import { type Facts, grade, Trainer } from '../../core/tasks.ts';
import {
  CAKE,
  type Event,
  GROW,
  hurts,
  type Item,
  type Lane,
  type Mode,
  RAMP,
  Run,
  TABLES
} from './sim.ts';
import { buy, readProgress } from './progress.ts';
import { SKINS } from './skins.ts';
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
      i => !i.gone && i.z > run.dist && /block|low|high|apple/.test(i.kind)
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
        /block|apple/.test(at(l)?.kind ?? '') || (wall(l) && !ramp(l))
          ? 99
          : (at(l) ? 0.5 : 0) + Math.abs(l - run.lane);
      plan = ([-1, 0, 1] as Lane[]).sort((a, b) => cost(a) - cost(b))[0]!;
      const here = at(run.lane);
      const secs = (z - run.dist) / run.speed;
      // A wall in all lanes: over it, which only works at midnight.
      if (row.length === 3 && row.every(i => i.kind === 'block')) {
        plan = run.lane;
        if (secs < 0.5 && run.y === 0) run.up();
      } else if (here && plan === run.lane) {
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
        expect(run.solved).toBeGreaterThanOrEqual(12);
        // Far enough for every twist.
        expect(run.stage).toBeGreaterThanOrEqual(3);
      }
  });

  it('lets the peas lead over a row that has to be jumped', () => {
    let rows = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const { run } = start('gemuetlich', seed);
      run.table = TABLES[3]!;
      run.solved = 5;
      for (let n = 0; n < 10; n++) {
        until(run, () => run.gate !== null);
        run.size = 0;
        for (const { z, kind } of run.items) {
          if (kind !== 'low') continue;
          const row = run.items.filter(i => i.z === z);
          if (row.filter(i => i.kind === 'low').length < 3) continue;
          rows++;
          for (const pea of row.filter(i => i.kind === 'pea'))
            expect(pea.y).toBeGreaterThan(1);
        }
        until(run, () => run.gate === null);
        run.hearts = 5;
      }
    }
    expect(rows).toBeGreaterThan(20);
  });

  it('can be passed on the mixed tables too', () => {
    const twists = new Set<string>();
    for (const mode of ['gemuetlich', 'flott'] as const)
      for (let seed = 31; seed <= 40; seed++) {
        const { run } = start(mode, seed);
        let hits = 0;
        for (let n = 0; n < 60 && run.stage < 7; n++) {
          hits += play(run, () => true, 600).filter(e => e.is === 'hit').length;
          if (run.stage > 3) twists.add(run.table.twists.join());
        }
        expect(hits, `${mode} ${seed}`).toBe(0);
        expect(run.stage).toBeGreaterThan(5);
      }
    expect([...twists].sort()).toEqual([
      'apples,lake',
      'moon,apples',
      'moon,lake'
    ]);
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

  it('gives a heart back for every right answer when it is cosy', () => {
    const { run } = start('gemuetlich', 3);
    until(run, () => run.gate !== null);
    run.hearts = 2;
    run.take((run.gate!.answers.indexOf(run.gate!.task.result) - 1) as Lane);
    until(run, () => run.gate === null);
    expect(run.hearts).toBe(3);
  });

  it('lets full speed shorten the wait', () => {
    const wait = (boost: boolean): number => {
      const { run } = start('flott', 3);
      until(run, () => run.gate !== null);
      if (boost) run.take(run.lane);
      expect(run.gate!.boost).toBe(boost);
      expect(run.y).toBe(0);
      const t = run.time;
      until(run, () => run.gate === null);
      return run.time - t;
    };
    expect(wait(true)).toBeLessThan(wait(false) * 0.6);
  });

  it('only jumps when up is pressed, also after a change of lanes', () => {
    const { run } = start('gemuetlich', 6);
    until(run, () => run.gate !== null);
    const g = run.gate!;
    for (const by of [0, 1, -1, -1] as const) {
      if (by) run.steer(by);
      const { lane } = run;
      run.up();
      expect(run.vy).toBeGreaterThan(0);
      until(run, () => run.y > 0);
      until(run, () => run.y === 0);
      expect(g.boost).toBe(false);
      expect(run.lane).toBe(lane);
      expect(run.gate).toBe(g);
    }
    expect(run.events.some(e => e.is === 'boost')).toBe(false);
  });

  it('hangs peas on the way to the plates that only a jump can reach', () => {
    // At noon and at midnight, when a jump goes higher.
    for (const stage of [0, 3])
      for (const jumps of [false, true]) {
        const { run } = start('gemuetlich', 8);
        run.stage = stage;
        run.table = TABLES[stage]!;
        run.items = [];
        run['ask']();
        const above = run.items.filter(
          i => i.kind === 'pea' && i.y > 1 && i.z < run.gate!.z
        );
        const [first] = above;
        run.items = above.filter(i => i.z < first!.z + run.pace * 0.4);
        expect(run.items).toHaveLength(9);
        const middle = first!.z + run.pace * 0.16;
        // It takes half a jump to get to the top.
        const early = (run.peak / 9.2) * 2;
        until(run, () => (middle - run.dist) / run.speed <= early);
        if (jumps) run.up();
        const had = run.peas;
        until(run, () => run.dist > middle + run.pace * 0.4);
        expect(run.peas - had).toBe(jumps ? 3 : 0);
      }
  });

  it('gives time before the first obstacle, but an early task', () => {
    for (const mode of ['gemuetlich', 'flott'] as const)
      for (let seed = 1; seed <= 20; seed++) {
        const { run } = start(mode, seed);
        const first = Math.min(...run.items.filter(hurts).map(i => i.z));
        expect(first / run.pace).toBeGreaterThan(3);
        until(run, () => run.gate !== null);
        expect(run.time).toBeLessThan(5.5);
      }
  });

  it('hangs them on every way, however short', () => {
    for (const mode of ['gemuetlich', 'flott'] as const)
      for (let seed = 1; seed <= 20; seed++) {
        // A fact that is known by heart gets the least time.
        const task = { a: 2, b: 5, result: 10, key: '2x5' };
        const teacher = {
          next: () => task,
          answer: () => true,
          thinkTime: () => 4.2
        };
        const run = new Run(mode, teacher, seeded(seed));
        run.stage = seed % 5;
        run.items = [];
        run['ask']();
        const high = run.items.filter(
          i => i.kind === 'pea' && i.y > 1 && i.z < run.gate!.z
        );
        expect(high.length).toBeGreaterThanOrEqual(9);
      }
  });

  it('fills the way to the plates alike in all lanes', () => {
    const { run } = start('gemuetlich', 8);
    for (let n = 0; n < 12; n++) {
      until(run, () => run.gate !== null);
      const { z } = run.gate!;
      const way = run.items.filter(
        i => /bar|puff|gummy|pea/.test(i.kind) && i.z > run.dist + 5 && i.z < z
      );
      const lanes = ([-1, 0, 1] as Lane[]).map(l =>
        way.filter(i => i.kind !== 'bar' && i.lane === l).map(i => i.z)
      );
      expect(way.length).toBeGreaterThan(5);
      expect(lanes[0]).toEqual(lanes[1]);
      expect(lanes[2]).toEqual(lanes[1]);
      until(run, () => run.gate === null);
      run.hearts = 5;
    }
  });

  it('goes straight to a plate that is tapped', () => {
    const { run, trainer } = start('gemuetlich', 6);
    expect(run.take(1)).toBe(false);
    until(run, () => run.gate !== null);
    const { answers, task } = run.gate!;
    expect(run.take((answers.indexOf(task.result) - 1) as Lane)).toBe(true);
    expect(run.gate!.boost).toBe(true);
    until(run, () => run.gate === null);
    expect(trainer.right).toBe(1);
  });

  describe('growing', () => {
    /** Rolls until plate number `n` lies right ahead, all right so far. */
    function before(n: number, seed = 5): Run {
      const { run } = start('gemuetlich', seed);
      for (let i = 1; ; i++) {
        until(run, () => run.gate !== null);
        if (i === n) return run;
        choose(run, true);
        until(run, () => run.gate === null);
      }
    }
    function choose(run: Run, right: boolean): void {
      const good = run.gate!.answers.indexOf(run.gate!.task.result);
      const lane = (right ? good : (good + 1) % 3) - 1;
      while (run.lane !== lane) run.steer(lane > run.lane ? 1 : -1);
    }

    it('makes a giant with the third right answer', () => {
      const run = before(GROW);
      expect(run.size).toBe(2);
      expect(run.giant).toBe(false);
      // What waits behind the plates can be seen before.
      expect(run.items.some(i => i.kind === 'torte')).toBe(true);
      choose(run, true);
      until(run, () => run.gate === null);
      expect(run.giant).toBe(true);
    });

    it('lets the giant roll everything over, up to the next table', () => {
      for (let seed = 1; seed <= 10; seed++) {
        const run = before(GROW, seed);
        choose(run, true);
        until(run, () => run.giant);
        run.safe = 0;
        run.events = [];
        const { hearts, time } = run;
        const { peas } = run;
        while (run.giant) run.step();
        expect(run.hearts).toBe(hearts);
        expect(run.events.some(e => e.is === 'hit')).toBe(false);
        expect(run.smashed).toBeGreaterThan(25);
        const got = run.pots === run.potsOf ? 10 : 0;
        expect(run.peas).toBe(peas + run.smashed + 3 * run.pots + got);
        expect(run.stage).toBe(1);
        expect(run.size).toBe(0);
        // Long enough to enjoy, short enough to calculate on.
        expect(run.time - time).toBeGreaterThan(4);
        expect(run.time - time).toBeLessThan(9);
      }
    });

    /** Becomes a giant and steers it with `lead`, up to the next table. */
    function hunt(seed: number, lead: (run: Run) => void): Event[] {
      const run = before(GROW, seed);
      choose(run, true);
      until(run, () => run.giant);
      run.shield = false;
      run.events = [];
      while (run.giant) {
        lead(run);
        run.step();
      }
      return run.events.concat([]);
    }
    const toPot = (run: Run): void => {
      const pot = run.items.find(
        i => i.kind === 'pot' && !i.gone && i.z > run.dist
      );
      if (pot && pot.lane !== run.lane) run.steer(pot.lane > run.lane ? 1 : -1);
    };

    it('lets a giant that aims catch every golden pot', () => {
      for (let seed = 1; seed <= 10; seed++) {
        const events = hunt(seed, toPot);
        const stage = events.find(e => e.is === 'stage')!;
        expect(stage.of).toBeGreaterThanOrEqual(6);
        expect(stage.got, `seed ${seed}`).toBe(stage.of);
      }
    });

    it('leaves pots standing for a giant that never steers', () => {
      for (let seed = 1; seed <= 10; seed++) {
        const events = hunt(seed, () => {});
        const stage = events.find(e => e.is === 'stage')!;
        expect(stage.got).toBeLessThan(stage.of);
      }
    });

    it('lets a giant stomp dishes, but no pots', () => {
      const run = before(GROW);
      choose(run, true);
      until(run, () => run.giant);
      run.events = [];
      run.up();
      const { pots } = run;
      while (!run.events.some(e => e.is === 'stomp')) run.step();
      expect(run.smashed).toBeGreaterThan(0);
      expect(run.pots - pots).toBeLessThanOrEqual(1);
      expect(run.giant).toBe(true);
    });

    it('starts every table faster, with something new', () => {
      const { run } = start('gemuetlich', 7);
      let { pace } = run;
      const looks = [run.table.look];
      for (let n = 1; n <= 8; n++) {
        until(run, () => {
          if (run.gate)
            run.take(
              (run.gate.answers.indexOf(run.gate.task.result) - 1) as Lane
            );
          return run.stage === n;
        });
        expect(run.pace).toBeGreaterThan(pace);
        // Time to read what is new, and a hint for the first row after that.
        const first = Math.min(...run.items.filter(hurts).map(i => i.z));
        expect((first - run.dist) / run.pace).toBeGreaterThan(4);
        if (run.has('moon'))
          expect(run.items.some(i => i.kind === 'high')).toBe(false);
        if (n < 4) {
          expect(run.pace - pace).toBeGreaterThan(0.8);
          expect(run.table).toBe(TABLES[n]);
        } else expect(run.table.twists).toHaveLength(2);
        expect(run.table.look).not.toBe(looks.at(-1));
        looks.push(run.table.look);
        ({ pace } = run);
      }
    });

    it('does not repeat the order of the pieces from run to run', () => {
      const orders = new Set<string>();
      for (let seed = 1; seed <= 12; seed++) {
        const { run } = start('gemuetlich', seed);
        let order = '';
        until(run, () => {
          if (run.gate)
            run.take(
              (run.gate.answers.indexOf(run.gate.task.result) - 1) as Lane
            );
          for (const e of run.events.splice(0))
            if (e.is === 'right')
              order += run.items.some(i => i.kind === 'jelly' && i.z > run.dist)
                ? 'L'
                : 'B';
          return run.stage === 1;
        });
        orders.add(order.slice(0, 2));
      }
      expect(orders.size).toBeGreaterThan(1);
    });

    it('keeps its size after a mistake and puts the feast off', () => {
      const run = before(GROW);
      choose(run, false);
      until(run, () => run.gate === null);
      expect(run.giant).toBe(false);
      expect(run.size).toBe(2);
      expect(run.items.some(i => /tower|torte/.test(i.kind))).toBe(false);
      until(run, () => run.gate !== null);
      expect(run.items.some(i => i.kind === 'torte')).toBe(true);
    });
  });

  describe('things on the table', () => {
    /** An empty table with only these things, ahead in metres. */
    function lay(
      stage: number,
      ...things: [kind: Item['kind'], ahead: number, lane: Lane, len?: number][]
    ): Run {
      const { run } = start('gemuetlich', 3);
      run.table = TABLES[stage]!;
      run.items = things.map(([kind, ahead, lane, len = 0]) => ({
        kind,
        z: run.dist + ahead,
        lane,
        y: 0,
        look: 0,
        gone: false,
        len,
        ramp: false
      }));
      return run;
    }
    const roll = (run: Run, secs: number): Event[] => {
      for (let n = 0; n < secs * 60; n++) run.step();
      return run.events.splice(0);
    };
    const kinds = (events: Event[]): string[] => events.map(e => e.is);

    it('a magnet brings the peas of all lanes', () => {
      const peas = (magnet: boolean): number => {
        const run = lay(0, ['pea', 9, -1], ['pea', 10, 0], ['pea', 11, 1]);
        if (magnet) run.items.push({ ...run.items[1]!, kind: 'magnet', z: 4 });
        roll(run, 1.5);
        return run.peas;
      };
      expect(peas(false)).toBe(1);
      expect(peas(true)).toBe(3);
    });

    it('a lid takes one bump', () => {
      const run = lay(0, ['block', 5, 0], ['block', 30, 0]);
      run.shield = true;
      roll(run, 1);
      expect(run.shield).toBe(false);
      expect(run.hearts).toBe(5);
      roll(run, 3);
      expect(run.hearts).toBe(4);
    });

    it('a magnet wears off', () => {
      const run = lay(0, ['magnet', 3, 0]);
      roll(run, 1);
      expect(run.magnet).toBeGreaterThan(7);
      run.items = [];
      run.gate = null;
      roll(run, 0.1);
      const { magnet } = run;
      roll(run, 1);
      expect(run.magnet).toBeCloseTo(magnet - 1);
    });

    it('pays more for full speed and for a row of right answers', () => {
      const pay = (boost: boolean): number[] => {
        const { run } = start('gemuetlich', 9);
        const got: number[] = [];
        while (got.length < 2) {
          until(run, () => run.gate !== null);
          const { answers, task } = run.gate!;
          const lane = (answers.indexOf(task.result) - 1) as Lane;
          run.items = [];
          run.lane = lane;
          if (boost) run.take(lane);
          const { peas } = run;
          until(run, () => run.gate === null);
          got.push(run.peas - peas);
        }
        return got;
      };
      expect(pay(false)).toEqual([6, 7]);
      expect(pay(true)).toEqual([9, 10]);
    });

    it('an apple hurts, unless somebody jumps', () => {
      const hit = lay(1, ['apple', 9, 0]);
      expect(kinds(roll(hit, 1.2))).toContain('hit');
      const over = lay(1, ['apple', 9, 0]);
      roll(over, 0.55);
      over.up();
      expect(kinds(roll(over, 0.6))).not.toContain('hit');
    });

    it('cocoa does not hurt; it is slow and spoils the prize', () => {
      const cross = (keks: Lane): Run => {
        const run = lay(2, ['lake', 5, 0, 20], ['keks', 4, keks, 22]);
        return run;
      };
      const dry = cross(0);
      const wet = cross(1);
      const dryEvents = kinds(roll(dry, 2.8));
      const wetEvents = kinds(roll(wet, 1.5));
      expect(dryEvents).toContain('dry');
      expect(dryEvents).not.toContain('splash');
      expect(wetEvents.filter(e => e === 'splash')).toHaveLength(1);
      expect(wet.speed).toBeLessThan(wet.pace * 0.7);
      expect(wet.hearts).toBe(5);
      wet.steer(1);
      wet.step();
      expect(wet.wet).toBe(false);
      expect(kinds(roll(wet, 3))).not.toContain('dry');
    });

    it('a leap goes over cups at midnight only', () => {
      for (const [stage, hurt] of [
        [0, true],
        [3, false]
      ] as const) {
        const run = lay(stage, ['block', 9, 0]);
        roll(run, 0.4);
        run.up();
        expect(kinds(roll(run, 1)).includes('hit')).toBe(hurt);
      }
    });

    it('a heart lies behind the right plate after a mistake', () => {
      const { run } = start('gemuetlich', 4);
      until(run, () => run.gate !== null);
      const good = run.gate!.answers.indexOf(run.gate!.task.result);
      run.take((((good + 1) % 3) - 1) as Lane);
      until(run, () => run.gate === null);
      expect(run.hearts).toBe(4);
      const heart = run.items.find(i => i.kind === 'heart')!;
      expect(heart.lane).toBe(good - 1);
      // Nothing to bump into before it, or right behind it.
      const next = Math.min(...run.items.filter(hurts).map(i => i.z));
      expect(next - heart.z).toBeGreaterThan(run.pace * 0.9);
      while (run.lane !== heart.lane && run.lesson <= 0) run.step();
      until(run, () => run.lesson <= 0);
      while (run.lane !== heart.lane) run.steer(heart.lane > run.lane ? 1 : -1);
      until(run, () => run.dist > heart.z + 1);
      expect(run.hearts).toBe(5);
    });
  });

  it('carries over the towers with a jelly', () => {
    for (const mode of ['gemuetlich', 'flott'] as const)
      for (let seed = 1; seed <= 20; seed++) {
        const { run } = start(mode, seed);
        until(run, () => run.items.some(i => i.kind === 'tower'));
        const tower = run.items.find(i => i.kind === 'tower')!;
        const jelly = run.items.find(i => i.kind === 'jelly')!;
        until(run, () => run.gate === null && run.dist > jelly.z - 6);
        while (run.lane !== jelly.lane)
          run.steer(jelly.lane > run.lane ? 1 : -1);
        // Also somebody who jumps in front of it.
        if (seed % 2) run.up();
        const { hearts } = run;
        until(run, () => run.dist > jelly.z);
        run.safe = 0;
        while (run.dist < tower.z + 1) run.step();
        expect(run.hearts, `${mode} ${seed}`).toBe(hearts);
      }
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

  describe('what is saved', () => {
    const FRESH = {
      peas: 0,
      owned: ['kartoffel'],
      skin: 'kartoffel',
      best: { gemuetlich: 0, flott: 0 },
      mode: 'gemuetlich'
    };

    it('starts with the first dumpling', () => {
      expect(readProgress({})).toEqual(FRESH);
    });

    it('keeps what an earlier version has stored', () => {
      const old = {
        peas: 321,
        owned: ['kartoffel', 'semmel', 'germ'],
        skin: 'germ',
        best: { gemuetlich: 1540, flott: 220 },
        mode: 'flott'
      };
      expect(readProgress(structuredClone(old))).toEqual(old);
    });

    it('repairs whatever is damaged', () => {
      expect(
        readProgress({
          peas: -4,
          owned: 'gold',
          skin: 'gold',
          best: null,
          mode: 7
        })
      ).toEqual(FRESH);
      expect(
        readProgress({
          peas: NaN,
          owned: ['gold', 'gold', 'nope', 3],
          skin: 'nope',
          best: { gemuetlich: '9', flott: 12.7 }
        })
      ).toEqual({
        ...FRESH,
        owned: ['kartoffel', 'gold'],
        best: { gemuetlich: 0, flott: 12 }
      });
    });

    it('sells a dumpling once, and only for enough peas', () => {
      const semmel = SKINS[1]!;
      const p = readProgress({ peas: semmel.price - 1 });
      buy(p, semmel);
      expect(p.owned).toEqual(['kartoffel']);
      p.peas = semmel.price + 5;
      buy(p, semmel);
      expect(p).toMatchObject({ peas: 5, skin: 'semmel' });
      expect(p.owned).toEqual(['kartoffel', 'semmel']);
      p.peas = 500;
      buy(p, semmel);
      expect(p.peas).toBe(500);
      expect(p.owned).toHaveLength(2);
    });
  });
});
