/**
 * The multiplication tasks behind all games: which task comes next, which
 * wrong answers stand beside the right one, and what the child knows by now.
 */

export type Rnd = () => number;

export interface Fact {
  /** 0 unseen, 1 wobbly ... 4 known, 5 known by heart (typed quickly). */
  box: number;
  right: number;
  wrong: number;
}
export type Facts = Record<string, Fact>;

export interface Task {
  a: number;
  b: number;
  result: number;
  key: string;
}

export interface Practice {
  /** Chosen tables, 1 to 12. */
  rows: number[];
  /** Second factor goes up to 10 or 12. */
  upTo: 10 | 12;
}

export interface AnswerOptions {
  /** Time to answer in milliseconds, if the game can tell. */
  ms?: number;
  /** Typed answers cannot be guessed and count for more. */
  typed?: boolean;
}

export const MAX_BOX = 5;
const QUICK_MS = 5000;
/** Wobbly tasks return most often, known ones only now and then. */
const WEIGHT = [3, 8, 5, 2.5, 1, 0.5];

/** 3 · 7 and 7 · 3 are the same fact. */
export const factKey = (a: number, b: number): string =>
  `${Math.min(a, b)}x${Math.max(a, b)}`;

export const boxOf = (facts: Facts, a: number, b: number): number =>
  facts[factKey(a, b)]?.box ?? 0;

/** All facts of the chosen tables, each once. */
export function pool(p: Practice): string[] {
  const keys = new Set<string>();
  for (const r of p.rows)
    for (let f = 1; f <= p.upTo; f++) keys.add(factKey(r, f));
  return [...keys];
}

/** How well a table sits, from 0 to 1. */
export function rowLevel(facts: Facts, row: number, upTo: number): number {
  let sum = 0;
  for (let f = 1; f <= upTo; f++) sum += Math.min(4, boxOf(facts, row, f));
  return sum / (4 * upTo);
}

/** Returns the changed fact; `facts` itself is updated too. */
export function grade(
  facts: Facts,
  key: string,
  right: boolean,
  { ms, typed = false }: AnswerOptions = {}
): Fact {
  const old = facts[key] ?? { box: 0, right: 0, wrong: 0 };
  let box = old.box;
  if (!right) box = Math.max(1, Math.min(box, 3) - 1);
  else {
    const quick = ms === undefined || ms <= QUICK_MS;
    // Slow but right is fine, it just does not count as known yet.
    const cap = !quick ? 3 : typed ? MAX_BOX : 4;
    if (box < cap) box = old.box === 0 ? 2 : box + 1;
  }
  const now = {
    box,
    right: old.right + (right ? 1 : 0),
    wrong: old.wrong + (right ? 0 : 1)
  };
  facts[key] = now;
  return now;
}

function pick<T>(items: T[], weight: (t: T) => number, rnd: Rnd): T {
  let sum = 0;
  for (const i of items) sum += weight(i);
  let at = rnd() * sum;
  for (const i of items) if ((at -= weight(i)) < 0) return i;
  return items[items.length - 1]!;
}

export function shuffle<T>(items: T[], rnd: Rnd): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return items;
}

/**
 * `n` different answers in random order, one of them right. The wrong ones are
 * the mistakes children really make: a neighbour in the table, one off, or
 * swapped digits.
 */
export function choices(t: Task, n: number, rnd: Rnd = Math.random): number[] {
  const near = [
    t.a * (t.b + 1),
    t.a * (t.b - 1),
    (t.a + 1) * t.b,
    (t.a - 1) * t.b
  ];
  const far = [t.result + 1, t.result - 1, t.result + 2, t.result - 2];
  // A slip in the tens or swapped digits, unless that is absurdly far off.
  if (t.result >= 20) far.push(t.result + 10, t.result - 10);
  const swapped = (t.result % 10) * 10 + Math.floor(t.result / 10);
  if (t.result < 100 && Math.abs(swapped - t.result) <= t.result / 2)
    far.push(swapped);
  const ok = (v: number): boolean => v > 0 && v !== t.result;
  const wrong = new Set<number>();
  // One less obvious mistake at most, so that the choice stays fair.
  const list = [
    ...shuffle(near.filter(ok), rnd).slice(0, Math.max(1, n - 2)),
    ...shuffle(far.filter(ok), rnd),
    ...near.filter(ok)
  ];
  for (const v of list) if (wrong.size < n - 1) wrong.add(v);
  for (let v = t.result + 3; wrong.size < n - 1; v++) wrong.add(v);
  return shuffle([t.result, ...wrong], rnd);
}

/** Asks tasks and keeps track of the answers for one round of a game. */
export class Trainer {
  /** Tasks missed in this round, newest last. */
  readonly missed = new Map<string, Task>();
  right = 0;
  wrong = 0;
  private recent: string[] = [];
  private again: { key: string; in: number }[] = [];

  private practice: () => Practice;
  private facts: () => Facts;
  private save: (key: string, right: boolean, o: AnswerOptions) => void;
  private rnd: Rnd;

  constructor(
    practice: () => Practice,
    facts: () => Facts,
    save: (key: string, right: boolean, o: AnswerOptions) => void,
    rnd: Rnd = Math.random
  ) {
    this.practice = practice;
    this.facts = facts;
    this.save = save;
    this.rnd = rnd;
  }

  next(): Task {
    const p = this.practice();
    const keys = pool(p);
    // The tables may have been changed since the mistake.
    this.again = this.again.filter(r => keys.includes(r.key));
    for (const r of this.again) r.in--;
    const due = this.again.findIndex(r => r.in <= 0);
    let key: string;
    if (due >= 0) key = this.again.splice(due, 1)[0]!.key;
    else {
      const facts = this.facts();
      const learning = keys.filter(k => {
        const box = facts[k]?.box ?? 0;
        return box === 1 || box === 2;
      }).length;
      const block = this.recent.slice(-Math.min(4, keys.length - 1));
      const free = keys.filter(
        k => !block.includes(k) && !this.again.some(r => r.key === k)
      );
      key = pick(
        free.length ? free : keys,
        k => {
          const box = facts[k]?.box ?? 0;
          // Not too much that is new at once.
          let w = box === 0 && learning > 5 ? 0.6 : WEIGHT[box]!;
          if (k.startsWith('1x') || k.includes('x10')) w *= 0.4;
          return w;
        },
        this.rnd
      );
    }
    this.recent.push(key);
    return this.task(key, p);
  }

  private task(key: string, p: Practice): Task {
    let [a, b] = key.split('x').map(Number) as [number, number];
    // The second number is a chosen table; both ways round if both are.
    const okA = p.rows.includes(a) && b <= p.upTo;
    const okB = p.rows.includes(b) && a <= p.upTo;
    if (okA && (!okB || this.rnd() < 0.5)) [a, b] = [b, a];
    return { a, b, result: a * b, key };
  }

  answer(t: Task, value: number, o: AnswerOptions = {}): boolean {
    const ok = value === t.result;
    if (ok) this.right++;
    else {
      this.wrong++;
      this.missed.delete(t.key);
      this.missed.set(t.key, t);
      this.again = this.again.filter(r => r.key !== t.key);
      this.again.push({ key: t.key, in: 3 + Math.floor(this.rnd() * 2) });
    }
    this.save(t.key, ok, o);
    return ok;
  }

  /** Seconds a child gets for a task: more for what is new or wobbly. */
  thinkTime(t: Task): number {
    return [8, 8.5, 7, 5.5, 4.6, 4.2][this.facts()[t.key]?.box ?? 0]!;
  }
}
