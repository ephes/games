import {
  box,
  circle,
  type Ctx,
  down,
  across,
  label,
  oval,
  poly
} from '../../core/paint.ts';
import { type Face, faceOf } from '../../core/face.ts';
import type { Skin } from './skins.ts';

/**
 * Everything that stands on the table, drawn in table units: x to the right,
 * y down, and the foot of each thing at 0, 0. A lane is two units wide.
 */

const SPECKS = Array.from({ length: 30 }, (_, i) => {
  // Evenly spread over a ball.
  const y = 1 - ((i + 0.5) / 30) * 2;
  const r = Math.sqrt(1 - y * y);
  const a = i * 2.39996;
  return { x: Math.cos(a) * r, y, z: Math.sin(a) * r, i };
});

export interface DumplingPose {
  skin: Skin;
  /** How far it has rolled, in radians. */
  roll: number;
  face: Face;
  time: number;
  /** 0 round to 1 flat. */
  flat?: number;
  lean?: number;
}

export function dumpling(c: Ctx, r: number, p: DumplingPose): void {
  const { skin, face, time, roll } = p;
  const flat = p.flat ?? 0;
  c.save();
  c.rotate((p.lean ?? 0) * 0.25);
  c.scale(1 + flat * 0.45, 1 - flat * 0.55);
  c.translate(0, -r);
  const g = c.createRadialGradient(
    -r * 0.35,
    -r * 0.45,
    r * 0.1,
    0,
    0,
    r * 1.05
  );
  g.addColorStop(0, skin.light);
  g.addColorStop(0.55, skin.mid);
  g.addColorStop(1, skin.dark);
  circle(c, 0, 0, r);
  c.fillStyle = g;
  c.fill();
  c.save();
  c.clip();
  const cos = Math.cos(roll);
  const sin = Math.sin(roll);
  for (const s of SPECKS) {
    const y = s.y * cos - s.z * sin;
    const z = s.y * sin + s.z * cos;
    if (z < 0.05) continue;
    c.globalAlpha = Math.min(1, z * 1.6) * 0.75;
    c.fillStyle = skin.specks[s.i % skin.specks.length]!;
    const size = r * (0.05 + (s.i % 3) * 0.022);
    oval(
      c,
      s.x * r * 0.96,
      y * r * 0.96,
      size * 1.25,
      size * Math.max(0.35, z),
      s.i
    );
    c.fill();
  }
  c.globalAlpha = 0.5;
  c.fillStyle = '#fff';
  oval(c, -r * 0.42, -r * 0.58, r * 0.26, r * 0.13, -0.6);
  c.fill();
  c.restore();
  faceOf(c, r, face, time);
  hat(c, r, skin, time);
  c.restore();
}

function hat(c: Ctx, r: number, skin: Skin, time: number): void {
  c.save();
  c.translate(0, -r * 0.93);
  c.rotate(Math.sin(time * 5) * 0.06);
  const w = r;
  switch (skin.hat) {
    case 'petersilie':
      c.strokeStyle = '#4f7f2e';
      c.lineWidth = w * 0.06;
      c.beginPath();
      c.moveTo(0, w * 0.06);
      c.quadraticCurveTo(w * 0.03, -w * 0.15, -w * 0.02, -w * 0.3);
      c.stroke();
      for (const [x, y, s] of [
        [-0.2, -0.24, 0.14],
        [0.17, -0.28, 0.15],
        [-0.03, -0.44, 0.17],
        [-0.12, -0.34, 0.12],
        [0.1, -0.4, 0.12]
      ] as const) {
        c.fillStyle = s > 0.13 ? '#74a83f' : '#5b9134';
        circle(c, x * w, y * w, s * w);
        c.fill();
      }
      break;
    case 'butter':
      c.fillStyle = '#ffe27a';
      poly(
        c,
        -w * 0.3,
        w * 0.02,
        w * 0.12,
        w * 0.12,
        w * 0.34,
        -w * 0.02,
        -w * 0.06,
        -w * 0.1
      );
      c.fill();
      c.fillStyle = '#f5c842';
      poly(
        c,
        -w * 0.3,
        w * 0.02,
        w * 0.12,
        w * 0.12,
        w * 0.12,
        w * 0.27,
        -w * 0.3,
        w * 0.16
      );
      c.fill();
      c.fillStyle = '#e0ac2c';
      poly(
        c,
        w * 0.34,
        -w * 0.02,
        w * 0.12,
        w * 0.12,
        w * 0.12,
        w * 0.27,
        w * 0.34,
        w * 0.11
      );
      c.fill();
      break;
    case 'speck':
      c.strokeStyle = '#c23b3b';
      c.lineWidth = w * 0.2;
      c.beginPath();
      c.moveTo(-w * 0.36, w * 0.1);
      c.bezierCurveTo(
        -w * 0.2,
        -w * 0.3,
        w * 0.1,
        w * 0.2,
        w * 0.36,
        -w * 0.14
      );
      c.stroke();
      c.strokeStyle = '#ffd9c7';
      c.lineWidth = w * 0.06;
      c.stroke();
      break;
    case 'mohn':
      c.fillStyle = '#3a3346';
      for (let i = 0; i < 16; i++) {
        const a = i * 2.4;
        const q = Math.sqrt(i / 16) * w * 0.42;
        circle(
          c,
          Math.cos(a) * q,
          w * 0.05 + Math.sin(a) * q * 0.32,
          w * 0.035
        );
        c.fill();
      }
      c.fillStyle = '#ffe9a8';
      c.beginPath();
      c.moveTo(-w * 0.18, w * 0.05);
      c.quadraticCurveTo(0, -w * 0.32, w * 0.18, w * 0.05);
      c.fill();
      break;
    case 'pflaume':
      c.fillStyle = '#5b2a63';
      oval(c, 0, -w * 0.1, w * 0.2, w * 0.24, 0.3);
      c.fill();
      c.fillStyle = '#74a83f';
      oval(c, w * 0.16, -w * 0.36, w * 0.17, w * 0.07, -0.5);
      c.fill();
      break;
    case 'schleife':
      c.fillStyle = '#fff6d2';
      for (const s of [-1, 1]) {
        poly(c, 0, 0, s * w * 0.38, -w * 0.24, s * w * 0.38, w * 0.14);
        c.fill();
      }
      c.fillStyle = '#ffd36b';
      circle(c, 0, -w * 0.02, w * 0.1);
      c.fill();
      break;
    case 'chili':
      c.strokeStyle = '#d8301c';
      c.lineWidth = w * 0.18;
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(w * 0.04, -w * 0.34, w * 0.3, -w * 0.44);
      c.stroke();
      c.strokeStyle = '#4f7f2e';
      c.lineWidth = w * 0.08;
      c.beginPath();
      c.moveTo(0, w * 0.06);
      c.lineTo(-w * 0.06, w * -0.04);
      c.stroke();
      break;
    case 'krone':
      c.fillStyle = '#e8413a';
      box(c, -w * 0.3, w * 0.0, w * 0.6, w * 0.12, w * 0.03);
      c.fill();
      c.fillStyle = '#fff2a8';
      poly(
        c,
        -w * 0.34,
        w * 0.02,
        -w * 0.38,
        -w * 0.36,
        -w * 0.17,
        -w * 0.16,
        0,
        -w * 0.44,
        w * 0.17,
        -w * 0.16,
        w * 0.38,
        -w * 0.36,
        w * 0.34,
        w * 0.02
      );
      c.fill();
  }
  c.restore();
}

export function shadow(c: Ctx, rx: number, a = 0.28): void {
  c.fillStyle = `rgba(58, 31, 61, ${a})`;
  oval(c, 0, 0, rx, rx * 0.26);
  c.fill();
}

// --- Obstacles ---------------------------------------------------------------

const CUPS = [
  ['#fdf8ee', '#d9cdbb', '#d8402f'],
  ['#8fc4cf', '#4f8f9f', '#fdf8ee'],
  ['#f2b6a0', '#c5745f', '#fdf8ee']
] as const;

export function cup(c: Ctx, look: number): void {
  const [light, dark, band] = CUPS[look % CUPS.length]!;
  shadow(c, 1.05);
  c.strokeStyle = dark;
  c.lineWidth = 0.17;
  c.beginPath();
  c.ellipse(0.86, -0.85, 0.3, 0.36, 0, -1.6, 1.8);
  c.stroke();
  c.fillStyle = across(c, -0.85, 0.85, light, light, dark);
  c.beginPath();
  c.moveTo(-0.85, -1.6);
  c.bezierCurveTo(-0.82, -0.5, -0.6, -0.06, -0.42, 0);
  c.lineTo(0.42, 0);
  c.bezierCurveTo(0.6, -0.06, 0.82, -0.5, 0.85, -1.6);
  c.closePath();
  c.fill();
  c.fillStyle = band;
  for (let i = 0; i < 5; i++) {
    circle(
      c,
      -0.56 + i * 0.28,
      -1.12 + Math.sin((i / 4) * Math.PI) * 0.09,
      0.1
    );
    c.fill();
  }
  c.fillStyle = dark;
  oval(c, 0, -1.6, 0.85, 0.2);
  c.fill();
  c.fillStyle = '#6b3a22';
  oval(c, 0, -1.575, 0.74, 0.145);
  c.fill();
  c.fillStyle = '#a8683c';
  oval(c, -0.15, -1.59, 0.32, 0.06);
  c.fill();
}

export function mill(c: Ctx): void {
  shadow(c, 0.85);
  const wood = across(c, -0.6, 0.6, '#b9773f', '#e0a566', '#7a4522');
  c.fillStyle = wood;
  c.beginPath();
  c.moveTo(-0.6, 0);
  c.bezierCurveTo(-0.62, -0.7, -0.25, -0.8, -0.32, -1.25);
  c.bezierCurveTo(-0.36, -1.5, -0.5, -1.5, -0.46, -1.72);
  c.lineTo(0.46, -1.72);
  c.bezierCurveTo(0.5, -1.5, 0.36, -1.5, 0.32, -1.25);
  c.bezierCurveTo(0.25, -0.8, 0.62, -0.7, 0.6, 0);
  c.closePath();
  c.fill();
  c.fillStyle = 'rgba(74, 38, 20, 0.5)';
  box(c, -0.57, -0.3, 1.14, 0.1, 0.05);
  c.fill();
  c.fillStyle = across(c, -0.5, 0.5, '#c9c2ba', '#fffaf0', '#8b8279');
  box(c, -0.46, -1.86, 0.92, 0.16, 0.05);
  c.fill();
  c.fillStyle = wood;
  c.beginPath();
  c.moveTo(-0.46, -1.86);
  c.bezierCurveTo(-0.5, -2.35, 0.5, -2.35, 0.46, -1.86);
  c.fill();
  c.fillStyle = '#d8402f';
  circle(c, 0, -2.34, 0.14);
  c.fill();
}

export function jam(c: Ctx, look: number): void {
  const [light, dark] =
    look % 2 ? ['#e8504a', '#8f1f2c'] : ['#f3a43a', '#b35a12'];
  shadow(c, 0.95);
  c.fillStyle = across(c, -0.78, 0.78, dark!, light!, dark!);
  box(c, -0.78, -1.42, 1.56, 1.42, 0.24);
  c.fill();
  c.fillStyle = 'rgba(255, 255, 255, 0.4)';
  box(c, -0.62, -1.25, 0.14, 0.95, 0.07);
  c.fill();
  c.fillStyle = '#fffaf0';
  box(c, -0.44, -1.06, 0.98, 0.66, 0.08);
  c.fill();
  c.fillStyle = dark!;
  for (const [x, y] of [
    [-0.12, -0.78],
    [0.14, -0.68],
    [0.16, -0.86]
  ] as const) {
    circle(c, x + 0.02, y, 0.13);
    c.fill();
  }
  // Cloth over the lid.
  c.fillStyle = '#fffaf0';
  c.beginPath();
  c.moveTo(-0.86, -1.36);
  for (let i = 0; i < 6; i++)
    c.quadraticCurveTo(
      -0.86 + (i + 0.5) * 0.287,
      -1.22,
      -0.86 + (i + 1) * 0.287,
      -1.36
    );
  c.lineTo(0.7, -1.72);
  c.lineTo(-0.7, -1.72);
  c.closePath();
  c.fill();
  c.fillStyle = 'rgba(216, 64, 47, 0.75)';
  for (let i = 0; i < 4; i++) {
    const x = -0.62 + i * 0.4;
    poly(c, x, -1.72, x + 0.18, -1.72, x + 0.22, -1.33, x - 0.02, -1.33);
    c.fill();
  }
  box(c, -0.72, -1.55, 1.44, 0.08, 0.04);
  c.fill();
}

/** Cups on cups, twice as high as a cake; only a jelly carries over it. */
export function tower(c: Ctx, look: number): void {
  shadow(c, 1.15);
  const mug = (x: number, y: number, n: number): void => {
    const [light, dark, band] = CUPS[(look + n) % CUPS.length]!;
    c.save();
    c.translate(x, y);
    c.strokeStyle = dark;
    c.lineWidth = 0.11;
    c.beginPath();
    c.arc(0.42, -0.36, 0.17, -1.5, 1.6);
    c.stroke();
    c.fillStyle = across(c, -0.45, 0.45, light, light, dark);
    box(c, -0.44, -0.72, 0.88, 0.72, [0.05, 0.05, 0.2, 0.2]);
    c.fill();
    c.fillStyle = band;
    box(c, -0.44, -0.47, 0.88, 0.15);
    c.fill();
    c.fillStyle = dark;
    oval(c, 0, -0.72, 0.44, 0.09);
    c.fill();
    c.restore();
  };
  mug(-0.48, 0, 0);
  mug(0.48, 0, 1);
  mug(0, -0.74, 2);
  mug(0, -1.48, 1);
}

/** A trembling jelly. `press` is 1 right after somebody bounced off. */
export function jelly(c: Ctx, time: number, look: number, press = 0): void {
  shadow(c, 1.1);
  c.fillStyle = '#fffaf0';
  oval(c, 0, -0.05, 1.05, 0.22);
  c.fill();
  const [light, mid, dark] = [
    ['#ff9aa8', '#e8335a', '#a3123a'],
    ['#ffe58a', '#f7a823', '#c26a0a'],
    ['#c9f08a', '#6fb52e', '#3f7a1c']
  ][look % 3]!;
  c.save();
  const beat = Math.sin(time * 9 + look) * 0.05;
  c.scale(1 + press * 0.25 - beat, 1 - press * 0.5 + beat);
  c.transform(1, 0, Math.sin(time * 7 + look) * 0.07, 1, 0, 0);
  c.globalAlpha *= 0.93;
  c.fillStyle = down(c, -1.05, 0, light!, mid!, dark!);
  c.beginPath();
  c.moveTo(-0.92, -0.08);
  c.bezierCurveTo(-0.82, -0.5, -0.72, -0.95, -0.42, -1.02);
  c.quadraticCurveTo(0, -1.14, 0.42, -1.02);
  c.bezierCurveTo(0.72, -0.95, 0.82, -0.5, 0.92, -0.08);
  c.quadraticCurveTo(0, 0.16, -0.92, -0.08);
  c.fill();
  c.strokeStyle = 'rgba(255, 255, 255, 0.4)';
  c.lineWidth = 0.07;
  c.lineCap = 'round';
  c.beginPath();
  for (const x of [-0.5, -0.17, 0.17, 0.5]) {
    c.moveTo(x * 0.75, -0.9);
    c.quadraticCurveTo(x * 1.25, -0.5, x * 1.4, -0.12);
  }
  c.stroke();
  c.fillStyle = 'rgba(255, 255, 255, 0.75)';
  oval(c, -0.32, -0.86, 0.2, 0.07, -0.3);
  c.fill();
  // A dab of cream.
  c.fillStyle = '#fffaf0';
  for (const [x, y, q] of [
    [-0.16, -1.06, 0.16],
    [0.16, -1.06, 0.16],
    [0, -1.2, 0.17]
  ] as const) {
    circle(c, x, y, q);
    c.fill();
  }
  c.restore();
}

/** The big cake at the end of a table, as wide as all three lanes. */
export function torte(c: Ctx, time: number): void {
  shadow(c, 3.6, 0.35);
  c.fillStyle = '#e4d9c8';
  oval(c, 0, -0.06, 3.5, 0.42);
  c.fill();
  const tiers = [
    [3.1, 0, 1.7, '#e87f9a', '#c9506f'],
    [2.2, -1.7, 1.45, '#fff3dc', '#e3cfae'],
    [1.3, -3.15, 1.25, '#8fc4cf', '#5f9dab']
  ] as const;
  for (const [w, y, h, light, dark] of tiers) {
    c.fillStyle = across(c, -w, w, dark, light, light, dark);
    box(c, -w, y - h, 2 * w, h, [0.12, 0.12, 0.25, 0.25]);
    c.fill();
    // Layers of filling, then icing that runs down.
    c.fillStyle = 'rgba(110, 50, 40, 0.28)';
    box(c, -w, y - h * 0.42, 2 * w, 0.14);
    c.fill();
    c.fillStyle = '#fffaf0';
    oval(c, 0, y - h, w, 0.24);
    c.fill();
    const n = Math.round(w * 4);
    for (let i = 0; i < n; i++) {
      const x = -w + ((i + 0.5) * 2 * w) / n;
      box(
        c,
        x - w / n,
        y - h - 0.02,
        (2 * w) / n,
        0.3 + ((i * 7) % 5) * 0.09,
        w / n
      );
      c.fill();
    }
    c.fillStyle = '#d8402f';
    for (let i = 0; i < n; i += 2) {
      circle(c, -w + ((i + 1) * 2 * w) / n, y - h - 0.1, 0.17);
      c.fill();
    }
  }
  // Candles.
  for (const x of [-0.75, 0, 0.75]) {
    c.fillStyle = '#ffd36b';
    box(c, x - 0.09, -5.25, 0.18, 0.85, 0.05);
    c.fill();
    c.fillStyle = '#ff9d2e';
    const f = Math.sin(time * 11 + x * 5) * 0.05;
    c.beginPath();
    c.moveTo(x + f, -5.8);
    c.quadraticCurveTo(x + 0.2, -5.4, x, -5.25);
    c.quadraticCurveTo(x - 0.2, -5.4, x + f, -5.8);
    c.fill();
  }
}

/** Lies across the lane; jump over it. */
export function cucumber(c: Ctx, look: number): void {
  c.save();
  c.scale(1, 0.9);
  shadow(c, 1.06, 0.32);
  if (look % 2) {
    // A crusty loaf instead.
    c.fillStyle = down(c, -0.66, 0, '#f0b65e', '#c37a2c', '#7d4214');
    box(c, -1.02, -0.64, 2.04, 0.66, 0.32);
    c.fill();
    c.strokeStyle = '#ffe3a6';
    c.lineWidth = 0.1;
    c.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      c.beginPath();
      c.moveTo(-0.74 + i * 0.34, -0.5);
      c.quadraticCurveTo(-0.6 + i * 0.34, -0.4, -0.58 + i * 0.34, -0.22);
      c.stroke();
    }
  } else {
    c.fillStyle = down(c, -0.6, 0, '#9ccc5a', '#4f8a34', '#275223');
    box(c, -1.02, -0.6, 2.04, 0.62, 0.3);
    c.fill();
    c.strokeStyle = 'rgba(222, 243, 170, 0.55)';
    c.lineWidth = 0.05;
    c.beginPath();
    for (const y of [-0.46, -0.32]) {
      c.moveTo(-0.85, y);
      c.lineTo(0.85, y);
    }
    c.stroke();
    c.fillStyle = 'rgba(28, 64, 26, 0.6)';
    for (let i = 0; i < 9; i++) {
      circle(c, -0.82 + i * 0.205, -0.22 - (i % 3) * 0.11, 0.035);
      c.fill();
    }
  }
  c.restore();
}

/** One third of a wooden spoon lying on two egg cups; get flat below it. */
export function spoon(c: Ctx, lane: number): void {
  const top = -1.35;
  if (lane !== 0) {
    const x = lane * 0.92;
    c.save();
    c.translate(x, 0);
    shadow(c, 0.5);
    c.fillStyle = across(c, -0.35, 0.35, '#8fc4cf', '#d8f0f2', '#4f8f9f');
    c.beginPath();
    c.moveTo(-0.32, 0);
    c.quadraticCurveTo(-0.08, -0.3, -0.12, -0.5);
    c.quadraticCurveTo(-0.4, -0.7, -0.38, top + 0.1);
    c.lineTo(0.38, top + 0.1);
    c.quadraticCurveTo(0.4, -0.7, 0.12, -0.5);
    c.quadraticCurveTo(0.08, -0.3, 0.32, 0);
    c.fill();
    c.restore();
  } else {
    c.fillStyle = 'rgba(58, 31, 61, 0.18)';
    oval(c, 0, 0, 1.1, 0.18);
    c.fill();
  }
  c.fillStyle = down(c, top - 0.2, top + 0.22, '#e8b878', '#c08848', '#8a5526');
  if (lane < 1) {
    box(
      c,
      -1.03 + (lane < 0 ? -0.15 : 0),
      top - 0.16,
      2.08 + (lane < 0 ? 0.15 : 0),
      0.32,
      lane < 0 ? [0.16, 0, 0, 0.16] : 0
    );
    c.fill();
  } else {
    box(c, -1.03, top - 0.16, 0.9, 0.32);
    c.fill();
    oval(c, 0.42, top, 0.86, 0.4);
    c.fill();
    c.fillStyle = 'rgba(110, 62, 24, 0.4)';
    oval(c, 0.46, top + 0.02, 0.64, 0.25);
    c.fill();
  }
  // A cloth hangs down, so that the way below looks low.
  c.fillStyle = '#d8402f';
  c.beginPath();
  c.moveTo(-0.62, top + 0.1);
  c.lineTo(-0.62, top + 0.52);
  for (let i = 0; i < 4; i++)
    c.quadraticCurveTo(
      -0.62 + (i + 0.5) * 0.31,
      top + 0.68,
      -0.62 + (i + 1) * 0.31,
      top + 0.52
    );
  c.lineTo(0.62, top + 0.1);
  c.fill();
  c.fillStyle = '#fffaf0';
  box(c, -0.62, top + 0.26, 1.24, 0.1);
  c.fill();
}

// --- Things to collect ---------------------------------------------------------

export function pea(c: Ctx, time: number, look: number): void {
  const r = 0.27;
  c.save();
  c.translate(0, -0.42 + Math.sin(time * 4 + look) * 0.05);
  const g = c.createRadialGradient(-0.09, -0.1, 0.02, 0, 0, r);
  g.addColorStop(0, '#e6f7a8');
  g.addColorStop(0.45, '#93c83e');
  g.addColorStop(1, '#4b7f22');
  circle(c, 0, 0, r);
  c.fillStyle = g;
  c.fill();
  c.restore();
}

export function lid(c: Ctx): void {
  c.fillStyle = across(c, -0.7, 0.7, '#8b97a3', '#f4f8fb', '#7b8793');
  c.beginPath();
  c.moveTo(-0.7, -0.3);
  c.quadraticCurveTo(-0.6, -0.95, 0, -0.98);
  c.quadraticCurveTo(0.6, -0.95, 0.7, -0.3);
  c.closePath();
  c.fill();
  box(c, -0.78, -0.36, 1.56, 0.15, 0.07);
  c.fill();
  c.fillStyle = '#d8402f';
  circle(c, 0, -1.08, 0.16);
  c.fill();
}

export function magnet(c: Ctx): void {
  c.lineCap = 'butt';
  c.lineWidth = 0.3;
  c.strokeStyle = '#d8402f';
  c.beginPath();
  c.moveTo(-0.38, -0.55);
  c.arc(0, -0.75, 0.38, Math.PI, 0);
  c.lineTo(0.38, -0.55);
  c.stroke();
  c.strokeStyle = '#f4f8fb';
  c.beginPath();
  c.moveTo(-0.38, -0.55);
  c.lineTo(-0.38, -0.3);
  c.moveTo(0.38, -0.55);
  c.lineTo(0.38, -0.3);
  c.stroke();
}

// --- Plates with answers -----------------------------------------------------------

export function plate(c: Ctx, text: string, rim: string, glow = 0): void {
  shadow(c, 0.8);
  c.fillStyle = '#8a5526';
  box(c, -0.5, -0.2, 1, 0.2, 0.06);
  c.fill();
  c.save();
  c.translate(0, -1.02);
  if (glow > 0) {
    c.fillStyle = `rgba(255, 211, 107, ${glow * 0.7})`;
    circle(c, 0, 0, 1.16);
    c.fill();
  }
  circle(c, 0, 0, 0.93);
  c.fillStyle = '#e4d9c8';
  c.fill();
  circle(c, 0, -0.025, 0.91);
  c.fillStyle = rim;
  c.fill();
  circle(c, 0, -0.025, 0.77);
  c.fillStyle = '#fffaf0';
  c.fill();
  c.lineWidth = 0.02;
  c.strokeStyle = 'rgba(58, 31, 61, 0.16)';
  circle(c, 0, -0.025, 0.7);
  c.stroke();
  label(c, text, 0, -0.02, text.length > 2 ? 0.7 : 0.88, '#3a1f3d');
  c.restore();
}

// --- Twists of the tables ------------------------------------------------------

/** Rolls towards the dumpling. */
export function apple(c: Ctx, turn: number, look: number): void {
  const r = 0.82;
  const [light, mid, dark] =
    look % 3
      ? ['#ff8a6b', '#d8302f', '#8a1526']
      : ['#eaf28c', '#9cc43a', '#4f7f22'];
  shadow(c, 0.95);
  c.save();
  c.translate(0, -r);
  const g = c.createRadialGradient(-0.28, -0.34, 0.08, 0, 0, r * 1.05);
  g.addColorStop(0, light!);
  g.addColorStop(0.5, mid!);
  g.addColorStop(1, dark!);
  circle(c, 0, 0, r);
  c.fillStyle = g;
  c.fill();
  c.clip();
  // Stalk, blossom end and a light patch come over the top and go below.
  for (const [at, col, size] of [
    [0, '#5a3218', 0.13],
    [1.6, 'rgba(255, 240, 190, 0.65)', 0.2],
    [Math.PI, '#3d2412', 0.09],
    [4.5, 'rgba(255, 240, 190, 0.65)', 0.16]
  ] as const) {
    const a = turn + at;
    if (Math.cos(a) < 0) continue;
    c.fillStyle = col;
    oval(c, 0.05, Math.sin(a) * r * 0.9, size * 1.5, size * Math.cos(a));
    c.fill();
  }
  c.fillStyle = 'rgba(255, 255, 255, 0.55)';
  oval(c, -0.3, -0.42, 0.18, 0.1, -0.6);
  c.fill();
  c.restore();
}

/** What a giant hunts: a golden pot that would rather stay where it is. */
export function pot(c: Ctx, time: number, face: Face): void {
  c.fillStyle = `rgba(255, 214, 90, ${0.34 + Math.sin(time * 6) * 0.1})`;
  circle(c, 0, -1.15, 1.75);
  c.fill();
  shadow(c, 1.1);
  const gold = across(
    c,
    -0.95,
    0.95,
    '#f7b733',
    '#fff0a0',
    '#ffcf3f',
    '#b97a12'
  );
  c.lineCap = 'round';
  c.strokeStyle = '#c98a1c';
  c.lineWidth = 0.2;
  c.beginPath();
  c.arc(0.95, -1.1, 0.42, -1.5, 1.6);
  c.stroke();
  c.fillStyle = '#e0a526';
  poly(c, -0.7, -0.75, -1.5, -1.62, -1.2, -1.7, -0.65, -1.25);
  c.fill();
  c.fillStyle = gold;
  c.beginPath();
  c.moveTo(-0.5, 0);
  c.bezierCurveTo(-1.25, -0.4, -1.1, -1.6, -0.55, -1.85);
  c.lineTo(0.55, -1.85);
  c.bezierCurveTo(1.1, -1.6, 1.25, -0.4, 0.5, 0);
  c.closePath();
  c.fill();
  c.fillStyle = '#e0a526';
  box(c, -0.62, -1.95, 1.24, 0.17, 0.08);
  c.fill();
  c.fillStyle = gold;
  c.beginPath();
  c.moveTo(-0.52, -1.95);
  c.quadraticCurveTo(0, -2.45, 0.52, -1.95);
  c.fill();
  c.fillStyle = '#d8402f';
  circle(c, 0, -2.3, 0.15);
  c.fill();
  c.save();
  c.translate(0, -0.92);
  faceOf(c, 0.92, face, time);
  c.restore();
}

/** Light above a pot, seen over everything in front; an arrow if it is next. */
export function beam(c: Ctx, time: number, arrow: number): void {
  const gold = 'rgba(255, 226, 110, ';
  c.fillStyle = down(c, -9, 0, gold + '0)', gold + '0.75)');
  const w = arrow ? 0.8 : 0.35;
  poly(c, -w * 1.25, -9, w * 1.25, -9, w, 0, -w, 0);
  c.fill();
  if (!arrow) return;
  c.translate(0, -2.7 - Math.abs(Math.sin(time * 6)) * 0.5);
  c.scale(arrow, arrow);
  c.fillStyle = '#d8402f';
  c.strokeStyle = '#fffaf0';
  c.lineWidth = 0.14;
  // prettier-ignore
  poly(c, -0.32, -1.7, 0.32, -1.7, 0.32, -0.9, 0.8, -0.9, 0, 0, -0.8, -0.9, -0.32, -0.9);
  c.fill();
  c.stroke();
}

/** A meringue; bursts into crumbs. */
export function puff(c: Ctx, look: number): void {
  const [light, dark] = [
    ['#fffaf0', '#ecd9bd'],
    ['#ffe0e6', '#eeb0c0'],
    ['#eaf6d8', '#c4dda0']
  ][look % 3]!;
  shadow(c, 0.62, 0.2);
  for (const [y, w] of [
    [-0.16, 0.6],
    [-0.4, 0.44],
    [-0.6, 0.26]
  ] as const) {
    c.fillStyle = dark!;
    oval(c, 0, y + 0.04, w, 0.19);
    c.fill();
    c.fillStyle = light!;
    oval(c, -0.03, y - 0.02, w * 0.93, 0.16);
    c.fill();
  }
  c.fillStyle = light!;
  poly(c, -0.13, -0.68, 0.03, -0.98, 0.13, -0.68);
  c.fill();
}

/** A fruit gum: small, soft and a tiny trampoline. */
export function gummy(c: Ctx, time: number, look: number): void {
  const [light, dark] = [
    ['#ffb35c', '#e8641c'],
    ['#ff8fa8', '#d2254f'],
    ['#a8e07a', '#4f9a2a']
  ][look % 3]!;
  shadow(c, 0.75, 0.2);
  c.save();
  const beat = Math.sin(time * 8 + look) * 0.06;
  c.scale(1 - beat, 1 + beat);
  c.fillStyle = down(c, -0.62, 0, light!, dark!);
  box(c, -0.68, -0.58, 1.36, 0.58, [0.42, 0.42, 0.14, 0.14]);
  c.fill();
  c.fillStyle = 'rgba(255, 255, 255, 0.75)';
  for (let i = 0; i < 7; i++) {
    circle(c, -0.5 + i * 0.165, -0.16 - ((i * 5) % 4) * 0.09, 0.03);
    c.fill();
  }
  oval(c, -0.28, -0.46, 0.2, 0.06, -0.2);
  c.fill();
  c.restore();
}

export function heart(c: Ctx): void {
  c.fillStyle = '#d8402f';
  c.strokeStyle = '#fffaf0';
  c.lineWidth = 0.09;
  c.beginPath();
  c.moveTo(0, -0.12);
  c.bezierCurveTo(-1.05, -0.8, -0.62, -1.5, 0, -1);
  c.bezierCurveTo(0.62, -1.5, 1.05, -0.8, 0, -0.12);
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = 'rgba(255, 255, 255, 0.55)';
  oval(c, -0.32, -0.95, 0.12, 0.08, -0.6);
  c.fill();
}

/** Half a melon, as wide as the table: the end of the garden table. */
export function melon(c: Ctx): void {
  shadow(c, 3.6, 0.35);
  for (const [r, col] of [
    [3.5, '#2f6b2c'],
    [3.25, '#8fc45a'],
    [3.05, '#f4f3cf'],
    [2.85, '#e8413a']
  ] as const) {
    c.fillStyle = col;
    c.beginPath();
    c.ellipse(0, -0.05, r, r * 1.5, 0, Math.PI, 0);
    c.closePath();
    c.fill();
  }
  c.fillStyle = 'rgba(255, 255, 255, 0.16)';
  c.beginPath();
  c.ellipse(-0.5, -0.05, 1.7, 3.6, 0, Math.PI, 0);
  c.fill();
  c.fillStyle = '#3a1f3d';
  for (const [x, y] of [
    [-1.9, -0.7],
    [-1.1, -1.4],
    [-1.4, -2.4],
    [-0.4, -0.6],
    [-0.3, -2.2],
    [0, -3.4],
    [0.5, -1.4],
    [1, -2.6],
    [1.3, -0.7],
    [1.9, -1.5]
  ] as const) {
    oval(c, x, y, 0.1, 0.2, x * 0.2);
    c.fill();
  }
}

/** A wheel of cheese that looks like the moon: the end of the night table. */
export function moon(c: Ctx, time: number): void {
  shadow(c, 3.2, 0.35);
  c.fillStyle = `rgba(255, 232, 150, ${0.3 + Math.sin(time * 4) * 0.06})`;
  circle(c, 0, -2.7, 3.9);
  c.fill();
  c.fillStyle = '#e0a526';
  circle(c, 0.14, -2.7, 3);
  c.fill();
  const g = c.createRadialGradient(-1, -3.8, 0.4, 0, -2.7, 3);
  g.addColorStop(0, '#fff8d0');
  g.addColorStop(1, '#ffd766');
  c.fillStyle = g;
  circle(c, -0.06, -2.74, 2.88);
  c.fill();
  for (const [x, y, r] of [
    [-1.2, -3.7, 0.55],
    [0.9, -4.2, 0.38],
    [1.4, -2.6, 0.6],
    [-0.2, -2.3, 0.35],
    [-1.6, -1.8, 0.42],
    [0.4, -1, 0.5]
  ] as const) {
    c.fillStyle = '#d99c22';
    circle(c, x, y, r);
    c.fill();
    c.fillStyle = '#eeb93a';
    oval(c, x + 0.06, y + 0.08, r * 0.82, r * 0.78);
    c.fill();
  }
}
