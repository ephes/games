import type { Lang } from './i18n.ts';

export interface StageRecord {
  done: boolean;
  /** Best time in ticks. */
  best: number;
  sparks: number;
  /** Bit mask of found fireflies. */
  fireflies: number;
}
export interface Settings {
  music: number;
  sound: number;
  shake: boolean;
  flashes: boolean;
  assist: boolean;
  lang: Lang | null;
}
export interface SaveData {
  version: 1;
  stages: Record<string, StageRecord>;
  settings: Settings;
}

const KEY = 'lampenfieber';

const fresh = (): SaveData => ({
  version: 1,
  stages: {},
  settings: {
    music: 7,
    sound: 8,
    shake: true,
    flashes: !matchMedia('(prefers-reduced-motion: reduce)').matches,
    assist: false,
    lang: null
  }
});

const isNum = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** Reads the save; anything unreadable is replaced by defaults. */
export function parseSave(raw: string | null, base: SaveData): SaveData {
  if (!raw) return base;
  let d: unknown;
  try {
    d = JSON.parse(raw);
  } catch {
    return base;
  }
  if (typeof d !== 'object' || d === null) return base;
  const { stages, settings } = d as Partial<SaveData>;
  if (stages && typeof stages === 'object')
    for (const [id, s] of Object.entries(stages))
      if (s && isNum(s.best) && isNum(s.sparks) && isNum(s.fireflies))
        base.stages[id] = {
          done: s.done === true,
          best: s.best,
          sparks: s.sparks,
          fireflies: s.fireflies
        };
  if (settings && typeof settings === 'object') {
    const t = base.settings;
    if (isNum(settings.music)) t.music = Math.min(10, settings.music);
    if (isNum(settings.sound)) t.sound = Math.min(10, settings.sound);
    for (const k of ['shake', 'flashes', 'assist'] as const)
      if (typeof settings[k] === 'boolean') t[k] = settings[k];
    if (settings.lang === 'de' || settings.lang === 'en')
      t.lang = settings.lang;
  }
  return base;
}

/** Follows changes made in another tab, including erased progress. */
export function follow(d: SaveData, then: () => void): void {
  addEventListener('storage', e => {
    if (e.key !== KEY && e.key !== null) return;
    const now = parseSave(e.newValue, fresh());
    d.stages = now.stages;
    Object.assign(d.settings, now.settings);
    then();
  });
}

export function load(): SaveData {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    // Private windows may refuse storage; the game then runs without it.
  }
  return parseSave(raw, fresh());
}

/** Adds progress saved meanwhile, for example by a second tab. */
export function mergeProgress(d: SaveData, other: SaveData): void {
  for (const [id, o] of Object.entries(other.stages)) {
    if (!o.done) continue;
    const mine = d.stages[id];
    d.stages[id] = mine?.done
      ? {
          done: true,
          best: Math.min(mine.best, o.best),
          sparks: Math.max(mine.sparks, o.sparks),
          fireflies: mine.fireflies | o.fireflies
        }
      : o;
  }
}

export function store(d: SaveData, erased = false): void {
  try {
    if (!erased)
      mergeProgress(d, parseSave(localStorage.getItem(KEY), fresh()));
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch {
    // See load().
  }
}

/** Merge a finished run; returns true for a new best time. */
export function record(
  d: SaveData,
  id: string,
  run: { ticks: number; sparks: number; fireflies: number }
): boolean {
  const old = d.stages[id];
  const better = !old?.done || run.ticks < old.best;
  d.stages[id] = {
    done: true,
    best: better ? run.ticks : old.best,
    sparks: Math.max(old?.sparks ?? 0, run.sparks),
    fireflies: (old?.fireflies ?? 0) | run.fireflies
  };
  return better && !!old?.done;
}
