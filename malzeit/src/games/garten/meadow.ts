import {
  box,
  circle,
  type Ctx,
  down,
  hash,
  label,
  oval,
  poly
} from '../../core/paint.ts';
import { animal } from './animals.ts';

/**
 * The meadow behind the garden, where the friends live. Whoever had a wish
 * come true plays with it.
 */

/** Places from left to right, the back row first. */
export const PLACES = ['eichhorn', 'spatz', 'maus', 'frosch', 'dachs', 'ente'];

/** What each wishes for; it stands at 0, 0 and is about one unit wide. */
function thing(c: Ctx, id: string, t: number, who: () => void): void {
  const wood = '#9a6231';
  const at = (x: number, y: number, s: number, turn = 0): void => {
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    c.scale(s, s);
    who();
    c.restore();
  };
  c.lineCap = 'round';
  c.lineJoin = 'round';
  switch (id) {
    case 'maus': {
      c.strokeStyle = wood;
      c.lineWidth = 0.07;
      c.beginPath();
      for (const s of [-1, 1]) {
        c.moveTo(s * 0.56, 0);
        c.lineTo(s * 0.4, -1.1);
        c.lineTo(s * 0.26, 0);
      }
      c.moveTo(-0.46, -1.1);
      c.lineTo(0.46, -1.1);
      c.stroke();
      c.save();
      c.translate(0, -1.08);
      c.rotate(Math.sin(t * 2.4) * 0.38);
      c.strokeStyle = '#f0dcc0';
      c.lineWidth = 0.03;
      c.beginPath();
      for (const s of [-1, 1]) {
        c.moveTo(s * 0.17, 0);
        c.lineTo(s * 0.17, 0.84);
      }
      c.stroke();
      at(0, 0.82, 0.78);
      c.fillStyle = '#d8402f';
      box(c, -0.24, 0.8, 0.48, 0.07, 0.03);
      c.fill();
      c.restore();
      break;
    }
    case 'frosch': {
      c.fillStyle = '#d8c79a';
      oval(c, 0, -0.1, 0.62, 0.25);
      c.fill();
      c.fillStyle = '#5bb3cf';
      oval(c, 0, -0.1, 0.55, 0.2);
      c.fill();
      c.strokeStyle = 'rgba(255, 255, 255, 0.6)';
      c.lineWidth = 0.02;
      const q = (t * 0.5) % 1;
      oval(c, 0.02, -0.1, 0.2 + q * 0.3, 0.07 + q * 0.1);
      c.stroke();
      c.fillStyle = '#4d8f34';
      for (const [x, y, r] of [
        [0.02, -0.1, 0.24],
        [0.36, -0.06, 0.11],
        [-0.36, -0.14, 0.1]
      ] as const) {
        oval(c, x, y, r, r * 0.42);
        c.fill();
      }
      c.fillStyle = '#f2a7c0';
      circle(c, 0.36, -0.1, 0.05);
      c.fill();
      at(0.02, -0.1, 0.85);
      break;
    }
    case 'spatz': {
      c.fillStyle = wood;
      box(c, -0.05, -0.62, 0.1, 0.62, 0.02);
      c.fill();
      c.fillStyle = '#f5cd6a';
      box(c, -0.3, -1.06, 0.6, 0.48, 0.04);
      c.fill();
      c.fillStyle = '#3a1f3d';
      circle(c, 0, -0.86, 0.11);
      c.fill();
      c.fillStyle = '#2f7f93';
      poly(c, -0.42, -1.02, 0, -1.36, 0.42, -1.02);
      c.fill();
      c.fillStyle = wood;
      box(c, -0.36, -0.62, 0.86, 0.06, 0.02);
      c.fill();
      at(0.34, -0.6, 0.62);
      break;
    }
    case 'ente': {
      c.fillStyle = '#b8c6cf';
      for (const s of [-1, 1]) {
        circle(c, s * 0.34, -0.04, 0.07);
        c.fill();
      }
      at(0.02, -0.26 + Math.sin(t * 2.2) * 0.02, 0.86);
      c.fillStyle = '#eef7fb';
      for (let i = 0; i < 7; i++) {
        circle(
          c,
          -0.42 + i * 0.14,
          -0.5 + Math.sin(t * 2 + i) * 0.015,
          0.085 + hash(i) * 0.04
        );
        c.fill();
      }
      c.fillStyle = '#fffaf0';
      c.beginPath();
      c.moveTo(-0.58, -0.48);
      c.lineTo(0.58, -0.48);
      c.bezierCurveTo(0.56, 0.06, 0.3, -0.04, 0, -0.04);
      c.bezierCurveTo(-0.3, -0.04, -0.56, 0.06, -0.58, -0.48);
      c.fill();
      c.fillStyle = '#d8402f';
      box(c, -0.62, -0.53, 1.24, 0.08, 0.04);
      c.fill();
      // Bubbles rise.
      c.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      c.lineWidth = 0.02;
      for (let i = 0; i < 3; i++) {
        const q = (t * 0.35 + i / 3) % 1;
        circle(
          c,
          -0.3 + i * 0.3 + Math.sin(t + i) * 0.05,
          -0.6 - q * 0.6,
          0.05
        );
        c.stroke();
      }
      break;
    }
    case 'eichhorn': {
      c.fillStyle = '#7d5030';
      poly(c, -0.13, 0, -0.08, -0.9, 0.12, -0.9, 0.17, 0);
      c.fill();
      c.fillStyle = '#5d9a34';
      for (const [x, y, r] of [
        [-0.34, -1.1, 0.27],
        [0.34, -1.1, 0.27],
        [0, -1.3, 0.32]
      ] as const) {
        circle(c, x, y, r);
        c.fill();
      }
      c.fillStyle = '#e0a93c';
      box(c, -0.34, -1.12, 0.72, 0.5, 0.04);
      c.fill();
      c.fillStyle = '#5a3519';
      box(c, -0.2, -1.04, 0.44, 0.42, 0.04);
      c.fill();
      c.fillStyle = '#d8402f';
      poly(c, -0.46, -1.08, 0.02, -1.4, 0.5, -1.08);
      c.fill();
      at(0.02, -0.63, 0.46);
      c.strokeStyle = wood;
      c.lineWidth = 0.07;
      c.beginPath();
      c.moveTo(-0.46, -0.6);
      c.lineTo(0.5, -0.6);
      c.stroke();
      c.lineWidth = 0.035;
      c.beginPath();
      c.moveTo(0.3, -0.58);
      c.lineTo(0.36, 0);
      c.moveTo(0.44, -0.58);
      c.lineTo(0.5, 0);
      for (let i = 1; i < 5; i++) {
        c.moveTo(0.3 + i * 0.012, -0.58 + i * 0.116);
        c.lineTo(0.44 + i * 0.012, -0.58 + i * 0.116);
      }
      c.stroke();
      break;
    }
    default: {
      c.strokeStyle = wood;
      c.lineWidth = 0.08;
      c.beginPath();
      for (const s of [-1, 1]) {
        c.moveTo(s * 0.6, 0);
        c.lineTo(s * 0.6, -0.78);
      }
      c.stroke();
      c.save();
      c.translate(0, -0.7);
      c.rotate(Math.sin(t * 1.5) * 0.06);
      at(0.36, 0.36, 0.72, -1.42);
      c.fillStyle = '#3b8ea5';
      c.beginPath();
      c.moveTo(-0.6, 0);
      c.quadraticCurveTo(0, 0.62, 0.6, 0);
      c.quadraticCurveTo(0, 0.98, -0.6, 0);
      c.fill();
      c.strokeStyle = '#fffaf0';
      c.lineWidth = 0.03;
      c.beginPath();
      c.moveTo(-0.6, 0);
      c.quadraticCurveTo(0, 0.7, 0.6, 0);
      c.stroke();
      c.restore();
    }
  }
}

export interface Life {
  home: string[];
  happy: string[];
  /** The one that was tapped last, and since when. */
  chosen: string;
  since: number;
}

export function meadow(
  c: Ctx,
  w: number,
  h: number,
  t: number,
  life: Life
): void {
  c.save();
  box(c, 0, 0, w, h, 16);
  c.clip();
  c.fillStyle = down(c, 0, h * 0.3, '#9fd8ea', '#e6f5dc');
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#a9d48f';
  for (let i = 0; i < 5; i++) {
    oval(c, (i / 4) * w, h * 0.3, w * 0.2, h * (0.12 + hash(i) * 0.08));
    c.fill();
  }
  c.fillStyle = down(c, h * 0.26, h, '#93cb6c', '#5f9c48');
  c.fillRect(0, h * 0.29, w, h);
  for (let i = 0; i < 40; i++) {
    const x = hash(i) * w;
    const y = h * (0.34 + hash(i + 50) * 0.64);
    c.fillStyle = ['#fffaf0', '#ffd36b', 'rgba(48, 100, 40, 0.28)'][i % 3]!;
    circle(c, x, y, i % 3 === 2 ? 2 : 2.6);
    c.fill();
  }
  const party = life.happy.length === PLACES.length;
  if (party) {
    // Flags for the feast.
    c.strokeStyle = '#fffaf0';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(0, 4);
    c.quadraticCurveTo(w / 2, h * 0.16, w, 4);
    c.stroke();
    for (let i = 0; i < 13; i++) {
      const q = (i + 0.5) / 13;
      const y = 4 + 2 * q * (1 - q) * (h * 0.16 - 4);
      const s = w / 40;
      c.fillStyle = ['#d8402f', '#ffd36b', '#2f7f93', '#8b5fa3'][i % 4]!;
      poly(
        c,
        q * w - s,
        y,
        q * w + s,
        y,
        q * w + Math.sin(t * 3 + i) * 2,
        y + s * 2.1
      );
      c.fill();
    }
  }
  const u = Math.min(w / 3.7, h / 2.75);
  PLACES.forEach((id, i) => {
    const x = (((i % 3) + 0.5) / 3) * w;
    const y = i < 3 ? h * 0.52 : h * 0.95;
    const mine = life.chosen === id;
    c.save();
    c.translate(x, y);
    if (mine) {
      c.fillStyle = 'rgba(255, 211, 107, 0.55)';
      oval(c, 0, -u * 0.02, u * 0.78, u * 0.2);
      c.fill();
    }
    c.scale(u, u);
    const age = t - life.since;
    const hop =
      mine && age < 1
        ? Math.abs(Math.sin(age * 7)) * 0.7 * (1 - age)
        : party
          ? Math.abs(Math.sin((t + i * 0.3) * 4)) * 0.12
          : 0;
    if (!life.home.includes(id)) {
      // Somebody rustles in a bush.
      c.rotate(
        Math.sin(t * 5 + i) * Math.max(0, Math.sin(t * 0.9 + i * 2)) * 0.05
      );
      c.fillStyle = '#4d8f34';
      for (const [bx, by, r] of [
        [-0.3, -0.24, 0.26],
        [0.3, -0.24, 0.26],
        [0, -0.42, 0.32]
      ] as const) {
        circle(c, bx, by, r);
        c.fill();
      }
      box(c, -0.5, -0.26, 1, 0.28, 0.13);
      c.fill();
      label(c, '?', 0, -0.32, 0.5, '#fffaf0');
    } else if (life.happy.includes(id)) {
      c.translate(0, -hop * 0.2);
      thing(c, id, t, () => animal(c, id, { time: t, face: 'jubelt' }));
    } else {
      animal(c, id, { time: t + i * 1.7, hop });
      // It thinks of its wish, inside of the picture.
      const s = i % 3 === 2 ? -1 : 1;
      c.fillStyle = '#c3e0ec';
      circle(c, s * 0.34, -0.74, 0.045);
      c.fill();
      circle(c, s * 0.42, -0.82, 0.06);
      c.fill();
      c.translate(s * 0.62, -1.06 + Math.sin(t * 2 + i) * 0.02);
      oval(c, 0, 0, 0.34, 0.25);
      c.fill();
      c.translate(0, 0.18);
      c.scale(0.3, 0.3);
      thing(c, id, 0, () => {});
    }
    c.restore();
  });
  c.restore();
}
