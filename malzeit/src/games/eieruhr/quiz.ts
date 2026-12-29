import {
  type AnswerOptions,
  factKey,
  type Rnd,
  shuffle,
  type Task
} from '../../core/tasks.ts';

/**
 * The rules of "Eieruhr": typing results, either as many as possible in 100
 * seconds or, without a clock, one whole table for a certificate.
 */

export const SECONDS = 100;
/** How long a missed result stays on screen. The clock waits meanwhile. */
export const LOOK = 2.4;

export interface Teacher {
  next(): Task;
  answer(t: Task, value: number, o: AnswerOptions): boolean;
}

export type Seal = 0 | 1 | 2 | 3;

abstract class Quiz {
  task!: Task;
  right = 0;
  wrong = 0;
  done = false;
  /** Seconds the solution is still shown; no answer counts until then. */
  look = 0;
  /** The last wrong answer. */
  given = 0;
  protected since = 0;
  protected teacher: Teacher;

  constructor(teacher: Teacher) {
    this.teacher = teacher;
  }
  protected abstract advance(right: boolean): void;

  /** Returns whether it was right, or null if no answer is wanted now. */
  answer(value: number): boolean | null {
    if (this.done || this.look > 0) return null;
    const ok = this.teacher.answer(this.task, value, {
      ms: this.since * 1000,
      typed: true
    });
    if (ok) {
      this.right++;
      this.advance(true);
    } else {
      this.wrong++;
      this.given = value;
      this.look = LOOK;
    }
    return ok;
  }

  step(dt: number): void {
    if (this.done) return;
    if (this.look > 0) {
      this.look = Math.max(0, this.look - dt);
      if (this.look === 0) this.advance(false);
      return;
    }
    this.since += dt;
  }
}

export class Sprint extends Quiz {
  left = SECONDS;
  /** Seconds the clock still stands, while answers go on counting. */
  private rest = 0;

  constructor(teacher: Teacher) {
    super(teacher);
    this.advance();
  }
  /** Whoever looks up at something new shall lose no time. */
  hold(secs: number): void {
    this.rest = secs;
  }
  get held(): boolean {
    return this.rest > 0;
  }
  protected advance(): void {
    this.task = this.teacher.next();
    this.since = 0;
  }
  override step(dt: number): void {
    const waits = this.look > 0;
    super.step(dt);
    if (this.done || waits) return;
    if (this.rest > 0) {
      this.rest -= dt;
      return;
    }
    this.left = Math.max(0, this.left - dt);
    if (this.left === 0) this.done = true;
  }
}

/** Every task of one table once; what was missed comes again at the end. */
export class Exam extends Quiz {
  readonly row: number;
  readonly total: number;
  private queue: Task[];

  constructor(row: number, upTo: number, teacher: Teacher, rnd?: Rnd) {
    super(teacher);
    this.row = row;
    this.total = upTo;
    this.queue = shuffle(
      Array.from({ length: upTo }, (_, i) => ({
        a: i + 1,
        b: row,
        result: (i + 1) * row,
        key: factKey(i + 1, row)
      })),
      rnd ?? Math.random
    );
    this.task = this.queue[0]!;
  }
  protected advance(right: boolean): void {
    const t = this.queue.shift()!;
    if (!right) this.queue.push(t);
    this.since = 0;
    if (this.queue.length) this.task = this.queue[0]!;
    else this.done = true;
  }
  /** Solved so far, 0 to `total`. */
  get solved(): number {
    return this.total - this.queue.length;
  }
  get seal(): Seal {
    return this.wrong === 0 ? 3 : this.wrong <= 2 ? 2 : 1;
  }
}
