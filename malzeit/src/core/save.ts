import type { AnswerOptions, Facts, Practice } from './tasks.ts';
import { grade, MAX_BOX } from './tasks.ts';

export interface Save extends Practice {
  v: 1;
  facts: Facts;
  music: boolean;
  sound: boolean;
  /** Progress of the single games, each checked by the game itself. */
  games: Record<string, unknown>;
}

const KEY = 'malzeit';

export const fresh = (): Save => ({
  v: 1,
  rows: [2, 5, 10],
  upTo: 10,
  facts: {},
  music: true,
  sound: true,
  games: {}
});

const isCount = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0;
const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Reads a save; anything unreadable is replaced by its default. */
export function parse(raw: string | null): Save {
  const s = fresh();
  let d: unknown = null;
  try {
    d = JSON.parse(raw ?? 'null');
  } catch {
    // Damaged data counts as no data.
  }
  if (!isObject(d)) return s;
  if (Array.isArray(d.rows)) {
    const rows = [...new Set(d.rows)].filter(
      (r): r is number => isCount(r) && r >= 1 && r <= 12
    );
    if (rows.length) s.rows = rows.sort((x, y) => x - y);
  }
  if (d.upTo === 12) s.upTo = 12;
  if (d.music === false) s.music = false;
  if (d.sound === false) s.sound = false;
  if (isObject(d.facts))
    for (const [k, f] of Object.entries(d.facts))
      if (
        /^\d+x\d+$/.test(k) &&
        isObject(f) &&
        isCount(f.box) &&
        isCount(f.right) &&
        isCount(f.wrong)
      )
        s.facts[k] = {
          box: Math.min(MAX_BOX, f.box),
          right: f.right,
          wrong: f.wrong
        };
  if (isObject(d.games)) s.games = d.games;
  return s;
}

/**
 * Everything lives under one key in this browser. Each change first reads the
 * stored state again, so that two open tabs do not undo each other.
 */
export class Store {
  now: Save;
  private broken = false;

  private disk: Pick<Storage, 'getItem' | 'setItem'> | null;

  constructor(disk: Pick<Storage, 'getItem' | 'setItem'> | null) {
    this.disk = disk;
    this.now = this.read();
  }

  private read(): Save {
    if (this.broken) return this.now;
    try {
      return parse(this.disk?.getItem(KEY) ?? null);
    } catch {
      return this.now ?? fresh();
    }
  }

  change(edit: (s: Save) => void): void {
    if (this.disk && !this.broken) this.now = this.read();
    edit(this.now);
    try {
      this.disk?.setItem(KEY, JSON.stringify(this.now));
    } catch {
      // No room or not allowed: play on without saving.
      this.broken = true;
    }
  }

  /** Another tab has saved. */
  reload(): void {
    if (this.disk) this.now = this.read();
  }

  answered = (key: string, right: boolean, o: AnswerOptions): void =>
    this.change(s => grade(s.facts, key, right, o));

  game<T extends object>(
    id: string,
    check: (d: Record<string, unknown>) => T
  ): T {
    const d = this.now.games[id];
    return check(isObject(d) ? d : {});
  }
  /** Changes the progress of one game as it is stored now and returns it. */
  update<T extends object>(
    id: string,
    check: (d: Record<string, unknown>) => T,
    edit: (progress: T) => void
  ): T {
    let own!: T;
    this.change(s => {
      const d = s.games[id];
      own = check(isObject(d) ? { ...d } : {});
      edit(own);
      s.games[id] = own;
    });
    return own;
  }
}

/** The browser may refuse storage altogether, for example in private mode. */
export function openDisk(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
