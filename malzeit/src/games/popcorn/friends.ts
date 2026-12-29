import { type Face, faceOf } from '../../core/face.ts';
import { box, circle, type Ctx, oval, poly, TAU } from '../../core/paint.ts';
import { FLOORS } from './sim.ts';

/** Who is waiting on which floor. */
// prettier-ignore
export const NAMES = [
  'Salzi', 'Karli', 'Erda', 'Minzo', 'Blaubi', 'Schoko',
  'Flocke', 'Toffi', 'Himba', 'Limo', 'Pflaumi', 'Nussi',
  'Wolki', 'Honig', 'Röschen', 'Waldi', 'Bibi', 'Mokka',
  'Sterni', 'Goldi', 'Marsi', 'Kiwi', 'Luna', 'Kakao'
];

/** Popcorn and its rim. */
const GLAZE: [string, string][] = [
  ['#fff8e4', '#c98a2c'],
  ['#f6bf69', '#a8621c'],
  ['#ffc6cd', '#cc5a70'],
  ['#d0efc2', '#5f9a58'],
  ['#cfd3ff', '#6a68c0'],
  ['#d3a27f', '#74452c']
];

const PUFFS = [
  [-0.62, -0.42, 0.52],
  [0.6, -0.46, 0.54],
  [-0.72, 0.28, 0.46],
  [0.72, 0.26, 0.47],
  [0, -0.72, 0.56],
  [-0.3, 0.55, 0.46],
  [0.34, 0.55, 0.45]
] as const;

/** The outline of a popcorn, wider by `more`. */
function puffs(c: Ctx, r: number, more: number, dy = 0): void {
  c.beginPath();
  for (const [x, y, s] of PUFFS) {
    c.moveTo(x * r + (s + more) * r, y * r + dy);
    c.arc(x * r, y * r + dy, (s + more) * r, 0, TAU);
  }
  c.moveTo(r * 0.75, 0);
  c.arc(0, 0, r * 0.75, 0, TAU);
  c.fill();
}

export function popcorn(
  c: Ctx,
  r: number,
  face: Face,
  time: number,
  stretch = 0,
  [color, rim]: [string, string] = GLAZE[0]!
): void {
  c.save();
  c.scale(1 - stretch * 0.12, 1 + stretch * 0.14);
  c.fillStyle = rim;
  puffs(c, r, 0.1, r * 0.05);
  c.fillStyle = color;
  puffs(c, r, 0);
  c.fillStyle = 'rgba(255, 224, 150, 0.6)';
  for (const [x, y] of [
    [-0.75, -0.6],
    [0.8, -0.1],
    [0.1, -1.05]
  ] as const) {
    oval(c, x * r, y * r, r * 0.14, r * 0.09, 0.5);
    c.fill();
  }
  faceOf(c, r * 1.02, face, time);
  c.restore();
}

/** Before it pops. */
export function corn(c: Ctx, r: number, face: Face, time: number): void {
  c.fillStyle = '#b8741a';
  const shape = (s: number): void => {
    c.beginPath();
    c.moveTo(0, -r * 1.05 * s);
    c.bezierCurveTo(
      r * 0.75 * s,
      -r * s,
      r * 1.05 * s,
      r * 0.2,
      r * 0.8 * s,
      r * 0.72 * s
    );
    c.quadraticCurveTo(0, r * 1.15 * s, -r * 0.8 * s, r * 0.72 * s);
    c.bezierCurveTo(
      -r * 1.05 * s,
      r * 0.2,
      -r * 0.75 * s,
      -r * s,
      0,
      -r * 1.05 * s
    );
    c.fill();
  };
  shape(1.08);
  c.fillStyle = '#ffc83d';
  shape(0.98);
  c.fillStyle = '#fff0b8';
  oval(c, 0, r * 0.76, r * 0.42, r * 0.17);
  c.fill();
  oval(c, -r * 0.36, -r * 0.5, r * 0.1, r * 0.2, 0.5);
  c.fill();
  c.save();
  c.translate(0, r * 0.02);
  faceOf(c, r * 0.86, face, time);
  c.restore();
}

/** What friend `i` wears; three neighbours share a kind of hat. */
function hat(c: Ctx, i: number, r: number): void {
  c.save();
  c.scale(r, r);
  c.lineWidth = 0.09;
  c.lineJoin = 'round';
  c.strokeStyle = '#3a1f3d';
  switch (Math.floor(i / 3)) {
    case 0: // Cook
      c.fillStyle = '#ffffff';
      for (const [x, y, q] of [
        [-0.42, -1.62, 0.34],
        [0.42, -1.62, 0.34],
        [0, -1.82, 0.4]
      ] as const) {
        circle(c, x, y, q);
        c.stroke();
        c.fill();
      }
      box(c, -0.52, -1.6, 1.04, 0.56, 0.08);
      c.fill();
      c.strokeStyle = 'rgba(58, 31, 61, 0.55)';
      box(c, -0.52, -1.24, 1.04, 0.22, 0.08);
      c.stroke();
      break;
    case 1: // Pan as a helmet
      c.fillStyle = '#5b6b78';
      box(c, 0.6, -1.32, 1, 0.16, 0.08);
      c.fill();
      c.fillStyle = '#7d909e';
      c.beginPath();
      c.arc(0, -1.02, 0.78, Math.PI, 0);
      c.closePath();
      c.fill();
      c.stroke();
      break;
    case 2: // Bobble hat
      c.fillStyle = '#2f7f93';
      c.beginPath();
      c.arc(0, -0.98, 0.72, Math.PI, 0);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = '#fffaf0';
      box(c, -0.82, -1.1, 1.64, 0.3, 0.15);
      c.fill();
      c.stroke();
      circle(c, 0, -1.78, 0.25);
      c.fill();
      c.stroke();
      break;
    case 3: // Chimney sweep
      c.fillStyle = '#3a1f3d';
      box(c, -0.52, -1.95, 1.04, 0.95, 0.06);
      c.fill();
      box(c, -0.92, -1.12, 1.84, 0.2, 0.1);
      c.fill();
      c.fillStyle = '#d8402f';
      c.fillRect(-0.52, -1.36, 1.04, 0.2);
      break;
    case 4: // Pilot
      c.fillStyle = '#8a5a34';
      c.beginPath();
      c.arc(0, -0.75, 0.92, Math.PI, 0);
      c.closePath();
      c.fill();
      for (const x of [-0.38, 0.38]) {
        circle(c, x, -0.98, 0.32);
        c.fillStyle = '#bfe7f5';
        c.fill();
        c.stroke();
      }
      break;
    case 5: // Crown
      c.fillStyle = '#ffc83d';
      poly(
        c,
        -0.68,
        -0.95,
        -0.78,
        -1.75,
        -0.34,
        -1.38,
        0,
        -1.95,
        0.34,
        -1.38,
        0.78,
        -1.75,
        0.68,
        -0.95
      );
      c.fill();
      c.stroke();
      c.fillStyle = '#d8402f';
      circle(c, 0, -1.25, 0.13);
      c.fill();
      break;
    case 6: // Feelers
      for (const s of [-1, 1]) {
        c.beginPath();
        c.moveTo(s * 0.25, -1.1);
        c.quadraticCurveTo(s * 0.3, -1.6, s * 0.62, -1.8);
        c.stroke();
        c.fillStyle = '#93c83e';
        circle(c, s * 0.66, -1.84, 0.2);
        c.fill();
        c.stroke();
      }
      break;
    default: // Space
      c.fillStyle = 'rgba(190, 230, 255, 0.3)';
      circle(c, 0, -0.1, 1.5);
      c.fill();
      c.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      c.lineWidth = 0.13;
      c.stroke();
      c.beginPath();
      c.arc(0, -0.1, 1.22, Math.PI * 1.1, Math.PI * 1.4);
      c.stroke();
  }
  c.restore();
}

/** A star with a dark rim, the badge of the golden ones. */
function badge(c: Ctx, x: number, y: number, r: number): void {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const q = i % 2 ? r * 0.5 : r;
    const a = (i * TAU) / 10 - TAU / 4;
    c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  c.closePath();
  c.lineJoin = 'round';
  c.lineWidth = r * 0.5;
  c.strokeStyle = '#3a1f3d';
  c.stroke();
  c.fillStyle = '#ffd31f';
  c.fill();
}

/** Friend `i`; a golden one shines and wears a star. */
export function friend(
  c: Ctx,
  i: number,
  r: number,
  face: Face,
  time: number,
  gold = false
): void {
  const glaze = GLAZE[i % GLAZE.length]!;
  if (gold) {
    c.fillStyle = '#fffbe0';
    puffs(c, r, 0.4, r * 0.03);
    c.fillStyle = '#ffd31f';
    puffs(c, r, 0.28, r * 0.03);
  }
  popcorn(c, r, face, time + i, 0, glaze);
  hat(c, i, r);
  if (gold) badge(c, r * 0.95, r * 0.8, r * 0.62);
}

/** The outline of a friend with its hat, on a square of `side`. */
function shadow(i: number, r: number, side: number): HTMLCanvasElement {
  const picture = document.createElement('canvas');
  picture.width = picture.height = side * 2;
  const c = picture.getContext('2d')!;
  c.scale(2, 2);
  c.translate(side / 2, side * 0.62);
  friend(c, i, r, 'froh', 1);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = '#dccbb0';
  c.fillRect(0, 0, side * 2, side * 2);
  return picture;
}

/** Every friend in rows of six or twelve; those still missing are shadows. */
export function album(
  c: Ctx,
  w: number,
  h: number,
  have: readonly number[],
  time = 0
): void {
  const cols = w > h * 2.4 ? 12 : 6;
  const rows = FLOORS / cols;
  const u = Math.min(w / cols, h / rows);
  for (let i = 0; i < FLOORS; i++) {
    c.save();
    c.translate(
      w / 2 + ((i % cols) - (cols - 1) / 2) * (w / cols),
      ((Math.floor(i / cols) + 0.62) * h) / rows
    );
    const got = have[i] ?? 0;
    if (got) friend(c, i, u * 0.23, 'froh', time, got > 1);
    else {
      const side = Math.ceil(u);
      c.drawImage(
        shadow(i, u * 0.23, side),
        -side / 2,
        -side * 0.62,
        side,
        side
      );
      c.fillStyle = '#fffaf0';
      c.font = `700 ${u * 0.3}px Fraunces, Georgia, serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('?', 0, u * 0.02);
    }
    c.restore();
  }
}
