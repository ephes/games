import type { Theme } from '../sim/types.ts';

export interface Song {
  bpm: number;
  /** Eighth notes per bar. */
  steps: number;
  /** One chord per bar, root first. */
  chords: string[][];
  /** Index into the chord per step; past its end means an octave up. */
  arp: number[];
  arpVol: number;
  arpVoice?: 'box' | 'pluck';
  pad: number;
  bass: number[];
  /** Bass and drums play all the time instead of only when it gets tense. */
  bassAlways?: boolean;
  drums: string[];
  swing?: number;
  melody: {
    voice: 'box' | 'reed' | 'pluck';
    vol: number;
    /** Play only on every n-th repeat of the melody. */
    every?: number;
    notes: string[];
  }[];
}

const line = (s: string): string[] => s.replace(/\|/g, ' ').trim().split(/\s+/);

const WALTZ = line(`
  F#5 -  -  A5 -  F#5 | E5 -  -  -  .  .  | D5 -  -  F#5 -  D5 | B4 -  -  -  -  .
  D5  -  -  E5 -  F#5 | A5 -  -  F#5 -  - | E5 -  -  D5  -  E5 | F#5 - -  -  -  .
  F#5 -  -  A5 -  B5  | A5 -  -  E5  -  . | D5 -  -  F#5 -  A5 | G5 -  -  -  -  .
  B5  -  -  A5 -  G5  | E5  - -  C#5 -  - | E5 -  -  F#5 -  E5 | D5 -  -  -  -  .
`);

export const SONGS: Record<Theme | 'title' | 'boss' | 'end', Song> = {
  title: {
    bpm: 84,
    steps: 6,
    chords: [
      ['D3', 'F#3', 'A3'],
      ['A2', 'E3', 'C#4'],
      ['B2', 'F#3', 'D4'],
      ['G2', 'D3', 'B3'],
      ['D3', 'F#3', 'A3'],
      ['A2', 'E3', 'C#4'],
      ['G2', 'D3', 'B3'],
      ['A2', 'E3', 'A3']
    ],
    arp: [0, 2, 1, 3, 2, 1],
    arpVol: 0.1,
    pad: 0.07,
    bass: [0],
    drums: ['.'],
    melody: [{ voice: 'box', vol: 0.22, notes: WALTZ }]
  },
  dusk: {
    bpm: 112,
    steps: 6,
    chords: [
      ['D3', 'F#3', 'A3'],
      ['A2', 'E3', 'C#4'],
      ['B2', 'F#3', 'D4'],
      ['G2', 'D3', 'B3'],
      ['D3', 'F#3', 'A3'],
      ['A2', 'E3', 'C#4'],
      ['G2', 'D3', 'B3'],
      ['A2', 'E3', 'A3']
    ],
    arp: [0, -1, 1, 2, -1, 1],
    arpVol: 0.13,
    arpVoice: 'pluck',
    pad: 0.05,
    bass: [1, 0, 0, 1, 0, 0],
    drums: ['k', '.', 'h', '.', 'h', '.'],
    melody: [{ voice: 'box', vol: 0.19, notes: WALTZ }]
  },
  woods: {
    bpm: 92,
    steps: 8,
    chords: [
      ['E3', 'G3', 'B3'],
      ['E3', 'G3', 'D4'],
      ['C3', 'G3', 'E4'],
      ['D3', 'A3', 'F#4'],
      ['E3', 'G3', 'B3'],
      ['A2', 'E3', 'C#4'],
      ['C3', 'G3', 'E4'],
      ['B2', 'F#3', 'D4']
    ],
    arp: [0, 2, 1, 4, 2, 1, 3, 2],
    arpVol: 0.12,
    pad: 0.075,
    bass: [1, 0, 0, 1, 0, 0, 1, 0],
    drums: ['k', '.', 'h', '.', 's', '.', 'h', 'h'],
    swing: 0.18,
    melody: [
      {
        voice: 'reed',
        vol: 0.1,
        notes: line(`
          B4 - - - E5 - D5 - | B4 - - - . . . . | G4 - - B4 - - A4 - | F#4 - - - - . . .
          B4 - - - E5 - G5 - | F#5 - - E5 - - C#5 - | E5 - - - D5 - C5 - | B4 - - - - - . .
        `)
      }
    ]
  },
  cave: {
    bpm: 76,
    steps: 8,
    chords: [
      ['C#3', 'G#3', 'E4'],
      ['A2', 'E3', 'C#4'],
      ['F#2', 'C#3', 'A3'],
      ['G#2', 'D#3', 'B3'],
      ['C#3', 'G#3', 'E4'],
      ['A2', 'E3', 'B3'],
      ['F#2', 'C#3', 'G#3'],
      ['G#2', 'D#3', 'C4']
    ],
    arp: [0, -1, -1, 4, -1, 2, -1, -1],
    arpVol: 0.13,
    pad: 0.09,
    bass: [1, 0, 0, 0, 1, 0, 0, 0],
    drums: ['k', '.', '.', 'h', '.', '.', 's', '.'],
    melody: [
      {
        voice: 'box',
        vol: 0.17,
        notes: line(`
          G#5 - - - . . E5 - | . . C#5 - - - . . | A5 - - G#5 - - E5 - | D#5 - - - - . . .
          G#5 - - - . . B5 - | . . A5 - - - . .  | G#5 - - F#5 - - E5 - | D#5 - C5 - - - . .
        `)
      }
    ]
  },
  storm: {
    bpm: 138,
    steps: 6,
    chords: [
      ['D3', 'A3', 'F4'],
      ['D3', 'A3', 'F4'],
      ['Bb2', 'F3', 'D4'],
      ['C3', 'G3', 'E4'],
      ['D3', 'A3', 'F4'],
      ['G2', 'D3', 'Bb3'],
      ['Bb2', 'F3', 'D4'],
      ['A2', 'E3', 'C#4']
    ],
    arp: [0, 1, 2, 3, 2, 1],
    arpVol: 0.12,
    arpVoice: 'pluck',
    pad: 0.07,
    bass: [1, 0, 0, 1, 0, 1],
    drums: ['k', '.', 'h', 's', '.', 'h'],
    melody: [
      {
        voice: 'reed',
        vol: 0.11,
        notes: line(`
          A4 - - D5 - - | E5 - F5 E5 - D5 | F5 - - - - D5 | E5 - - C5 - -
          D5 - - A5 - - | G5 - F5 D5 - Bb4 | F5 - - E5 - D5 | E5 - - - C#5 -
          A4 - - D5 - - | E5 - F5 G5 - A5 | Bb5 - - A5 - F5 | G5 - - E5 - -
          F5 - - A5 - - | Bb5 - A5 G5 - D5 | F5 - E5 D5 - - | C#5 - - - - .
        `)
      }
    ]
  },
  tower: {
    bpm: 108,
    steps: 8,
    chords: [
      ['G2', 'D3', 'Bb3'],
      ['Eb3', 'Bb3', 'G4'],
      ['C3', 'G3', 'Eb4'],
      ['D3', 'A3', 'F#4'],
      ['G2', 'D3', 'Bb3'],
      ['Bb2', 'F3', 'D4'],
      ['Eb3', 'Bb3', 'G4'],
      ['D3', 'A3', 'F#4']
    ],
    arp: [0, 3, 1, 3, 2, 3, 1, 3],
    arpVol: 0.11,
    arpVoice: 'pluck',
    pad: 0.06,
    bass: [1, 0, 0, 0, 1, 0, 1, 0],
    drums: ['k', 'h', 'h', 'h', 's', 'h', 'h', 'h'],
    melody: [
      {
        voice: 'box',
        vol: 0.19,
        notes: line(`
          G5 - D5 - Bb4 - D5 - | G5 - Bb5 - G5 - - - | Eb5 - G5 - C5 - Eb5 - | D5 - - - F#5 - - -
          G5 - D5 - Bb4 - D5 - | F5 - D5 - Bb4 - - - | G5 - Eb5 - G5 - Bb5 - | A5 - - - F#5 - - .
        `)
      }
    ]
  },
  lantern: {
    bpm: 72,
    steps: 8,
    chords: [
      ['C3', 'G3', 'Eb4'],
      ['Ab2', 'Eb3', 'C4'],
      ['F2', 'C3', 'Ab3'],
      ['G2', 'D3', 'B3']
    ],
    arp: [0, -1, 2, -1, 4, -1, 2, -1],
    arpVol: 0.1,
    pad: 0.1,
    bass: [1, 0, 0, 0, 0, 0, 0, 0],
    drums: ['k', '.', '.', '.', '.', '.', '.', '.'],
    melody: []
  },
  boss: {
    bpm: 152,
    steps: 8,
    chords: [
      ['C3', 'G3', 'Eb4'],
      ['C3', 'G3', 'Eb4'],
      ['Ab2', 'Eb3', 'C4'],
      ['G2', 'D3', 'B3'],
      ['C3', 'G3', 'Eb4'],
      ['Db3', 'Ab3', 'F4'],
      ['Ab2', 'Eb3', 'C4'],
      ['G2', 'D3', 'B3']
    ],
    arp: [0, 2, 1, 2, 3, 2, 1, 2],
    arpVol: 0.09,
    arpVoice: 'pluck',
    pad: 0.06,
    bass: [1, 0, 1, 1, 0, 1, 1, 0],
    bassAlways: true,
    drums: ['k', 'h', 's', 'h', 'k', 'k', 's', 'h'],
    melody: [
      {
        voice: 'reed',
        vol: 0.12,
        notes: line(`
          C5 - - Eb5 - - D5 - | C5 - G4 - - - . . | C5 - - Eb5 - - F5 - | G5 - - - F5 - D5 -
          Eb5 - - G5 - - F5 - | F5 - Db5 - - - . . | Ab5 - G5 - Eb5 - C5 - | B4 - - - D5 - - .
        `)
      }
    ]
  },
  end: {
    bpm: 76,
    steps: 6,
    chords: [
      ['D3', 'F#3', 'A3'],
      ['A2', 'E3', 'C#4'],
      ['B2', 'F#3', 'D4'],
      ['G2', 'D3', 'B3'],
      ['D3', 'F#3', 'A3'],
      ['A2', 'E3', 'C#4'],
      ['G2', 'D3', 'B3'],
      ['A2', 'E3', 'A3']
    ],
    arp: [0, 1, 2, 3, 2, 1],
    arpVol: 0.13,
    pad: 0.1,
    bass: [1, 0, 0, 0, 0, 0],
    bassAlways: true,
    drums: ['.'],
    melody: [
      { voice: 'box', vol: 0.22, notes: WALTZ },
      { voice: 'reed', vol: 0.06, notes: WALTZ, every: 2 }
    ]
  }
};
