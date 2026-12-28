import { expect, it } from 'vitest';
import { dragKeys } from '../src/core/input.ts';
import {
  mergeProgress,
  parseSave,
  record,
  type SaveData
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
