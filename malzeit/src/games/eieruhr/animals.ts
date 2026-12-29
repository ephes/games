import { type Face, faceOf } from '../../core/face.ts';
import {
  box,
  circle,
  type Ctx,
  hash,
  oval,
  poly,
  TAU
} from '../../core/paint.ts';
import { friend } from './brood.ts';

export const INK = '#3a1f3d';

export function eggPath(c: Ctx, r: number): void {
  c.beginPath();
  c.moveTo(0, -r * 1.3);
  c.bezierCurveTo(r * 0.72, -r * 1.3, r, -r * 0.35, r, r * 0.12);
  c.bezierCurveTo(r, r * 0.72, r * 0.55, r, 0, r);
  c.bezierCurveTo(-r * 0.55, r, -r, r * 0.72, -r, r * 0.12);
  c.bezierCurveTo(-r, -r * 0.35, -r * 0.72, -r * 1.3, 0, -r * 1.3);
  c.closePath();
}

/** Shell and pattern of the egg of each kind. */
const SHELLS: [string, string, 'dots' | 'bands' | 'zigzag'][] = [
  ['#cfe3f5', '#5f86b8', 'dots'],
  ['#d8ebb2', '#6f9e3d', 'zigzag'],
  ['#f1dcc0', '#a8744a', 'bands'],
  ['#bfe6d0', '#3f8f74', 'dots'],
  ['#fff0b3', '#ee8a5a', 'bands'],
  ['#ffe0ee', '#d9558a', 'zigzag'],
  ['#ffd0c2', '#d8402f', 'dots'],
  ['#e6d3c4', '#7c5a48', 'bands'],
  ['#c3e4ea', '#2f8ca0', 'zigzag'],
  ['#f5ead9', '#8a7a86', 'dots'],
  ['#dccdf0', '#8460b8', 'zigzag'],
  ['#ffc9a8', '#a92a1f', 'bands']
];

function shell(c: Ctx, r: number, n: number): void {
  const [base, mark, how] = SHELLS[friend(n).kind]!;
  eggPath(c, r);
  c.fillStyle = base;
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = c.strokeStyle = mark;
  c.lineWidth = r * 0.17;
  c.lineJoin = 'round';
  if (how === 'dots')
    for (let i = 0; i < 15; i++) {
      // Three columns and five rows, all a little out of line.
      const x = ((i % 3) - 1) * 0.62 + (hash(i + 3) - 0.5) * 0.4;
      const y = Math.floor(i / 3) * 0.48 - 1.05 + (hash(i + 21) - 0.5) * 0.36;
      circle(c, x * r, y * r, r * (0.08 + hash(i + 40) * 0.11));
      c.fill();
    }
  else
    for (const y of [-0.72, -0.1, 0.52]) {
      c.beginPath();
      for (let i = -6; i <= 6; i++) {
        const up = how === 'zigzag' ? (i % 2 ? -0.13 : 0.13) : 0;
        c.lineTo(
          i * 0.19 * r,
          (y + up) * r + (how === 'bands' ? i * i : 0) * -r * 0.004
        );
      }
      c.stroke();
    }
  c.fillStyle = 'rgba(255, 255, 255, 0.45)';
  oval(c, -r * 0.42, -r * 0.62, r * 0.17, r * 0.34, 0.45);
  c.fill();
  c.fillStyle = 'rgba(80, 40, 60, 0.13)';
  c.beginPath();
  c.arc(-r * 0.3, -r * 0.35, r * 1.35, 0, TAU);
  c.rect(-r * 2, -r * 2, r * 4, r * 4);
  c.fill('evenodd');
  c.restore();
}

/** Where the shell will break, as points from left to right. */
const EDGE = [
  [-1, -0.14],
  [-0.72, -0.4],
  [-0.5, -0.1],
  [-0.24, -0.42],
  [0, -0.12],
  [0.26, -0.4],
  [0.5, -0.08],
  [0.74, -0.36],
  [1, -0.12]
] as const;

/** The big egg number `n` with 0 to 9 cracks. */
export function bigEgg(c: Ctx, r: number, n: number, cracks: number): void {
  shell(c, r, n);
  c.save();
  eggPath(c, r);
  c.clip();
  c.lineJoin = c.lineCap = 'round';
  c.strokeStyle = INK;
  c.lineWidth = r * 0.055;
  if (cracks > 0) {
    // From the middle to both sides, one piece for every chick.
    const from = 4 - Math.floor(Math.min(8, cracks) / 2);
    const to = from + Math.min(8, cracks);
    c.beginPath();
    for (let i = from; i <= to; i++) c.lineTo(EDGE[i]![0] * r, EDGE[i]![1] * r);
    c.stroke();
    for (let i = from + 1; i < to; i += 2) {
      c.beginPath();
      c.moveTo(EDGE[i]![0] * r, EDGE[i]![1] * r);
      c.lineTo((EDGE[i]![0] + 0.09) * r, (EDGE[i]![1] - 0.3) * r);
      c.stroke();
    }
  }
  if (cracks >= 6) {
    // Somebody looks out.
    c.fillStyle = INK;
    poly(
      c,
      -r * 0.5,
      -r * 0.1,
      -r * 0.24,
      -r * 0.5,
      r * 0.02,
      -r * 0.44,
      r * 0.26,
      -r * 0.5,
      r * 0.5,
      -r * 0.08,
      r * 0.2,
      r * 0.12,
      -r * 0.2,
      r * 0.1
    );
    c.fill();
    c.fillStyle = '#fff';
    for (const s of [-1, 1]) {
      circle(c, s * r * 0.17, -r * 0.17, r * 0.13);
      c.fill();
    }
    c.fillStyle = INK;
    for (const s of [-1, 1]) {
      circle(c, s * r * 0.17 - r * 0.03, -r * 0.13, r * 0.065);
      c.fill();
    }
  }
  c.restore();
}

/** One half of the big egg's shell, for flying apart. */
export function half(c: Ctx, r: number, n: number, top: boolean): void {
  c.save();
  c.beginPath();
  for (const [x, y] of EDGE) c.lineTo(x * r * 1.05, y * r);
  const y = (top ? -1.5 : 1.2) * r;
  c.lineTo(r * 1.1, y);
  c.lineTo(-r * 1.1, y);
  c.closePath();
  c.clip();
  shell(c, r, n);
  c.restore();
}

/** Light enough to draw a hundred of them; stands on 0, 0. */
export function chick(c: Ctx, r: number, n: number, flap: number): void {
  c.save();
  c.translate(0, -r);
  c.strokeStyle = '#e07b22';
  c.lineWidth = r * 0.14;
  c.lineCap = 'round';
  c.beginPath();
  for (const s of [-1, 1]) {
    c.moveTo(s * r * 0.3, r * 0.8);
    c.lineTo(s * r * 0.34, r * 1.06);
  }
  c.stroke();
  c.fillStyle = ['#ffd84f', '#ffe27a', '#ffcf3d', '#ffe9a0'][n % 4]!;
  for (const s of [-1, 1]) {
    oval(
      c,
      s * r * 0.9,
      r * (0.15 - flap * 0.35),
      r * 0.2,
      r * 0.42,
      s * (-0.35 - flap)
    );
    c.fill();
  }
  circle(c, 0, 0, r * 0.94);
  c.fill();
  poly(
    c,
    -r * 0.2,
    -r * 0.88,
    -r * 0.1,
    -r * 1.25,
    r * 0.03,
    -r * 0.98,
    r * 0.18,
    -r * 1.2,
    r * 0.22,
    -r * 0.86
  );
  c.fill();
  c.fillStyle = 'rgba(200, 110, 20, 0.16)';
  oval(c, 0, r * 0.6, r * 0.66, r * 0.33);
  c.fill();
  c.fillStyle = INK;
  for (const s of [-1, 1]) {
    circle(c, s * r * 0.34, -r * 0.2, r * 0.13);
    c.fill();
  }
  c.fillStyle = '#fff';
  for (const s of [-1, 1]) {
    circle(c, s * r * 0.34 + r * 0.04, -r * 0.25, r * 0.045);
    c.fill();
  }
  c.fillStyle = '#f08a24';
  if (flap > 0.3) {
    poly(c, -r * 0.2, r * 0.02, 0, -r * 0.14, r * 0.2, r * 0.02);
    c.fill();
    c.fillStyle = '#c4591a';
    poly(c, -r * 0.16, r * 0.08, r * 0.16, r * 0.08, 0, r * 0.32);
  } else
    poly(c, -r * 0.2, r * 0.02, 0, -r * 0.13, r * 0.2, r * 0.02, 0, r * 0.18);
  c.fill();
  c.restore();
}

/** The shared face without its mouth, for everyone with a beak or snout. */
function eyes(c: Ctx, r: number, face: Face, time: number): void {
  c.save();
  c.beginPath();
  c.rect(-r * 2, -r * 2, r * 4, r * 4);
  c.rect(-r * 0.42, r * 0.1, r * 0.84, r * 0.6);
  c.clip('evenodd');
  faceOf(c, r, face, time);
  c.restore();
}
function beak(
  c: Ctx,
  r: number,
  y: number,
  open: boolean,
  color: string
): void {
  c.fillStyle = color;
  if (open) {
    c.fillStyle = '#8c2f3a';
    poly(c, -r * 0.8, y, r * 0.8, y, 0, y + r * 1.15);
    c.fill();
    c.fillStyle = color;
  }
  c.beginPath();
  c.moveTo(-r, y + r * 0.1);
  c.quadraticCurveTo(-r * 0.3, y - r * 0.9, 0, y - r * 0.8);
  c.quadraticCurveTo(r * 0.3, y - r * 0.9, r, y + r * 0.1);
  c.quadraticCurveTo(r * 0.3, y + r * 0.1, 0, y + r * (open ? 0.25 : 0.85));
  c.quadraticCurveTo(-r * 0.3, y + r * 0.1, -r, y + r * 0.1);
  c.fill();
}
function feet(c: Ctx, r: number, color: string, wide = 0.4): void {
  c.fillStyle = color;
  for (const s of [-1, 1]) {
    oval(c, s * r * wide, r * 0.95, r * 0.27, r * 0.12);
    c.fill();
  }
}
function legs(c: Ctx, r: number, color: string, from: number): void {
  c.strokeStyle = color;
  c.lineWidth = r * 0.09;
  c.lineCap = 'round';
  c.beginPath();
  for (const s of [-1, 1]) {
    c.moveTo(s * r * 0.2, r * from);
    c.lineTo(s * r * 0.2, r);
    c.lineTo(s * r * 0.36, r);
  }
  c.stroke();
}
/** Arms or wings, up when happy. */
function wings(
  c: Ctx,
  r: number,
  x: number,
  y: number,
  long: number,
  color: string,
  up: boolean
): void {
  c.fillStyle = color;
  for (const s of [-1, 1]) {
    c.save();
    c.translate(s * r * x, r * y);
    c.rotate(s * (up ? -2.3 : -0.35));
    oval(c, 0, r * long * 0.8, r * 0.17, r * long);
    c.fill();
    c.restore();
  }
}
function blob(
  c: Ctx,
  color: string,
  x: number,
  y: number,
  rx: number,
  ry: number
): void {
  c.fillStyle = color;
  oval(c, x, y, rx, ry);
  c.fill();
}
/** A row of spikes along the back of the head. */
function spikes(c: Ctx, r: number, color: string, top: number): void {
  c.fillStyle = color;
  for (let i = -2; i <= 2; i++) {
    const a = i * 0.36;
    const x = Math.sin(a) * r * 0.8;
    const y = r * top + (1 - Math.cos(a)) * r * 0.8;
    poly(
      c,
      x - r * 0.17,
      y + r * 0.12,
      x + Math.sin(a) * r * 0.25,
      y - r * 0.27,
      x + r * 0.17,
      y + r * 0.12
    );
    c.fill();
  }
}
/** A wide snout with nostrils and a mouth. */
function snout(
  c: Ctx,
  r: number,
  color: string,
  w: number,
  y: number,
  teeth: boolean
): void {
  blob(c, color, 0, r * y, r * w, r * 0.24);
  c.fillStyle = INK;
  for (const s of [-1, 1]) {
    circle(c, s * r * 0.12, r * (y - 0.1), r * 0.035);
    c.fill();
  }
  c.strokeStyle = INK;
  c.lineWidth = r * 0.05;
  c.beginPath();
  c.moveTo(-r * w * 0.78, r * (y + 0.02));
  c.quadraticCurveTo(0, r * (y + 0.2), r * w * 0.78, r * (y + 0.02));
  c.stroke();
  if (!teeth) return;
  c.fillStyle = '#fff';
  for (const s of [-1, 1]) {
    const x = s * r * w * 0.5;
    poly(
      c,
      x - r * 0.07,
      r * (y + 0.07),
      x + r * 0.07,
      r * (y + 0.07),
      x,
      r * (y + 0.21)
    );
    c.fill();
  }
}

type Draw = (c: Ctx, r: number, face: Face, time: number) => void;

/** Bodies between -1.4 r and r, in the order of `KINDS`. */
const DRAW: Draw[] = [
  // Pinguin
  (c, r, f, t) => {
    feet(c, r, '#f08a24');
    wings(c, r, 0.68, 0, 0.48, '#2d3a58', f === 'jubelt');
    eggPath(c, r * 0.82);
    c.fillStyle = '#34446a';
    c.fill();
    blob(c, '#fffaf0', 0, r * 0.34, r * 0.56, r * 0.5);
    for (const s of [-1, 1])
      blob(c, '#fffaf0', s * r * 0.24, -r * 0.42, r * 0.32, r * 0.36);
    c.translate(0, -r * 0.4);
    eyes(c, r * 0.82, f, t);
    beak(c, r * 0.2, r * 0.16, f === 'jubelt', '#f59a2b');
  },
  // Krokodil
  (c, r, f, t) => {
    c.fillStyle = '#5c9a35';
    c.beginPath();
    c.moveTo(r * 0.4, r * 0.9);
    c.quadraticCurveTo(r * 1.25, r * 0.95, r * 1.15, r * 0.15);
    c.quadraticCurveTo(r * 0.9, r * 0.5, r * 0.4, r * 0.35);
    c.fill();
    feet(c, r, '#5c9a35', 0.45);
    wings(c, r, 0.66, 0.1, 0.3, '#5c9a35', f === 'jubelt');
    spikes(c, r, '#3f7a24', -0.98);
    eggPath(c, r * 0.8);
    c.fillStyle = '#74b544';
    c.fill();
    blob(c, '#dcedb0', 0, r * 0.42, r * 0.48, r * 0.4);
    for (const s of [-1, 1])
      blob(c, '#74b544', s * r * 0.3, -r * 0.72, r * 0.27, r * 0.27);
    c.translate(0, -r * 0.58);
    eyes(c, r * 0.95, f, t);
    c.translate(0, r * 0.35);
    snout(c, r, '#8cc95a', 0.66, 0, true);
  },
  // Eule
  (c, r, f, t) => {
    feet(c, r, '#f08a24', 0.3);
    wings(c, r, 0.72, 0, 0.45, '#7a4e32', f === 'jubelt');
    c.fillStyle = '#96633f';
    poly(c, -r * 0.7, -r * 1.25, -r * 0.2, -r * 0.85, -r * 0.65, -r * 0.4);
    c.fill();
    poly(c, r * 0.7, -r * 1.25, r * 0.2, -r * 0.85, r * 0.65, -r * 0.4);
    c.fill();
    oval(c, 0, 0, r * 0.82, r * 0.98);
    c.fill();
    blob(c, '#f0d9b4', 0, r * 0.45, r * 0.52, r * 0.46);
    c.fillStyle = '#c08e5e';
    for (const [x, y] of [
      [-0.22, 0.4],
      [0.02, 0.4],
      [0.26, 0.4],
      [-0.1, 0.6],
      [0.14, 0.6]
    ] as const) {
      c.beginPath();
      c.arc(x * r, y * r, r * 0.09, 0, Math.PI);
      c.fill();
    }
    for (const s of [-1, 1])
      blob(c, '#ffe9c4', s * r * 0.31, -r * 0.42, r * 0.36, r * 0.36);
    c.translate(0, -r * 0.33);
    eyes(c, r * 1.05, f, t);
    beak(c, r * 0.15, r * 0.14, f === 'jubelt', '#f5a02b');
  },
  // Schildkröte
  (c, r, f, t) => {
    feet(c, r, '#8fc06a', 0.6);
    wings(c, r, 0.72, 0.25, 0.28, '#8fc06a', f === 'jubelt');
    blob(c, '#2f7a5e', 0, r * 0.2, r * 0.95, r * 0.74);
    c.save();
    oval(c, 0, r * 0.2, r * 0.95, r * 0.74);
    c.clip();
    c.fillStyle = '#4ba381';
    for (const [x, y] of [
      [-0.68, 0],
      [0.68, 0],
      [-0.5, -0.45],
      [0.5, -0.45],
      [-0.62, 0.55],
      [0.62, 0.55]
    ] as const) {
      circle(c, x * r, y * r, r * 0.2);
      c.fill();
    }
    c.restore();
    blob(c, '#f4e3a6', 0, r * 0.5, r * 0.5, r * 0.4);
    blob(c, '#a3d17c', 0, -r * 0.55, r * 0.66, r * 0.6);
    c.translate(0, -r * 0.55);
    faceOf(c, r * 0.85, f, t);
  },
  // Flamingo
  (c, r, f, t) => {
    legs(c, r, '#e0607e', 0.4);
    wings(c, r, 0.5, 0.1, 0.4, '#f0809a', f === 'jubelt');
    blob(c, '#ff9fb2', 0, r * 0.22, r * 0.6, r * 0.42);
    c.strokeStyle = '#ff9fb2';
    c.lineWidth = r * 0.28;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(0, r * 0.1);
    c.bezierCurveTo(r * 0.5, -r * 0.2, -r * 0.4, -r * 0.4, 0, -r * 0.8);
    c.stroke();
    blob(c, '#ff9fb2', 0, -r * 0.88, r * 0.47, r * 0.44);
    c.translate(0, -r * 0.86);
    eyes(c, r * 0.72, f, t);
    beak(c, r * 0.19, r * 0.15, f === 'jubelt', '#fff3e0');
    c.fillStyle = INK;
    if (f !== 'jubelt') {
      poly(c, -r * 0.08, r * 0.2, r * 0.08, r * 0.2, 0, r * 0.34);
      c.fill();
    }
  },
  // Schlange
  (c, r, f, t) => {
    const w = Math.sin(t * 4) * r * 0.05;
    for (const [y, s, col] of [
      [0.74, 0.95, '#d9558a'],
      [0.4, 0.74, '#f07aa8'],
      [0.1, 0.52, '#d9558a']
    ] as const) {
      c.fillStyle = col;
      box(
        c,
        -r * s + w * (1 - y),
        r * y - r * 0.2,
        r * s * 2,
        r * 0.44,
        r * 0.22
      );
      c.fill();
    }
    c.strokeStyle = '#f07aa8';
    c.lineWidth = r * 0.42;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(0, r * 0.1);
    c.quadraticCurveTo(r * 0.2 + w, -r * 0.2, w * 2, -r * 0.6);
    c.stroke();
    c.translate(w * 2, 0);
    if (Math.sin(t * 3) > 0.2) {
      c.strokeStyle = '#d8402f';
      c.lineWidth = r * 0.07;
      c.beginPath();
      c.moveTo(0, -r * 0.35);
      c.lineTo(0, -r * 0.05);
      c.moveTo(-r * 0.1, r * 0.06);
      c.lineTo(0, -r * 0.05);
      c.lineTo(r * 0.1, r * 0.06);
      c.stroke();
    }
    blob(c, '#ff94bd', 0, -r * 0.78, r * 0.68, r * 0.52);
    c.translate(0, -r * 0.8);
    faceOf(c, r * 0.9, f, t);
  },
  // Papagei
  (c, r, f, t) => {
    c.fillStyle = '#2f7fc4';
    poly(c, -r * 0.2, r * 0.3, -r * 0.75, r * 1, -r * 0.1, r * 0.9);
    c.fill();
    feet(c, r, '#8a7a86', 0.28);
    wings(c, r, 0.62, 0, 0.5, '#2f9e5b', f === 'jubelt');
    wings(c, r, 0.6, 0, 0.3, '#ffd04a', f === 'jubelt');
    c.fillStyle = '#ffd04a';
    poly(
      c,
      -r * 0.24,
      -r * 0.95,
      -r * 0.3,
      -r * 1.42,
      0,
      -r * 1.1,
      r * 0.1,
      -r * 1.48,
      r * 0.24,
      -r * 0.95
    );
    c.fill();
    eggPath(c, r * 0.8);
    c.fillStyle = '#e2493a';
    c.fill();
    blob(c, '#ffb08f', 0, r * 0.4, r * 0.42, r * 0.36);
    for (const s of [-1, 1])
      blob(c, '#fff3e6', s * r * 0.27, -r * 0.46, r * 0.27, r * 0.29);
    c.translate(0, -r * 0.38);
    eyes(c, r * 0.85, f, t);
    beak(c, r * 0.25, r * 0.17, f === 'jubelt', '#4b3a4d');
  },
  // Schnabeltier
  (c, r, f, t) => {
    c.save();
    c.translate(r * 0.75, r * 0.55);
    c.rotate(-0.7);
    blob(c, '#6b4a3a', 0, 0, r * 0.52, r * 0.24);
    c.restore();
    feet(c, r, '#e8923a', 0.45);
    wings(c, r, 0.68, 0.1, 0.32, '#7c5743', f === 'jubelt');
    oval(c, 0, r * 0.02, r * 0.78, r * 0.95);
    c.fillStyle = '#8f6650';
    c.fill();
    blob(c, '#dfc0a2', 0, r * 0.52, r * 0.5, r * 0.36);
    c.translate(0, -r * 0.42);
    eyes(c, r * 0.95, f, t);
    c.translate(0, r * 0.38);
    snout(c, r, '#4f5f77', 0.62, 0, false);
  },
  // Pfau
  (c, r, f, t) => {
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = ((i - (n - 1) / 2) / n) * 3.1;
      c.save();
      c.translate(0, r * 0.35);
      c.rotate(a);
      blob(c, i % 2 ? '#2f9e7b' : '#3fb58a', 0, -r * 0.95, r * 0.25, r * 0.68);
      blob(c, '#ffd04a', 0, -r * 1.3, r * 0.17, r * 0.19);
      blob(c, '#24509a', 0, -r * 1.29, r * 0.09, r * 0.11);
      c.restore();
    }
    legs(c, r, '#8a7a86', 0.7);
    eggPath(c, r * 0.62);
    c.fillStyle = '#2d6fc0';
    c.fill();
    blob(c, '#6fb2e8', 0, r * 0.34, r * 0.34, r * 0.24);
    c.translate(0, -r * 0.18);
    eyes(c, r * 0.8, f, t);
    beak(c, r * 0.15, r * 0.13, f === 'jubelt', '#f59a2b');
  },
  // Strauß
  (c, r, f, t) => {
    legs(c, r, '#e8a48c', 0.4);
    c.strokeStyle = '#f0c0a8';
    c.lineWidth = r * 0.22;
    c.beginPath();
    c.moveTo(0, r * 0.2);
    c.lineTo(0, -r * 0.8);
    c.stroke();
    wings(c, r, 0.55, 0.05, 0.4, '#fffaf0', f === 'jubelt');
    for (const [x, y] of [
      [-0.42, 0.2],
      [0.42, 0.2],
      [-0.2, 0.4],
      [0.2, 0.4],
      [0, 0.12]
    ] as const)
      blob(c, '#4b3a4d', x * r, y * r, r * 0.36, r * 0.32);
    blob(c, '#fffaf0', 0, -r * 0.16, r * 0.3, r * 0.12);
    c.strokeStyle = '#4b3a4d';
    c.lineWidth = r * 0.06;
    c.beginPath();
    for (const x of [-0.2, 0, 0.2]) {
      c.moveTo(x * r * 0.6, -r * 1.2);
      c.lineTo(x * r * 1.3, -r * 1.48);
    }
    c.stroke();
    blob(c, '#f0c0a8', 0, -r * 0.9, r * 0.48, r * 0.42);
    c.translate(0, -r * 0.9);
    eyes(c, r * 0.8, f, t);
    beak(c, r * 0.22, r * 0.17, f === 'jubelt', '#f59a2b');
  },
  // Dino
  (c, r, f, t) => {
    c.fillStyle = '#8460b8';
    c.beginPath();
    c.moveTo(-r * 0.3, r * 0.92);
    c.quadraticCurveTo(-r * 1.2, r, -r * 1.3, r * 0.2);
    c.quadraticCurveTo(-r * 0.95, r * 0.55, -r * 0.4, r * 0.2);
    c.fill();
    feet(c, r, '#8460b8', 0.42);
    spikes(c, r, '#ff9a4a', -1.08);
    oval(c, 0, r * 0.3, r * 0.62, r * 0.64);
    c.fillStyle = '#9b78cf';
    c.fill();
    wings(c, r, 0.55, 0.2, 0.2, '#8460b8', f === 'jubelt');
    blob(c, '#e9dcfa', 0, r * 0.45, r * 0.4, r * 0.4);
    c.fillStyle = '#9b78cf';
    box(c, -r * 0.74, -r * 1.12, r * 1.48, r * 1.1, r * 0.46);
    c.fill();
    c.translate(0, -r * 0.6);
    faceOf(c, r * 0.98, f, t);
    c.fillStyle = '#fff';
    if (f !== 'jubelt')
      for (const s of [-1, 1]) {
        poly(
          c,
          s * r * 0.1 - r * 0.05,
          r * 0.31,
          s * r * 0.1 + r * 0.05,
          r * 0.31,
          s * r * 0.1,
          r * 0.43
        );
        c.fill();
      }
  },
  // Drache
  (c, r, f, t) => {
    const beat = Math.sin(t * 9) * 0.18;
    for (const s of [-1, 1]) {
      c.save();
      c.scale(s, 1);
      c.translate(r * 0.4, 0);
      c.rotate(-0.25 + beat);
      c.fillStyle = '#ffb14a';
      c.beginPath();
      c.moveTo(0, r * 0.3);
      c.lineTo(r * 0.3, -r * 0.75);
      c.lineTo(r * 1.05, -r * 0.65);
      c.quadraticCurveTo(r * 0.8, -r * 0.35, r * 0.9, -r * 0.05);
      c.quadraticCurveTo(r * 0.6, -r * 0.1, r * 0.55, r * 0.25);
      c.quadraticCurveTo(r * 0.3, r * 0.1, 0, r * 0.3);
      c.fill();
      c.restore();
    }
    feet(c, r, '#b8322a', 0.42);
    c.fillStyle = '#ffe3a0';
    for (const s of [-1, 1]) {
      poly(
        c,
        s * r * 0.2,
        -r * 0.95,
        s * r * 0.5,
        -r * 1.45,
        s * r * 0.55,
        -r * 0.8
      );
      c.fill();
    }
    oval(c, 0, r * 0.3, r * 0.6, r * 0.64);
    c.fillStyle = '#d8402f';
    c.fill();
    blob(c, '#ffd36b', 0, r * 0.45, r * 0.38, r * 0.4);
    blob(c, '#e0503d', 0, -r * 0.5, r * 0.74, r * 0.62);
    c.translate(0, -r * 0.55);
    faceOf(c, r * 0.98, f, t);
    c.fillStyle = INK;
    for (const s of [-1, 1]) {
      circle(c, s * r * 0.06, r * 0.13, r * 0.03);
      c.fill();
    }
  }
];

/** Height and size of the face of each kind, for the glasses. */
const EYES = [
  [-0.4, 0.82],
  [-0.58, 0.95],
  [-0.33, 1.05],
  [-0.55, 0.85],
  [-0.86, 0.72],
  [-0.8, 0.9],
  [-0.38, 0.85],
  [-0.42, 0.95],
  [-0.18, 0.8],
  [-0.9, 0.8],
  [-0.6, 0.98],
  [-0.55, 0.98]
] as const;

/** Friend number `n` with feet on 0, 0; about 2.4 r high. */
export function animal(
  c: Ctx,
  r: number,
  n: number,
  face: Face,
  time: number
): void {
  const { kind, outfit } = friend(n);
  c.save();
  c.translate(0, -r);
  c.save();
  DRAW[kind]!(c, r, face, time);
  c.restore();
  if (outfit === 1) {
    const top = -r * 1.02;
    c.fillStyle = ['#ffd36b', '#4f7f2e', '#5f86b8'][n % 3]!;
    poly(c, -r * 0.36, top, 0, top - r * 0.75, r * 0.36, top);
    c.fill();
    c.fillStyle = '#fffaf0';
    circle(c, 0, top - r * 0.75, r * 0.13);
    c.fill();
    c.fillRect(-r * 0.36, top - r * 0.1, r * 0.72, r * 0.12);
  } else if (outfit === 2) {
    const [y, q] = EYES[kind]!;
    c.translate(0, r * (y - q * 0.09));
    c.fillStyle = INK;
    for (const s of [-1, 1]) {
      box(
        c,
        s * r * q * 0.31 - r * q * 0.25,
        -r * q * 0.17,
        r * q * 0.5,
        r * q * 0.36,
        r * q * 0.13
      );
      c.fill();
    }
    c.fillRect(-r * q * 0.2, -r * q * 0.13, r * q * 0.4, r * q * 0.09);
    c.fillStyle = 'rgba(255, 255, 255, 0.55)';
    for (const s of [-1, 1]) {
      const x = s * r * q * 0.31;
      poly(
        c,
        x - r * q * 0.13,
        r * q * 0.08,
        x - r * q * 0.02,
        -r * q * 0.1,
        x + r * q * 0.05,
        -r * q * 0.1,
        x - r * q * 0.06,
        r * q * 0.08
      );
      c.fill();
    }
  } else if (outfit === 3) crown(c, 0, -r * 0.92, r * 0.55);
  c.restore();
}

/** `x`, `y` is the middle of its lower rim. */
export function crown(c: Ctx, x: number, y: number, r: number): void {
  c.save();
  c.translate(x, y);
  c.fillStyle = '#ffd36b';
  c.strokeStyle = '#d59413';
  c.lineWidth = r * 0.1;
  c.lineJoin = 'round';
  poly(
    c,
    -r,
    0,
    -r * 1.2,
    -r * 1.23,
    -r * 0.53,
    -r * 0.6,
    0,
    -r * 1.53,
    r * 0.53,
    -r * 0.6,
    r * 1.2,
    -r * 1.23,
    r,
    0
  );
  c.fill();
  c.stroke();
  c.fillStyle = '#d8402f';
  circle(c, 0, -r * 0.4, r * 0.18);
  c.fill();
  c.restore();
}
