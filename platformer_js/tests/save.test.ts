import { afterEach, describe, expect, it, vi } from 'vitest';
import { dragKeys } from '../src/core/input.ts';
import {
  follow,
  load,
  mergeProgress,
  parseSave,
  record,
  type SaveData,
  store
} from '../src/core/save.ts';
import { clock } from '../src/ui/screens.ts';
import { KEY } from '../src/sim/types.ts';

const base = (): SaveData => ({
  version: 1,
  stages: {},
  settings: {
    music: 7,
    sound: 8,
    shake: true,
    flashes: true,
    assist: false,
    lang: null
  }
});

it('falls back to defaults when the save is damaged', () => {
  for (const raw of [null, '', '{', '4', 'null', '{"stages":7,"settings":[]}'])
    expect(parseSave(raw, base())).toEqual(base());
});

it('keeps the good parts of a save', () => {
  const d = parseSave(
    JSON.stringify({
      stages: {
        Dusk: { done: true, best: 900, sparks: 3, fireflies: 5 },
        Woods: { done: true, best: 'fast' }
      },
      settings: { music: 40, sound: -1, assist: true, lang: 'fr' }
    }),
    base()
  );
  expect(Object.keys(d.stages)).toEqual(['Dusk']);
  expect(d.settings).toEqual({ ...base().settings, music: 10, assist: true });
});

it('merges runs: best time, most sparks, all fireflies', () => {
  const d = base();
  expect(record(d, 'Dusk', { ticks: 900, sparks: 9, fireflies: 1 })).toBe(
    false
  );
  expect(record(d, 'Dusk', { ticks: 800, sparks: 4, fireflies: 4 })).toBe(true);
  expect(record(d, 'Dusk', { ticks: 990, sparks: 5, fireflies: 0 })).toBe(
    false
  );
  expect(d.stages['Dusk']).toEqual({
    done: true,
    best: 800,
    sparks: 9,
    fireflies: 5
  });
});

it('keeps what another tab has saved', () => {
  const mine = base();
  record(mine, 'Dusk', { ticks: 900, sparks: 2, fireflies: 1 });
  const other = base();
  record(other, 'Dusk', { ticks: 950, sparks: 6, fireflies: 2 });
  record(other, 'Woods', { ticks: 700, sparks: 1, fireflies: 0 });
  mergeProgress(mine, other);
  expect(mine.stages['Dusk']).toEqual({
    done: true,
    best: 900,
    sparks: 6,
    fireflies: 3
  });
  expect(mine.stages['Woods']?.best).toBe(700);
});

describe('with several tabs open', () => {
  afterEach(() => vi.unstubAllGlobals());
  const browser = (): ((raw: string | null) => void) => {
    let raw: string | null = null;
    let heard: (e: object) => void = () => {};
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('localStorage', {
      getItem: () => raw,
      setItem: (_: string, v: string) => (raw = v)
    });
    vi.stubGlobal('addEventListener', (_: string, f: typeof heard) => {
      heard = f;
    });
    return v => heard({ key: 'lampenfieber', newValue: v });
  };

  it('storing adds to what is there, erasing removes it', () => {
    browser();
    const a = load();
    const b = load();
    record(a, 'Dusk', { ticks: 900, sparks: 2, fireflies: 1 });
    store(a);
    record(b, 'Woods', { ticks: 700, sparks: 1, fireflies: 0 });
    store(b);
    expect(Object.keys(load().stages).sort()).toEqual(['Dusk', 'Woods']);
    b.stages = {};
    store(b, true);
    expect(load().stages).toEqual({});
  });

  it('an open tab follows, so erased progress does not return', () => {
    const tell = browser();
    const d = load();
    record(d, 'Dusk', { ticks: 900, sparks: 2, fireflies: 1 });
    let told = 0;
    follow(d, () => told++);
    tell(JSON.stringify({ stages: {}, settings: { music: 2 } }));
    expect(told).toBe(1);
    store(d);
    expect(load().stages).toEqual({});
    expect(load().settings.music).toBe(2);
  });
});

it('never shows sixty seconds', () => {
  expect(clock(3599)).toBe('1:00.0');
  expect(clock(90)).toBe('0:01.5');
});

it('turns drags into eight directions with a dead zone', () => {
  expect(dragKeys(3, 3, 9)).toBe(0);
  expect(dragKeys(30, 4, 9)).toBe(KEY.right);
  expect(dragKeys(-30, 28, 9)).toBe(KEY.left | KEY.down);
  expect(dragKeys(2, -30, 9)).toBe(KEY.up);
  expect(dragKeys(-30, -1, 9)).toBe(KEY.left);
});
