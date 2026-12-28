/** What the LDtk project offers: terrain values and entities with fields. */
export interface FieldSpec {
  name: string;
  type: 'Int' | 'Float' | 'String';
  value: number | string;
}
export interface EntitySpec {
  type: string;
  char: string;
  w: number;
  h: number;
  color: string;
  /** Position inside the 16 px cell used by the text format. */
  dx: number;
  dy: number;
  resizable?: boolean;
  fields: FieldSpec[];
}
const int = (name: string, value: number): FieldSpec => ({
  name,
  type: 'Int',
  value
});
const float = (name: string, value: number): FieldSpec => ({
  name,
  type: 'Float',
  value
});
const str = (name: string, value: string): FieldSpec => ({
  name,
  type: 'String',
  value
});

export const TERRAIN = [
  { value: 1, char: '#', name: 'ground', color: '#4A5A8C' },
  { value: 2, char: '%', name: 'brick', color: '#8C6A5A' },
  { value: 3, char: '=', name: 'ledge', color: '#B08A4A' },
  { value: 4, char: '^', name: 'thorns', color: '#D0416B' },
  { value: 5, char: '*', name: 'glimmer', color: '#5AD6FF' },
  { value: 6, char: '&', name: 'shadow', color: '#1A1030' },
  { value: 7, char: '~', name: 'ink', color: '#5B2A86' }
];

export const ENTITIES: EntitySpec[] = [
  {
    type: 'Start',
    char: 'P',
    w: 16,
    h: 32,
    color: '#FFFFFF',
    dx: 0,
    dy: -16,
    fields: []
  },
  {
    type: 'Lamp',
    char: 'L',
    w: 16,
    h: 32,
    color: '#FFC65C',
    dx: 0,
    dy: -16,
    fields: []
  },
  {
    type: 'Beacon',
    char: 'B',
    w: 32,
    h: 64,
    color: '#FFE9A8',
    dx: -8,
    dy: -48,
    fields: []
  },
  {
    type: 'Brazier',
    char: 'b',
    w: 16,
    h: 16,
    color: '#FF8A3C',
    dx: 0,
    dy: 0,
    fields: [int('group', 1)]
  },
  {
    type: 'Gate',
    char: 'G',
    w: 16,
    h: 48,
    color: '#A0A8C8',
    dx: 0,
    dy: 0,
    resizable: true,
    fields: [int('group', 1)]
  },
  {
    type: 'Spark',
    char: 's',
    w: 6,
    h: 6,
    color: '#FFD94A',
    dx: 5,
    dy: 5,
    fields: []
  },
  {
    type: 'Firefly',
    char: 'f',
    w: 10,
    h: 10,
    color: '#B8FF6A',
    dx: 3,
    dy: 3,
    fields: []
  },
  {
    type: 'Lily',
    char: 'w',
    w: 14,
    h: 14,
    color: '#FF6A4A',
    dx: 1,
    dy: 1,
    fields: []
  },
  {
    type: 'Wax',
    char: 'o',
    w: 12,
    h: 12,
    color: '#FFF3D6',
    dx: 2,
    dy: 3,
    fields: []
  },
  {
    type: 'Snuffler',
    char: 'E',
    w: 14,
    h: 14,
    color: '#C89A3C',
    dx: 1,
    dy: 2,
    fields: [int('dir', -1), float('speed', 0.55)]
  },
  {
    type: 'Moth',
    char: 'm',
    w: 12,
    h: 10,
    color: '#A58AD8',
    dx: 2,
    dy: 3,
    fields: []
  },
  {
    type: 'Shade',
    char: 'S',
    w: 16,
    h: 18,
    color: '#6A3AA8',
    dx: 0,
    dy: -2,
    fields: []
  },
  {
    type: 'Dripper',
    char: 'd',
    w: 10,
    h: 8,
    color: '#7A3AC0',
    dx: 3,
    dy: 0,
    fields: [float('period', 2), float('phase', 0)]
  },
  {
    type: 'Mover',
    char: 'M',
    w: 48,
    h: 8,
    color: '#C8A878',
    dx: 0,
    dy: 0,
    resizable: true,
    fields: [
      float('dx', 0),
      float('dy', 0),
      float('period', 4),
      float('phase', 0)
    ]
  },
  {
    type: 'Wind',
    char: 'v',
    w: 64,
    h: 64,
    color: '#9AD0E8',
    dx: 0,
    dy: 0,
    resizable: true,
    fields: [float('vx', 0), float('vy', 0), float('period', 0)]
  },
  {
    type: 'Hint',
    char: '?',
    w: 48,
    h: 32,
    color: '#90F0A0',
    dx: -16,
    dy: -16,
    resizable: true,
    fields: [str('key', '')]
  },
  {
    type: 'Boss',
    char: 'X',
    w: 48,
    h: 60,
    color: '#E8B04A',
    dx: 0,
    dy: 0,
    fields: [int('floor', 0), int('left', 0), int('right', 0)]
  }
];
