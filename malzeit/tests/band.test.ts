import { describe, expect, it } from 'vitest';
import { bar, type Beat, type Song } from '../src/core/band.ts';

const song = (beat?: Beat): Song => ({
  bpm: 120,
  chords: [
    [0, 4, 7],
    [14, 17, 21]
  ],
  tune: [12, null, 16, null, 19, null, 16, 12],
  voice: 'sine',
  ...(beat ? { beat } : {})
});

describe('the band', () => {
  for (const beat of ['groove', 'bounce', 'soft', 'sneak', 'clock'] as const)
    it(`${beat}: every note lies in its bar and has a length`, () => {
      for (let n = 0; n < 8; n++) {
        const hits = bar(song(beat), n);
        expect(hits.some(h => h.is === 'bass')).toBe(true);
        for (const h of hits) {
          expect(h.at).toBeGreaterThanOrEqual(0);
          expect(h.at).toBeLessThan(16);
          expect(h.len).toBeGreaterThan(0);
          expect(h.gain).toBeGreaterThan(0);
        }
      }
    });

  it('keeps the bass low, wherever the chord lies', () => {
    for (let n = 0; n < 2; n++)
      for (const h of bar(song(), n))
        if (h.is === 'bass') {
          expect(h.note).toBeGreaterThanOrEqual(-29);
          expect(h.note).toBeLessThanOrEqual(-6);
        }
  });

  it('has the root of the chord in the bass', () => {
    for (const [n, root] of [0, 14].entries()) {
      const first = bar(song(), n).find(h => h.is === 'bass')!;
      expect((((first.note! - root) % 12) + 12) % 12).toBe(0);
    }
  });

  it('has no drums in a soft song', () => {
    const loud = bar(song('soft'), 3).filter(
      h => h.is === 'kick' || h.is === 'snare'
    );
    expect(loud).toEqual([]);
  });
});
