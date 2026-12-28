/**
 * The band behind every song: a game writes chords and a tune and picks a
 * beat, drums, bass and chords follow from here. No sound, only notes, so
 * that it can be tested.
 */

/**
 * `groove` drives (running), `bounce` skips (jumping), `soft` is plucked and
 * has no drums (building), `sneak` tiptoes (stealing), `clock` ticks (time).
 */
export type Beat = 'groove' | 'bounce' | 'soft' | 'sneak' | 'clock';

export interface Song {
  /** Beats per minute; a step of the tune is an eighth. */
  bpm: number;
  /** One chord per bar, as semitones above A3. */
  chords: number[][];
  /** Melody, one entry per eighth; null is a rest. */
  tune: (number | null)[];
  /** Plucked, blown or like a music box. */
  voice: OscillatorType;
  /** `bounce` if left out. */
  beat?: Beat;
}

export interface Hit {
  is: 'kick' | 'snare' | 'hat' | 'snap' | 'bass' | 'pad' | 'pluck' | 'tune';
  /** Start and length in sixteenths of the bar. */
  at: number;
  len: number;
  gain: number;
  /** Semitones above A3; drums have none. */
  note?: number;
  /** The bass slides here from this note. */
  from?: number;
}

/** A bass note: sixteenth, length, interval above the root, slide from. */
type Step = [at: number, len: number, up: number, from?: number];

interface Style {
  /** Sixteenths: `x` loud, `o` soft. */
  kick: string;
  snare: string;
  hat: string;
  snap: string;
  bass: Step[];
  /** Sixteenths at which the chord is struck, and the notes one by one. */
  pluck: number[];
  rolled: boolean;
  /** Loudness of the held chord. */
  pad: number;
  tune: number;
  /** Every second sixteenth comes later by this much. */
  swing: number;
}

const STYLES: Record<Beat, Style> = {
  groove: {
    kick: 'x.....x...x.....',
    snare: '....x.......x..o',
    hat: 'o.x.o.x.o.x.o.xo',
    snap: '',
    bass: [
      [0, 3, 0],
      [3, 1, 12],
      [6, 3, 0, -5],
      [10, 2, 7],
      [12, 3, 12, 7]
    ],
    pluck: [2, 7, 10],
    rolled: false,
    pad: 0.1,
    tune: 0.42,
    swing: 0.12
  },
  bounce: {
    kick: 'x.......x.o.....',
    snare: '....x.......x...',
    hat: '..x...x...x...x.',
    snap: '',
    bass: [
      [0, 2, 0],
      [4, 2, 7],
      [8, 2, 0],
      [11, 1, 7],
      [12, 3, 12, 7]
    ],
    pluck: [2, 6, 10, 14],
    rolled: false,
    pad: 0.05,
    tune: 0.45,
    swing: 0.2
  },
  soft: {
    kick: '',
    snare: '',
    hat: '....o.......o...',
    snap: '',
    bass: [
      [0, 7, 0],
      [8, 7, 7]
    ],
    pluck: [0, 2, 4, 6, 8, 10, 12, 14],
    rolled: true,
    pad: 0.09,
    tune: 0.4,
    swing: 0
  },
  sneak: {
    kick: 'o.......o.......',
    snare: '',
    hat: '..o...o...o...oo',
    snap: '....x.......x...',
    bass: [
      [0, 3, 0],
      [4, 3, 3],
      [8, 3, 7],
      [12, 3, 5, 7]
    ],
    pluck: [6, 14],
    rolled: false,
    pad: 0,
    tune: 0.3,
    swing: 0.3
  },
  clock: {
    kick: 'x...x...x...x...',
    snare: '',
    hat: 'x.o.x.o.x.o.x.o.',
    snap: '....o.......o...',
    bass: [
      [0, 1, 0],
      [2, 1, 12],
      [4, 1, 0],
      [6, 1, 12],
      [8, 1, 0],
      [10, 1, 12],
      [12, 1, 7],
      [14, 1, 12]
    ],
    pluck: [3, 11],
    rolled: false,
    pad: 0.06,
    tune: 0.4,
    swing: 0
  }
};

/** Every fourth bar the drums lead over into the next. */
const FILL = '....x..o..x.xxxx';

/** All notes of a bar, counted from the start of the song. */
export function bar(song: Song, n: number): Hit[] {
  const s = STYLES[song.beat ?? 'bounce'];
  const chord = song.chords[n % song.chords.length]!;
  const hits: Hit[] = [];
  const late = (at: number): number => at + (at % 2 === 1 ? s.swing : 0);
  const drum = (
    is: 'kick' | 'snare' | 'hat' | 'snap',
    line: string,
    loud: number
  ): void => {
    for (let i = 0; i < line.length; i++)
      if (line[i] !== '.')
        hits.push({
          is,
          at: late(i),
          len: 1,
          gain: loud * (line[i] === 'x' ? 1 : 0.4)
        });
  };
  drum('kick', s.kick, 1);
  drum('snare', s.snare && n % 4 === 3 ? FILL : s.snare, 0.5);
  drum('hat', s.hat, 0.2);
  drum('snap', s.snap, 0.35);

  // The bass keeps to the octave around A1, however the chord lies.
  const root = ((((chord[0]! + 5) % 12) + 12) % 12) - 29;
  for (const [at, len, up, from] of s.bass)
    hits.push({
      is: 'bass',
      at: late(at),
      len,
      gain: 0.4,
      note: root + (up === 3 ? chord[1]! - chord[0]! : up),
      ...(from === undefined ? {} : { from: root + from })
    });

  s.pluck.forEach((at, i) => {
    // Up and down again when the notes come one by one.
    const one = [0, 1, 2, 1][i % 4]!;
    chord.forEach((note, c) => {
      if (!s.rolled || c === one)
        hits.push({
          is: 'pluck',
          at: late(at),
          len: s.rolled ? 5 : 1.4,
          gain: s.rolled ? 0.5 : 0.24,
          note
        });
    });
  });
  if (s.pad)
    for (const note of chord)
      hits.push({ is: 'pad', at: 0, len: 16, gain: s.pad, note });

  for (let i = 0; i < 8; i++) {
    const note = song.tune[(n * 8 + i) % song.tune.length];
    if (note === null || note === undefined) continue;
    // Held until the next note, but no longer than a quarter.
    const next = song.tune[(n * 8 + i + 1) % song.tune.length];
    const len = next === null ? 4 : 2;
    hits.push({ is: 'tune', at: i * 2, len, gain: s.tune, note });
  }
  return hits.sort((a, b) => a.at - b.at);
}
