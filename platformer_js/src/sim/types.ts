/** Terrain values of the LDtk IntGrid layer. */
export const T = {
  air: 0,
  ground: 1,
  brick: 2,
  ledge: 3,
  thorns: 4,
  glimmer: 5,
  shadow: 6,
  ink: 7
} as const;

export const THEMES = [
  'dusk',
  'woods',
  'cave',
  'storm',
  'tower',
  'lantern'
] as const;
export type Theme = (typeof THEMES)[number];

export type EntityType =
  | 'Start'
  | 'Lamp'
  | 'Beacon'
  | 'Brazier'
  | 'Gate'
  | 'Spark'
  | 'Firefly'
  | 'Lily'
  | 'Wax'
  | 'Snuffler'
  | 'Moth'
  | 'Shade'
  | 'Dripper'
  | 'Mover'
  | 'Wind'
  | 'Hint'
  | 'Boss';

export interface EntityData {
  type: EntityType;
  /** Top left corner in level pixels. */
  x: number;
  y: number;
  w: number;
  h: number;
  props: Record<string, number | string | boolean>;
}

export interface LevelData {
  id: string;
  theme: Theme;
  /** Size in tiles. */
  w: number;
  h: number;
  tiles: Uint8Array;
  entities: EntityData[];
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Input for one tick, packed so that recordings are plain byte arrays. */
export const KEY = {
  left: 1,
  right: 2,
  up: 4,
  down: 8,
  jump: 16,
  flame: 32
} as const;

export type EventType =
  | 'jump'
  | 'land'
  | 'step'
  | 'throw'
  | 'hover'
  | 'leap'
  | 'catch'
  | 'return'
  | 'fizzle'
  | 'spark'
  | 'firefly'
  | 'lily'
  | 'wax'
  | 'lamp'
  | 'brazier'
  | 'gate'
  | 'beacon'
  | 'stomp'
  | 'spring'
  | 'knock'
  | 'hide'
  | 'hurt'
  | 'out'
  | 'respawn'
  | 'drip'
  | 'bossWarn'
  | 'bossSlam'
  | 'bossHit'
  | 'bossPhase'
  | 'bossDown'
  | 'bossWake';

export interface GameEvent {
  type: EventType;
  x: number;
  y: number;
  /** Strength or index, depending on the type. */
  n: number;
}
