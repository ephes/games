import { describe, expect, it } from 'vitest';
import {
  choices,
  factKey,
  type Facts,
  grade,
  pool,
  type Practice,
  rowLevel,
  type Task,
  Trainer
} from '../src/core/tasks.ts';
import { seeded } from './seeded.ts';

const make = (p: Practice, facts: Facts = {}, seed = 1) =>
  new Trainer(
    () => p,
    () => facts,
    (k, r, o) => void grade(facts, k, r, o),
    seeded(seed)
  );

describe('which tasks are asked', () => {
  it('stays inside the chosen tables', () => {
    const t = make({ rows: [7], upTo: 12 });
    for (let i = 0; i < 300; i++) {
      const q = t.next();
      expect(q.b).toBe(7);
      expect(q.a).toBeLessThanOrEqual(12);
      expect(q.result).toBe(q.a * q.b);
      t.answer(q, q.result);
    }
  });

  it('does not ask 11 · 7 when factors end at 10', () => {
    const t = make({ rows: [7, 11], upTo: 10 });
    for (let i = 0; i < 300; i++) {
      const q = t.next();
      if (q.key === '7x11') expect([q.a, q.b]).toEqual([7, 11]);
      expect(q.a).toBeLessThanOrEqual(10);
    }
  });

  it('asks every task of a new table sooner or later', () => {
    const t = make({ rows: [3, 8], upTo: 10 });
    const seen = new Set<string>();
    for (let i = 0; i < 250; i++) {
      const q = t.next();
      seen.add(q.key);
      t.answer(q, q.result);
    }
    expect(seen.size).toBe(pool({ rows: [3, 8], upTo: 10 }).length);
  });

  it('never repeats a task at once and brings a missed one back soon', () => {
    for (let seed = 0; seed < 40; seed++) {
      const t = make({ rows: [4, 6], upTo: 10 }, {}, seed);
      const first = t.next();
      t.answer(first, first.result + 1);
      const later = [1, 2, 3, 4, 5].map(() => {
        const q = t.next();
        t.answer(q, q.result);
        return q.key;
      });
      expect(later.slice(0, 2)).not.toContain(first.key);
      expect(later).toContain(first.key);
    }
  });

  it('forgets a missed task when its table is not chosen any more', () => {
    const p: Practice = { rows: [12], upTo: 12 };
    const t = make(p);
    const first = t.next();
    t.answer(first, first.result + 1);
    Object.assign(p, { rows: [2], upTo: 10 });
    for (let i = 0; i < 8; i++) expect(t.next().b).toBe(2);
  });

  it('asks wobbly tasks more often than known ones', () => {
    const facts: Facts = {};
    for (const k of pool({ rows: [6], upTo: 10 }))
      facts[k] = { box: 4, right: 9, wrong: 0 };
    facts['6x7'] = { box: 1, right: 0, wrong: 3 };
    const t = new Trainer(
      () => ({ rows: [6], upTo: 10 }),
      () => facts,
      () => {},
      seeded(3)
    );
    let hits = 0;
    for (let i = 0; i < 400; i++) if (t.next().key === '6x7') hits++;
    expect(hits).toBeGreaterThan(65);
  });
});

describe('what counts as known', () => {
  it('needs several right answers, and typing for the last step', () => {
    const f: Facts = {};
    for (let i = 0; i < 9; i++) grade(f, '6x7', true);
    expect(f['6x7']!.box).toBe(4);
    grade(f, '6x7', true, { typed: true, ms: 2000 });
    expect(f['6x7']!.box).toBe(5);
  });

  it('lets slow answers count, but not as known', () => {
    const f: Facts = {};
    for (let i = 0; i < 9; i++) grade(f, '6x7', true, { ms: 20000 });
    expect(f['6x7']!.box).toBe(3);
    f['6x8'] = { box: 5, right: 9, wrong: 0 };
    grade(f, '6x8', true, { ms: 20000 });
    expect(f['6x8']!.box).toBe(5);
  });

  it('drops back after a mistake, but not to unseen', () => {
    const f: Facts = { '6x7': { box: 5, right: 9, wrong: 0 } };
    grade(f, '6x7', false);
    expect(f['6x7']).toEqual({ box: 2, right: 9, wrong: 1 });
    grade(f, '6x7', false);
    grade(f, '6x7', false);
    expect(f['6x7']!.box).toBe(1);
  });

  it('measures a table', () => {
    const f: Facts = {};
    expect(rowLevel(f, 3, 10)).toBe(0);
    for (let i = 1; i <= 10; i++)
      f[factKey(3, i)] = { box: 4, right: 4, wrong: 0 };
    expect(rowLevel(f, 3, 10)).toBe(1);
  });
});

describe('answers to choose from', () => {
  it('are different, positive, and contain the right one', () => {
    const rnd = seeded(5);
    for (let a = 1; a <= 12; a++)
      for (let b = 1; b <= 12; b++)
        for (const n of [2, 3, 4]) {
          const t: Task = { a, b, result: a * b, key: factKey(a, b) };
          const c = choices(t, n, rnd);
          expect(c).toHaveLength(n);
          expect(new Set(c).size).toBe(n);
          expect(c.filter(v => v === a * b)).toHaveLength(1);
          expect(Math.min(...c)).toBeGreaterThan(0);
        }
  });

  it('are never so far off that they give the right one away', () => {
    const rnd = seeded(6);
    for (let a = 1; a <= 12; a++)
      for (let b = 1; b <= 12; b++)
        for (let i = 0; i < 20; i++) {
          const result = a * b;
          const t: Task = { a, b, result, key: factKey(a, b) };
          for (const v of choices(t, 4, rnd))
            expect(Math.abs(v - result)).toBeLessThanOrEqual(
              Math.max(a, b, 4, result / 2)
            );
        }
  });

  it('puts the right one everywhere', () => {
    const rnd = seeded(8);
    const at = [0, 0, 0];
    const t: Task = { a: 6, b: 7, result: 42, key: '6x7' };
    for (let i = 0; i < 300; i++) at[choices(t, 3, rnd).indexOf(42)]!++;
    expect(Math.min(...at)).toBeGreaterThan(70);
  });
});
