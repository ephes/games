import { describe, expect, it } from 'vitest';
import { type Facts, grade, Trainer } from '../src/core/tasks.ts';
import { Exam, LOOK, SECONDS, Sprint } from '../src/games/eieruhr/quiz.ts';
import { seeded } from './seeded.ts';

function trainer(facts: Facts = {}): Trainer {
  return new Trainer(
    () => ({ rows: [3, 7], upTo: 10 }),
    () => facts,
    (k, r, o) => void grade(facts, k, r, o),
    seeded(5)
  );
}

describe('100 seconds', () => {
  it('ends after exactly the given time', () => {
    const s = new Sprint(trainer());
    let secs = 0;
    while (!s.done && secs < 200) {
      s.step(0.1);
      secs += 0.1;
      if (Math.round(secs * 10) % 20 === 0) s.answer(s.task.result);
    }
    expect(secs).toBeCloseTo(SECONDS, 0);
    expect(s.right).toBeGreaterThanOrEqual(49);
    expect(s.wrong).toBe(0);
    expect(s.answer(s.task.result)).toBeNull();
  });

  it('stops the clock while the solution is shown', () => {
    const facts: Facts = {};
    const s = new Sprint(trainer(facts));
    s.step(1);
    const { task } = s;
    expect(s.answer(task.result + 1)).toBe(false);
    expect(facts[task.key]).toMatchObject({ right: 0, wrong: 1 });
    // Nothing typed in between counts.
    expect(s.answer(task.result)).toBeNull();
    for (let t = 0; t < LOOK - 0.15; t += 0.1) s.step(0.1);
    expect(s.left).toBeCloseTo(SECONDS - 1);
    expect(s.task).toBe(task);
    s.step(0.2);
    expect(s.look).toBe(0);
    expect(s.task).not.toBe(task);
  });
});

describe('table exam', () => {
  it('asks every task of the table once', () => {
    const e = new Exam(7, 12, trainer(), seeded(2));
    const seen = new Set<number>();
    while (!e.done) {
      expect(e.task.b).toBe(7);
      seen.add(e.task.a);
      e.answer(e.task.result);
    }
    expect(seen.size).toBe(12);
    expect(e.right).toBe(12);
    expect(e.solved).toBe(12);
    expect(e.seal).toBe(3);
  });

  it('asks missed tasks again until they are right', () => {
    const e = new Exam(3, 10, trainer(), seeded(2));
    const first = e.task;
    e.answer(0);
    e.step(LOOK);
    expect(e.solved).toBe(0);
    let last = first;
    while (!e.done) {
      last = e.task;
      e.answer(last.result);
    }
    expect(last).toBe(first);
    expect(e.right).toBe(10);
    expect(e.seal).toBe(2);
  });
});
