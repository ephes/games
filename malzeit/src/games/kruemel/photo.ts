import { type Face, faceOf } from '../../core/face.ts';
import {
  box,
  circle,
  type Ctx,
  down,
  hash,
  label,
  oval,
  poly,
  TAU
} from '../../core/paint.ts';
import { FRONT, headwear, neckwear } from './costume.ts';

/** Where the cat wakes up after each blanket, one picture for the album. */
export const PLACES = [
  'Mops wacht im Blumenbeet auf.',
  'Mops wacht mitten auf dem See auf.',
  'Mops wacht im Vogelnest auf.',
  'Mops wacht in der Torte auf.',
  'Mops wacht auf dem Mond auf.'
];

const FUR = '#e8954a';
const DARK = '#c26d2b';
const PALE = '#fff0d6';

/** The cat from the front: head and shoulders, its chin at 0, 0. */
function mops(
  c: Ctx,
  x: number,
  y: number,
  r: number,
  face: Face,
  worn: readonly number[]
): void {
  c.save();
  c.translate(x, y);
  c.scale(r, r);
  c.fillStyle = FUR;
  oval(c, 0, 0.75, 1, 1.05);
  c.fill();
  c.fillStyle = PALE;
  oval(c, 0, 0.95, 0.55, 0.8);
  c.fill();
  c.save();
  c.translate(0, -0.55);
  neckwear(c, worn, FRONT);
  c.restore();
  for (const s of [-1, 1]) {
    c.fillStyle = FUR;
    poly(c, s * 0.98, -1.75, s * 1.02, -0.5, s * 0.2, -1.35);
    c.fill();
    c.fillStyle = '#f7b9a8';
    poly(c, s * 0.86, -1.5, s * 0.88, -0.8, s * 0.4, -1.28);
    c.fill();
  }
  c.fillStyle = FUR;
  oval(c, 0, -0.55, 1.12, 0.98);
  c.fill();
  c.fillStyle = DARK;
  for (const s of [-1, 0, 1]) {
    poly(c, s * 0.3 - 0.09, -1.48, s * 0.3 + 0.09, -1.48, s * 0.2, -1.02);
    c.fill();
  }
  c.fillStyle = PALE;
  oval(c, 0, -0.2, 0.62, 0.46);
  c.fill();
  c.strokeStyle = 'rgba(58, 31, 61, 0.45)';
  c.lineWidth = 0.035;
  c.lineCap = 'round';
  for (const s of [-1, 1])
    for (const a of [-0.12, 0.06]) {
      c.beginPath();
      c.moveTo(s * 0.62, -0.22 + a);
      c.lineTo(s * 1.4, -0.3 + a * 2.6);
      c.stroke();
    }
  c.save();
  c.translate(0, -0.52);
  faceOf(c, 1.06, face, 1);
  c.restore();
  c.fillStyle = '#d8605a';
  poly(c, -0.11, -0.42, 0.11, -0.42, 0, -0.29);
  c.fill();
  c.translate(0, -0.55);
  headwear(c, worn, FRONT);
  c.restore();
}

function flower(c: Ctx, x: number, y: number, r: number, color: string): void {
  c.strokeStyle = '#4f7f2e';
  c.lineWidth = r * 0.3;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x + r * 0.2, y + r * 3.4);
  c.stroke();
  c.fillStyle = color;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    circle(c, x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7, r * 0.5);
    c.fill();
  }
  c.fillStyle = '#ffd36b';
  circle(c, x, y, r * 0.5);
  c.fill();
}

/** Two ants that watch from the corner and are very pleased. */
function thieves(c: Ctx, x: number, y: number): void {
  for (const i of [0, 1]) {
    const px = x + i * 1.15;
    c.fillStyle = '#7d3a45';
    oval(c, px, y + 0.55, 0.33, 0.45);
    c.fill();
    c.strokeStyle = '#4a2433';
    c.lineWidth = 0.09;
    c.lineCap = 'round';
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(px + s * 0.12, y - 0.35);
      c.quadraticCurveTo(px + s * 0.2, y - 0.8, px + s * 0.42, y - 0.85);
      c.moveTo(px + s * 0.25, y + 0.45);
      c.lineTo(px + s * 0.6, y + 0.1);
      c.stroke();
    }
    c.save();
    c.translate(px, y);
    c.fillStyle = '#8a4350';
    circle(c, 0, 0, 0.45);
    c.fill();
    faceOf(c, 0.48, 'jubelt', 0);
    c.restore();
  }
}

/** Fills `w` times `h`; everything is laid out for 16 times 10. */
export function photo(
  c: Ctx,
  w: number,
  h: number,
  level: number,
  worn: readonly number[] = []
): void {
  c.save();
  c.beginPath();
  c.rect(0, 0, w, h);
  c.clip();
  const u = Math.max(w / 16, h / 10);
  c.translate((w - 16 * u) / 2, (h - 10 * u) / 2);
  c.scale(u, u);
  const sky = (...stops: string[]): void => {
    c.fillStyle = down(c, 0, 10, ...stops);
    c.fillRect(0, 0, 16, 10);
  };
  switch (level) {
    case 0: {
      sky('#bfe6f2', '#eef8e2');
      c.fillStyle = '#8fbf55';
      oval(c, 8, 9.6, 12, 3.6);
      c.fill();
      const colors = ['#d8402f', '#fffaf0', '#ee6f8f', '#a57abb', '#e58a2f'];
      for (let i = 0; i < 9; i++)
        flower(c, 0.9 + i * 1.8, 5.1 + hash(i) * 1.4, 0.62, colors[i % 5]!);
      mops(c, 8, 6.3, 2.3, 'staunt', worn);
      if (!(worn[0]! >= 0)) flower(c, 8.5, 1.35, 0.6, '#ee6f8f');
      for (let i = 0; i < 6; i++)
        flower(c, 1.2 + i * 2, 7.6 + hash(i + 20) * 0.8, 0.8, colors[i % 5]!);
      thieves(c, 13.3, 8.3);
      break;
    }
    case 1: {
      sky('#fbe3b0', '#fdf3d8');
      c.fillStyle = '#ffd36b';
      circle(c, 13, 2.2, 1.2);
      c.fill();
      c.fillStyle = '#5aa9bd';
      c.fillRect(0, 4.6, 16, 6);
      c.fillStyle = '#d8402f';
      box(c, 3.2, 6.9, 9.6, 1.9, 0.9);
      c.fill();
      c.fillStyle = '#fffaf0';
      for (const x of [4.6, 7.2, 9.8]) c.fillRect(x, 6.9, 1.2, 1.9);
      mops(c, 8, 5.7, 2.1, 'staunt', worn);
      c.fillStyle = '#d8402f';
      box(c, 3.2, 7.7, 9.6, 1.1, 0.5);
      c.fill();
      c.strokeStyle = '#d5eef2';
      c.lineWidth = 0.22;
      c.lineCap = 'round';
      for (let i = 0; i < 9; i++) {
        const x = hash(i) * 15;
        const y = 5.4 + hash(i + 7) * 4.2;
        if (x > 2 && x < 12.6 && y < 9) continue;
        c.beginPath();
        c.moveTo(x, y);
        c.quadraticCurveTo(x + 0.6, y - 0.35, x + 1.2, y);
        c.stroke();
      }
      thieves(c, 0.9, 8.2);
      break;
    }
    case 2: {
      sky('#cfeaf5', '#f3f8ea');
      c.strokeStyle = '#7b5233';
      c.lineWidth = 1.3;
      c.beginPath();
      c.moveTo(-1, 9.6);
      c.quadraticCurveTo(7, 8.2, 17, 9);
      c.stroke();
      c.fillStyle = '#f6c3cf';
      for (let i = 0; i < 34; i++) {
        const side = i % 2 ? 12.4 : -0.4;
        circle(c, side + hash(i) * 4, hash(i + 40) * 8, 0.5 + hash(i + 80));
        c.fill();
      }
      mops(c, 8, 5.7, 2.2, 'staunt', worn);
      c.fillStyle = '#9a6b3c';
      c.beginPath();
      c.moveTo(3.6, 6.2);
      c.quadraticCurveTo(4.2, 9.6, 8, 9.5);
      c.quadraticCurveTo(11.8, 9.6, 12.4, 6.2);
      c.quadraticCurveTo(8, 7.7, 3.6, 6.2);
      c.fill();
      c.strokeStyle = '#c99a5c';
      c.lineWidth = 0.17;
      for (let i = 0; i < 16; i++) {
        const x = 4.3 + (i % 8) * 0.95;
        const y = 7.1 + Math.floor(i / 8) * 0.9;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + 0.9, y + (hash(i) - 0.5) * 0.9);
        c.stroke();
      }
      // A chick that has moved up a little.
      c.fillStyle = '#ffd36b';
      circle(c, 11.2, 5.5, 0.85);
      c.fill();
      c.save();
      c.translate(11.2, 5.5);
      faceOf(c, 0.85, 'staunt', 1);
      c.restore();
      c.fillStyle = '#ffd36b';
      circle(c, 4.7, 5.7, 0.7);
      c.fill();
      c.save();
      c.translate(4.7, 5.7);
      faceOf(c, 0.7, 'jubelt', 0);
      c.restore();
      thieves(c, 13.6, 7.2);
      break;
    }
    case 3: {
      sky('#ffe1c4', '#fff4e4');
      c.strokeStyle = '#a92a1f';
      c.lineWidth = 0.1;
      c.beginPath();
      c.moveTo(-0.2, 0.5);
      c.quadraticCurveTo(8, 2.6, 16.2, 0.5);
      c.stroke();
      for (let i = 0; i < 9; i++) {
        const x = 0.9 + i * 1.8;
        const y = 1.55 - ((x - 8) / 8) ** 2 * 1.02;
        c.fillStyle = ['#d8402f', '#ffd36b', '#93c83e', '#5b9cb0'][i % 4]!;
        poly(c, x - 0.5, y, x + 0.5, y, x, y + 1.1);
        c.fill();
      }
      mops(c, 8, 5.6, 2.1, 'staunt', worn);
      c.fillStyle = '#f6dfb0';
      box(c, 3.2, 7.2, 9.6, 3.2, 0.3);
      c.fill();
      c.fillStyle = '#f2a0b3';
      box(c, 3.2, 6.7, 9.6, 1.3, 0.6);
      c.fill();
      for (let i = 0; i < 6; i++) {
        box(c, 3.5 + i * 1.6, 7.1, 1, 1.5 + hash(i) * 0.9, 0.5);
        c.fill();
      }
      c.fillStyle = '#c22d3c';
      for (const x of [4.2, 11.8]) {
        circle(c, x, 6.4, 0.55);
        c.fill();
      }
      thieves(c, 0.9, 8.4);
      break;
    }
    default: {
      sky('#241c50', '#4a3d86');
      c.fillStyle = '#fff6d8';
      for (let i = 0; i < 26; i++) {
        circle(c, hash(i) * 16, hash(i + 30) * 7, 0.05 + hash(i + 60) * 0.1);
        c.fill();
      }
      c.fillStyle = '#5b9cb0';
      circle(c, 2.6, 2.5, 1.2);
      c.fill();
      c.fillStyle = '#93c83e';
      oval(c, 2.3, 2.1, 0.6, 0.4, 0.5);
      c.fill();
      oval(c, 3, 3, 0.4, 0.28, -0.4);
      c.fill();
      c.fillStyle = '#efe3b4';
      circle(c, 8, 18, 10.6);
      c.fill();
      mops(c, 8, 6, 2.1, 'staunt', worn);
      c.fillStyle = '#efe3b4';
      oval(c, 8, 9.9, 6, 2.1);
      c.fill();
      c.fillStyle = '#d9ca92';
      for (const [x, y, r] of [
        [5.2, 9, 0.7],
        [10.4, 9.3, 0.9],
        [7.9, 9.5, 0.4]
      ] as const) {
        oval(c, x, y, r, r * 0.45);
        c.fill();
      }
      thieves(c, 13, 8);
    }
  }
  c.restore();
}

/** A place that is still secret. */
export function secret(c: Ctx, w: number, h: number): void {
  c.fillStyle = '#efe1cb';
  c.fillRect(0, 0, w, h);
  label(c, '?', w / 2, h / 2, h * 0.7, '#c9ae88');
}
