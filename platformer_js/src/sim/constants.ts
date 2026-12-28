/** Tuning values. Distances are world pixels, times are 60 Hz ticks. */
export const TILE = 16;

export const PLAYER = {
  w: 10,
  h: 18,
  run: 1.9,
  accel: 0.24,
  decel: 0.3,
  airAccel: 0.18,
  airDecel: 0.09,
  jump: 5.4,
  gravity: 0.27,
  fallGravity: 0.36,
  /** Below this vertical speed a held jump gets lighter gravity. */
  apexSpeed: 0.8,
  apexGravity: 0.14,
  maxFall: 5.2,
  /** Upward speed is multiplied by this when jump is let go early. */
  cut: 0.45,
  coyote: 6,
  buffer: 8,
  /** Sideways nudge when the head clips a corner. */
  corner: 5,
  /** Step up when a leap or run clips a ledge with the feet. */
  ledge: 5,
  wax: 3,
  invulnerable: 90
} as const;

export const FLAME = {
  heldRadius: 54,
  thrownRadius: 78,
  speed: 7,
  range: 106,
  /** Ticks a thrown flame hovers before it returns by itself. */
  hover: 250,
  returnSpeed: 9,
  leapSpeed: 8.5,
  hang: 10
} as const;

export const LIGHT = {
  lamp: 76,
  brazier: 64,
  beacon: 110
} as const;

export const SPRING = 6.9;
export const STOMP = 4.2;
export const HAZARD_PAUSE = 34;
export const OUT_PAUSE = 60;
