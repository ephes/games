import {
  box,
  circle,
  type Ctx,
  hash,
  label,
  oval,
  poly,
  TAU
} from '../../core/paint.ts';
import { headwear, LYING, neckwear, RUNNING, single } from './costume.ts';
import {
  BEAM,
  type Beetle,
  type Biscuit,
  type Cat,
  CUP,
  type Cup,
  CUSHION,
  GLOW,
  GRACE,
  H,
  type Mouse,
  NEST,
  type Raid,
  type Spot,
  type Thing,
  W,
  WARN
} from './sim.ts';

interface Cloth {
  light: string;
  dark: string;
  grass: string;
  blade: string;
}
const CLOTHS: Cloth[] = [
  { light: '#fff6e6', dark: '#dd4b38', grass: '#8fbf55', blade: '#74a640' },
  { light: '#f7faf3', dark: '#3b8ea5', grass: '#e6cf93', blade: '#d1b676' },
  { light: '#fdf7e3', dark: '#5d9a47', grass: '#a8c45c', blade: '#f6c3cf' },
  { light: '#fff4e4', dark: '#e58a2f', grass: '#83b85f', blade: '#ee6f8f' },
  { light: '#dcd6f0', dark: '#5a4a9c', grass: '#33507a', blade: '#4d6f9c' }
];
const INK = '#3a1f3d';
/** Width for the pause button beside the blanket. */
const BUTTON = 72;

export function ant(
  c: Ctx,
  size: number,
  walk: number,
  lead = false,
  dizzy = false
): void {
  c.save();
  c.scale(size, size);
  c.strokeStyle = '#4a2433';
  c.lineWidth = 0.09;
  c.lineCap = 'round';
  for (const s of [-1, 1])
    for (let i = -1; i <= 1; i++) {
      const swing = Math.sin(walk + i * 2 + (s > 0 ? 0 : Math.PI)) * 0.16;
      c.beginPath();
      c.moveTo(i * 0.16, 0);
      c.lineTo(i * 0.32 + swing * 0.5, s * 0.36);
      c.lineTo(i * 0.52 + swing, s * 0.6);
      c.stroke();
    }
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(0.72, s * 0.1);
    c.quadraticCurveTo(
      0.98,
      s * 0.16,
      1.08,
      s * (0.36 + Math.sin(walk) * 0.04)
    );
    c.stroke();
  }
  c.fillStyle = '#7d3a45';
  oval(c, -0.55, 0, 0.42, 0.31);
  c.fill();
  c.fillStyle = '#6a2e3c';
  oval(c, 0, 0, 0.24, 0.19);
  c.fill();
  c.fillStyle = '#8a4350';
  circle(c, 0.5, 0, 0.33);
  c.fill();
  c.fillStyle = 'rgba(255, 255, 255, 0.22)';
  oval(c, -0.6, -0.12, 0.2, 0.08);
  c.fill();
  for (const s of [-1, 1]) {
    c.fillStyle = '#fff';
    circle(c, 0.62, s * 0.16, 0.125);
    c.fill();
    c.fillStyle = INK;
    circle(c, dizzy ? 0.62 + Math.cos(walk * 3) * 0.05 : 0.67, s * 0.16, 0.065);
    c.fill();
  }
  if (lead) {
    // A little chef's scarf, so that the leader stands out.
    c.fillStyle = '#ffd36b';
    c.beginPath();
    c.arc(0.2, 0, 0.27, -1.2, 1.2);
    c.arc(0.1, 0, 0.2, 1.2, -1.2, true);
    c.fill();
    poly(c, 0.14, 0.12, -0.14, 0.34, 0.02, 0.06);
    c.fill();
  }
  c.restore();
}

function biscuit(c: Ctx, value: number, r = 1): void {
  c.save();
  c.scale(r, r);
  c.fillStyle = 'rgba(58, 31, 61, 0.25)';
  box(c, -1, -0.68, 2.04, 1.56, 0.3);
  c.fill();
  c.fillStyle = '#d9983f';
  // Butter-biscuit teeth all around.
  for (let i = 0; i < 7; i++)
    for (const s of [-1, 1]) {
      circle(c, -0.87 + i * 0.29, s * 0.7, 0.15);
      c.fill();
    }
  for (let i = 0; i < 5; i++)
    for (const s of [-1, 1]) {
      circle(c, s * 0.96, -0.56 + i * 0.28, 0.15);
      c.fill();
    }
  c.fillStyle = '#d9983f';
  box(c, -0.98, -0.72, 1.96, 1.44, 0.2);
  c.fill();
  c.fillStyle = '#f5c878';
  box(c, -0.86, -0.6, 1.72, 1.2, 0.16);
  c.fill();
  label(c, String(value), 0, 0.03, 1, INK);
  c.restore();
}

function thing(c: Ctx, t: Thing): void {
  const r = t.r;
  c.fillStyle = 'rgba(58, 31, 61, 0.2)';
  circle(c, r * 0.1, r * 0.16, r);
  c.fill();
  switch (t.look % 6) {
    case 0: // apple
      c.fillStyle = '#d8402f';
      circle(c, 0, 0, r);
      c.fill();
      c.fillStyle = '#ee6f55';
      oval(c, -r * 0.35, -r * 0.35, r * 0.4, r * 0.26, -0.7);
      c.fill();
      c.fillStyle = '#8c2a24';
      oval(c, 0, 0, r * 0.2, r * 0.13);
      c.fill();
      c.strokeStyle = '#6b4423';
      c.lineWidth = r * 0.12;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(r * 0.14, -r * 0.42);
      c.stroke();
      c.fillStyle = '#5d8a3a';
      oval(c, r * 0.44, -r * 0.42, r * 0.32, r * 0.15, -0.4);
      c.fill();
      break;
    case 1: // orange, cut
      c.fillStyle = '#ef8d2d';
      circle(c, 0, 0, r);
      c.fill();
      c.fillStyle = '#fff1d0';
      circle(c, 0, 0, r * 0.88);
      c.fill();
      c.fillStyle = '#f9a944';
      for (let i = 0; i < 8; i++) {
        c.beginPath();
        c.moveTo(0, 0);
        c.arc(0, 0, r * 0.78, (i / 8) * TAU + 0.07, ((i + 1) / 8) * TAU - 0.07);
        c.fill();
      }
      break;
    case 2: // plate with cake
      c.fillStyle = '#fffdf6';
      circle(c, 0, 0, r);
      c.fill();
      c.strokeStyle = '#8fc4cf';
      c.lineWidth = r * 0.09;
      circle(c, 0, 0, r * 0.78);
      c.stroke();
      c.fillStyle = '#f6dfb0';
      poly(c, -r * 0.5, r * 0.36, r * 0.6, r * 0.12, -r * 0.36, -r * 0.5);
      c.fill();
      c.fillStyle = '#f2a0b3';
      poly(c, -r * 0.46, r * 0.16, r * 0.6, r * 0.05, -r * 0.36, -r * 0.5);
      c.fill();
      c.fillStyle = '#c22d3c';
      circle(c, -r * 0.2, -r * 0.1, r * 0.14);
      c.fill();
      break;
    case 3: // melon
      c.fillStyle = '#3f7a35';
      circle(c, 0, 0, r);
      c.fill();
      c.fillStyle = '#d7edb5';
      circle(c, 0, 0, r * 0.86);
      c.fill();
      c.fillStyle = '#ee5a55';
      circle(c, 0, 0, r * 0.76);
      c.fill();
      c.fillStyle = INK;
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4;
        const q = r * (0.2 + 0.4 * hash(i));
        oval(c, Math.cos(a) * q, Math.sin(a) * q, r * 0.07, r * 0.04, a);
        c.fill();
      }
      break;
    case 4: // roll
      c.fillStyle = '#c67f35';
      circle(c, 0, 0, r);
      c.fill();
      c.fillStyle = '#e0a052';
      circle(c, -r * 0.08, -r * 0.1, r * 0.84);
      c.fill();
      c.strokeStyle = '#b06a28';
      c.lineWidth = r * 0.1;
      for (let i = 0; i < 5; i++) {
        c.beginPath();
        const a = (i / 5) * TAU;
        c.moveTo(0, 0);
        c.quadraticCurveTo(
          Math.cos(a) * r * 0.5,
          Math.sin(a) * r * 0.5,
          Math.cos(a + 0.6) * r * 0.75,
          Math.sin(a + 0.6) * r * 0.75
        );
        c.stroke();
      }
      break;
    default: // bowl of cherries
      c.fillStyle = '#5b9cb0';
      circle(c, 0, 0, r);
      c.fill();
      c.fillStyle = '#2f6a7c';
      circle(c, 0, 0, r * 0.85);
      c.fill();
      for (let i = 0; i < 7; i++) {
        const a = i * 1.05;
        const q = i === 6 ? 0 : r * 0.48;
        c.fillStyle = i % 2 ? '#a81f35' : '#c72f40';
        circle(c, Math.cos(a) * q, Math.sin(a) * q, r * 0.29);
        c.fill();
        c.fillStyle = 'rgba(255, 255, 255, 0.5)';
        circle(
          c,
          Math.cos(a) * q - r * 0.09,
          Math.sin(a) * q - r * 0.1,
          r * 0.06
        );
        c.fill();
      }
  }
}

function beetle(c: Ctx, b: Beetle, time: number): void {
  c.save();
  c.translate(b.x, b.y);
  c.fillStyle = 'rgba(58, 31, 61, 0.22)';
  oval(c, 0.08, 0.14, 0.9, 0.78);
  c.fill();
  c.rotate(b.turn);
  c.strokeStyle = INK;
  c.lineWidth = 0.12;
  c.lineCap = 'round';
  for (const s of [-1, 1])
    for (let i = -1; i <= 1; i++) {
      c.beginPath();
      c.moveTo(i * 0.35, s * 0.5);
      c.lineTo(i * 0.5 + Math.sin(time * 14 + i * 2) * 0.12, s * 0.98);
      c.stroke();
    }
  c.fillStyle = INK;
  circle(c, 0.7, 0, 0.42);
  c.fill();
  c.fillStyle = '#d8402f';
  oval(c, -0.05, 0, 0.85, 0.74);
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 0.07;
  c.beginPath();
  c.moveTo(-0.9, 0);
  c.lineTo(0.78, 0);
  c.stroke();
  c.fillStyle = INK;
  for (const [x, y] of [
    [0.25, 0.36],
    [-0.35, 0.42],
    [-0.5, 0.14]
  ] as const)
    for (const s of [-1, 1]) {
      circle(c, x, y * s, 0.12);
      c.fill();
    }
  c.fillStyle = '#fff';
  for (const s of [-1, 1]) {
    circle(c, 0.9, s * 0.18, 0.12);
    c.fill();
  }
  c.restore();
}

function cushion(c: Ctx, at: Spot): void {
  c.save();
  c.translate(at.x, at.y);
  c.scale(1.18, 1.18);
  c.fillStyle = 'rgba(58, 31, 61, 0.2)';
  box(c, -1.95, -1.55, 4.1, 3.5, 1);
  c.fill();
  c.fillStyle = '#8b5fa3';
  box(c, -2, -1.7, 4, 3.4, 1);
  c.fill();
  c.fillStyle = '#a57abb';
  box(c, -1.65, -1.4, 3.3, 2.7, 0.8);
  c.fill();
  c.fillStyle = '#ffd36b';
  for (const x of [-1.85, 1.85])
    for (const y of [-1.5, 1.5]) {
      circle(c, x, y, 0.24);
      c.fill();
    }
  c.restore();
}

/** A clockwork mouse with a key in its back. */
function mouse(c: Ctx, m: Mouse, time: number): void {
  const runs = m.mood === 'runs';
  c.save();
  c.translate(m.x, m.y);
  c.fillStyle = 'rgba(58, 31, 61, 0.22)';
  oval(c, 0.08, 0.16, 1, 0.75);
  c.fill();
  c.rotate(runs ? m.turn : -0.5 + Math.sin(time * 5) * 0.06);
  c.strokeStyle = '#ee6f8f';
  c.lineWidth = 0.13;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-0.9, 0);
  c.quadraticCurveTo(-1.5, Math.sin(time * 9) * 0.5, -2, 0.1);
  c.stroke();
  c.fillStyle = '#8f97b5';
  oval(c, 0, 0, 1.05, 0.68);
  c.fill();
  c.fillStyle = '#aab1cb';
  oval(c, -0.1, -0.12, 0.75, 0.36);
  c.fill();
  for (const s of [-1, 1]) {
    c.fillStyle = '#8f97b5';
    circle(c, 0.42, s * 0.5, 0.34);
    c.fill();
    c.fillStyle = '#f6c3cf';
    circle(c, 0.42, s * 0.5, 0.2);
    c.fill();
    c.fillStyle = INK;
    circle(c, 0.78, s * 0.2, 0.09);
    c.fill();
  }
  c.fillStyle = '#ee6f8f';
  circle(c, 1.05, 0, 0.13);
  c.fill();
  // The key turns while it runs and trembles while it waits.
  c.translate(-0.35, 0);
  c.scale(1, runs ? Math.cos(time * 22) : 1);
  c.fillStyle = '#f3b92f';
  for (const s of [-1, 1]) {
    oval(c, 0, s * 0.42, 0.24, 0.32);
    c.fill();
  }
  c.fillStyle = '#c98a1a';
  circle(c, 0, 0, 0.16);
  c.fill();
  c.restore();
}

/** A present that waits for a pile high enough. */
function present(c: Ctx, r: number): void {
  c.save();
  c.scale(r, r);
  c.fillStyle = '#ee6f8f';
  box(c, -0.8, -0.35, 1.6, 1.15, 0.12);
  c.fill();
  c.fillStyle = '#d8402f';
  box(c, -0.92, -0.62, 1.84, 0.42, 0.1);
  c.fill();
  c.fillStyle = '#ffd36b';
  c.fillRect(-0.16, -0.62, 0.32, 1.42);
  for (const s of [-1, 1]) {
    oval(c, s * 0.34, -0.82, 0.34, 0.2, s * -0.5);
    c.fill();
  }
  c.restore();
}

/** The cat Mops from above, curled up or on its feet, and what it wears. */
function cat(
  c: Ctx,
  k: Cat,
  time: number,
  worn: readonly number[],
  walks = false
): void {
  const fur = '#e8954a';
  const dark = '#c26d2b';
  const pale = '#fff0d6';
  c.save();
  c.translate(k.x, k.y);
  c.scale(1.25, 1.25);
  c.lineCap = 'round';
  // Things are drawn for a face that is upright; this one looks along x.
  const dress = (draw: () => void): void => {
    c.save();
    c.translate(0.15, 0);
    c.rotate(-Math.PI / 2);
    c.scale(0.74, 0.74);
    draw();
    c.restore();
  };
  const head = (awake: boolean, place = LYING): void => {
    dress(() => neckwear(c, worn, place));
    for (const s of [-1, 1]) {
      c.fillStyle = fur;
      poly(c, -0.35, s * 0.72, 0.5, s * 0.5, -0.45, s * 0.15);
      c.fill();
      c.fillStyle = '#f7b9a8';
      poly(c, -0.24, s * 0.58, 0.2, s * 0.48, -0.28, s * 0.3);
      c.fill();
    }
    c.fillStyle = fur;
    circle(c, 0.15, 0, 0.66);
    c.fill();
    c.fillStyle = pale;
    oval(c, 0.52, 0, 0.27, 0.34);
    c.fill();
    c.fillStyle = '#d8605a';
    circle(c, 0.72, 0, 0.09);
    c.fill();
    c.strokeStyle = dark;
    c.lineWidth = 0.09;
    for (const y of [-0.18, 0, 0.18]) {
      c.beginPath();
      c.moveTo(-0.4, y);
      c.lineTo(-0.12, y * 0.8);
      c.stroke();
    }
    c.strokeStyle = 'rgba(255, 250, 240, 0.9)';
    c.lineWidth = 0.04;
    for (const s of [-1, 1])
      for (const a of [0.15, 0.4]) {
        c.beginPath();
        c.moveTo(0.55, s * 0.25);
        c.lineTo(0.75 - a * 0.6, s * (0.95 + a * 0.2));
        c.stroke();
      }
    for (const s of [-1, 1]) {
      if (awake) {
        c.fillStyle = '#f4f7b8';
        circle(c, 0.33, s * 0.3, 0.17);
        c.fill();
        c.fillStyle = INK;
        oval(c, 0.38, s * 0.3, 0.12, 0.07);
        c.fill();
      } else {
        c.strokeStyle = INK;
        c.lineWidth = 0.07;
        c.beginPath();
        c.arc(0.27, s * 0.3, 0.14, -1.2, 1.2);
        c.stroke();
      }
    }
    dress(() => headwear(c, worn, place));
  };
  const snore = (): void => {
    for (let i = 0; i < 3; i++) {
      const q = (time * 0.35 + i / 3) % 1;
      c.globalAlpha = Math.sin(q * Math.PI) * 0.8;
      label(
        c,
        'z',
        1 + q * 1.1 + Math.sin(q * 6) * 0.15,
        -0.9 - q * 1.3,
        0.5 + q * 0.5,
        INK
      );
    }
    c.globalAlpha = 1;
  };
  const { mood } = k;
  const wanders = walks && mood === 'sleeps';
  if (lies(k) && !wanders) {
    const up = mood === 'stirs' || mood === 'peeks';
    const breath = 1 + Math.sin(time * (up ? 9 : 1.8)) * (up ? 0.012 : 0.03);
    c.fillStyle = 'rgba(58, 31, 61, 0.2)';
    oval(c, 0.08, 0.16, 1.5, 1.24);
    c.fill();
    c.save();
    c.scale(breath, breath);
    c.fillStyle = fur;
    oval(c, 0, 0, 1.45, 1.18);
    c.fill();
    c.strokeStyle = dark;
    c.lineWidth = 0.17;
    for (const a of [3.5, 3.9, 4.3, 4.7, 5.1]) {
      c.beginPath();
      c.moveTo(Math.cos(a) * 0.85, Math.sin(a) * 0.68);
      c.lineTo(Math.cos(a) * 1.3, Math.sin(a) * 1.04);
      c.stroke();
    }
    c.lineWidth = 0.42;
    c.beginPath();
    c.arc(0, 0.05, 1.12, 0.5, up ? 1.9 + Math.sin(time * 12) * 0.3 : 2.5);
    c.stroke();
    c.restore();
    c.save();
    if (up) {
      // Lifts its head, bigger than life, and looks around for thieves.
      const rise = Math.min(1, k.since / 0.25 + (mood === 'peeks' ? 1 : 0));
      const big = 1 + rise * 0.55;
      c.translate(-0.35 + rise * 0.1, 0.3 - rise * 0.15);
      // The face goes where the light goes.
      c.rotate(
        mood === 'peeks' ? k.beam : Math.PI / 2 + Math.sin(time * 9) * 0.1
      );
      c.scale(big, big);
      head(mood === 'peeks');
    } else {
      c.translate(-0.35, 0.3);
      c.rotate(Math.PI / 2);
      head(false);
    }
    c.restore();
    if (up)
      label(
        c,
        mood === 'peeks' ? '!' : '?',
        1.3,
        -1.6 - Math.sin(time * 14) * 0.12,
        2,
        '#d8402f'
      );
    else snore();
    c.restore();
    return;
  }
  if (wanders) snore();
  if (mood === 'sniffs')
    label(c, '?', 0, -2.1 - Math.sin(time * 9) * 0.1, 1.8, '#d8402f');
  const fast = mood === 'hunts' || mood === 'plays';
  const stands = mood === 'eats' || (mood === 'sniffs' && k.since > 0);
  const run = stands ? 0 : time * (fast ? 17 : wanders ? 5 : 9);
  c.rotate(k.turn);
  c.fillStyle = 'rgba(58, 31, 61, 0.2)';
  oval(c, -0.6, 0.14, 1.6, 0.72);
  c.fill();
  c.strokeStyle = dark;
  c.lineWidth = 0.3;
  c.beginPath();
  c.moveTo(-1.8, 0);
  c.bezierCurveTo(
    -2.4,
    Math.sin(run * 0.5) * 0.5,
    -2.8,
    -Math.sin(run * 0.5) * 0.7,
    -3.2,
    Math.sin(run * 0.5) * 0.6
  );
  c.stroke();
  c.fillStyle = pale;
  for (const [x, s, o] of [
    [0.25, -1, 0],
    [0.25, 1, Math.PI],
    [-1.45, -1, Math.PI],
    [-1.45, 1, 0]
  ] as const) {
    // Whoever walks in the sleep holds the arms out in front.
    const arm = wanders && x > 0;
    if (arm) {
      c.strokeStyle = fur;
      c.lineWidth = 0.34;
      c.beginPath();
      c.moveTo(0, s * 0.4);
      c.lineTo(1.7, s * 0.5);
      c.stroke();
    }
    oval(
      c,
      arm ? 1.85 : x + Math.sin(run + o) * 0.38,
      s * 0.5,
      arm ? 0.28 : 0.34,
      0.2
    );
    c.fill();
  }
  c.fillStyle = fur;
  oval(c, -0.75, 0, 1.25, 0.6 + Math.abs(Math.sin(run)) * 0.05);
  c.fill();
  c.strokeStyle = dark;
  c.lineWidth = 0.17;
  for (const x of [-1.5, -1.1, -0.7, -0.3]) {
    c.beginPath();
    c.moveTo(x, -0.44);
    c.quadraticCurveTo(x + 0.12, 0, x, 0.44);
    c.stroke();
  }
  c.translate(0.6, 0);
  // Munching with its eyes shut.
  if (mood === 'eats') c.scale(1 + Math.sin(time * 18) * 0.07, 1);
  if (mood === 'sniffs' && stands) c.translate(Math.sin(time * 16) * 0.12, 0);
  head(mood !== 'eats' && !wanders, RUNNING);
  c.restore();
}
const lies = (k: Cat): boolean =>
  k.mood === 'sleeps' ||
  k.mood === 'stirs' ||
  k.mood === 'peeks' ||
  k.mood === 'carried';

/** Something to wear on its way to the cat. */
interface Flight {
  thing: number;
  from: Spot;
  /** 0 to 1, below zero while it waits for the one before. */
  at: number;
}
interface Bit extends Spot {
  vx: number;
  vy: number;
  life: number;
  color: string;
}

export class View {
  private w = 1;
  private h = 1;
  private u = 1;
  /** Place of the screen's upper left corner on the blanket. */
  private left = 0;
  private top = 0;
  private head = 0;
  /** Room beside the blanket for the task, on a screen held sideways. */
  side = 0;
  private bits: Bit[] = [];
  private flights: Flight[] = [];
  /** Shown with a finger that is lifted instead of a flat hand. */
  touch = false;
  private time = 0;
  private looks: Cloth = CLOTHS[0]!;
  private night = false;
  /** How far the pile leans over, and how fast it moves. */
  private lean = 0;
  private leaning = 0;
  /** 0 to 1: how dark it is around the look of the cat. */
  private gloom = 0;

  /** `head` is what the task covers at the upper edge. Where it is low and
   * wide the task goes beside the blanket and covers nothing. */
  size(w: number, h: number, head: number): void {
    this.w = w;
    this.h = h;
    this.side = head && h < 520 && w > h * 1.4 ? Math.min(240, w * 0.33) : 0;
    this.head = this.side ? 0 : head;
    const wide = w - this.side - (this.side && BUTTON);
    this.u = Math.max(
      Math.min(wide / (W + 0.6), (h - this.head) / (H + 0.6)),
      Math.min(21, wide / (W + 0.6))
    );
  }
  level(n: number): void {
    this.looks = CLOTHS[n]!;
    this.night = n === 4;
    this.bits = [];
    this.flights = [];
  }
  /** Place on the blanket under a place on the screen. */
  at(x: number, y: number): Spot {
    return { x: this.left + x / this.u, y: this.top + y / this.u };
  }
  burst(at: Spot, colors: string[], n: number): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const v = 2 + Math.random() * 6;
      this.bits.push({
        x: at.x,
        y: at.y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 1,
        color: colors[i % colors.length]!
      });
    }
  }

  /** Sends a thing from the ants to the cat. */
  dress(thing: number, from: Spot): void {
    this.flights.push({
      thing,
      from: { x: from.x, y: from.y },
      at: -0.55 * this.flights.length
    });
  }
  /** What the cat wears already, without what is still in the air. */
  private worn(raid: Raid): number[] {
    return raid.worn.map(t => (this.flights.some(f => f.thing === t) ? -1 : t));
  }

  private look(raid: Raid): void {
    const u = this.u;
    this.left = Math.min(W / 2 - this.w / 2 / u, -0.3 - this.side / u);
    const room = (this.h - this.head) / u;
    // A line of text below the task must not cover any biscuits.
    const low = this.side ? -0.3 : -54 / u;
    const high = H + 0.3 - room;
    const top =
      high <= low ? high : Math.max(low, Math.min(high, raid.y - room / 2));
    this.top = top - this.head / u;
  }

  draw(c: Ctx, raid: Raid, dpr: number): void {
    this.time += 1 / 60;
    const { u, looks } = this;
    this.look(raid);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = looks.grass;
    c.fillRect(0, 0, this.w, this.h);
    c.scale(u, u);
    c.translate(-this.left, -this.top);
    this.meadow(c);
    this.cloth(c);
    this.nest(c, raid);
    const gone = raid.phase === 'carry' || raid.phase === 'parade';
    if (!gone && raid.phase !== 'lift') cushion(c, CUSHION);
    for (const g of raid.grains) this.grain(c, g);

    if (!gone && raid.phase !== 'lift') this.crowd(c, raid);

    // Where it is dry, and where a hunted thief is safe.
    const soon =
      raid.flood < WARN || (raid.cat.mood === 'hunts' && raid.pile.length > 0);
    for (const p of raid.cups) this.shade(c, p, soon);
    if (soon) this.ring(c, NEST, NEST.r + 0.3);

    for (const b of raid.biscuits)
      if (!b.gone) {
        c.save();
        c.translate(b.x, b.y);
        c.rotate(Math.sin(b.x * 5) * 0.12);
        const s = this.grown(raid, b);
        biscuit(c, b.value, s);
        c.restore();
      }
    for (const t of raid.things) {
      c.save();
      c.translate(t.x, t.y);
      thing(c, t);
      c.restore();
    }
    for (const b of raid.beetles) beetle(c, b, this.time);
    if (raid.mouse && raid.mouse.mood !== 'gone')
      mouse(c, raid.mouse, this.time);
    const { mood } = raid.cat;
    const lying = lies(raid.cat) && mood !== 'carried';
    const worn = this.worn(raid);
    if (lying && !raid.level.walks) cat(c, raid.cat, this.time, worn);
    if (raid.phase === 'big') this.hint(c);
    this.stare(c, raid, worn);
    if (mood !== 'carried') this.leader(c, raid);
    this.wave(c, raid);
    for (const p of raid.cups) this.cup(c, p, raid);
    // On its feet it steps over the cups; asleep on its feet as well.
    const upright = mood !== 'carried' && (!lying || raid.level.walks);
    if (upright) cat(c, raid.cat, this.time, worn, raid.level.walks);
    if (mood === 'carried') this.litter(c, raid, worn);
    this.fly(c, raid);
    this.bits = this.bits.filter(b => (b.life -= 0.025) > 0);
    for (const b of this.bits) {
      b.x += b.vx / 60;
      b.y += b.vy / 60;
      c.globalAlpha = Math.max(0, Math.min(1, b.life * 2));
      c.fillStyle = b.color;
      circle(c, b.x, b.y, 0.16);
      c.fill();
    }
    c.globalAlpha = 1;
    if (this.night) {
      this.dark(c, raid);
      // The moon shines on the one to look out for.
      if (upright) cat(c, raid.cat, this.time, worn, raid.level.walks);
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.pointers(c, raid);
    this.danger(c, raid);
    this.halt(c, raid);
  }

  /** What the cat gets sails over to it in a bow. */
  private fly(c: Ctx, raid: Raid): void {
    for (const f of this.flights) {
      f.at += 1 / 75;
      if (f.at < 0) continue;
      const q = f.at * f.at * (3 - 2 * f.at);
      const to = raid.cat;
      const x = f.from.x + (to.x - f.from.x) * q;
      const y = f.from.y + (to.y - f.from.y) * q - Math.sin(q * Math.PI) * 3.5;
      const r = 0.85 + Math.sin(q * Math.PI) * 1.1;
      c.save();
      c.translate(x, y);
      c.fillStyle = 'rgba(255, 250, 240, 0.7)';
      circle(c, 0, 0, r * 1.45);
      c.fill();
      c.rotate(Math.sin(f.at * 9) * 0.2);
      c.scale(r, r);
      single(c, f.thing);
      c.restore();
      if (f.at >= 1) this.burst(to, ['#ffd36b', '#ee6f8f', '#fff8e4'], 22);
    }
    this.flights = this.flights.filter(f => f.at < 1);
  }

  /** Says without words that nobody should walk now. */
  private halt(c: Ctx, raid: Raid): void {
    const k = raid.cat;
    if (!raid.watched || !raid.moving || raid.dry) return;
    if (k.mood === 'peeks') {
      const to = Math.atan2(raid.y - k.y, raid.x - k.x);
      const off = Math.abs(
        Math.atan2(Math.sin(to - k.beam), Math.cos(to - k.beam))
      );
      if (off > BEAM + 0.35) return;
    }
    // Beside the ant, where neither the finger nor the pile is.
    const { u } = this;
    const right = raid.x < 4 || (raid.x < W - 4 && Math.cos(raid.turn) < 0);
    const x = (raid.x - this.left + (right ? 3 : -3)) * u;
    const y = (raid.y - this.top) * u;
    const t = this.time;
    c.save();
    c.translate(
      Math.max(40, Math.min(this.w - 40, x)),
      Math.max(this.head + 40, Math.min(this.h - 40, y))
    );
    const beat = 1 + Math.sin(t * 14) * 0.06;
    c.scale(beat, beat);
    c.fillStyle = '#fffaf0';
    circle(c, 0, 0, 33);
    c.fill();
    c.fillStyle = '#d8402f';
    circle(c, 0, 0, 29);
    c.fill();
    c.fillStyle = '#fffaf0';
    if (this.touch) {
      // A finger goes up from the spot it has pressed.
      const up = Math.min(1, ((t * 1.4) % 1) * 1.8);
      c.strokeStyle = `rgba(255, 250, 240, ${1 - up * 0.6})`;
      c.lineWidth = 3;
      oval(c, 0, 15, 8 + up * 7, 3.5 + up * 3);
      c.stroke();
      c.translate(0, -up * 11);
      box(c, -10, -17, 21, 18, 7);
      c.fill();
      box(c, -10, -9, 8, 24, 4);
      c.fill();
      for (const x of [-1, 5]) {
        box(c, x, -9, 5.5, 13, 2.7);
        c.fill();
      }
    } else {
      box(c, -11, -3, 22, 19, 8);
      c.fill();
      for (const [i, h] of [16, 19, 18, 14].entries()) {
        box(c, -11 + i * 5.8, -h, 4.6, h + 4, 2.3);
        c.fill();
      }
      c.rotate(-0.7);
      box(c, -17, -1, 5, 15, 2.5);
      c.fill();
    }
    c.restore();
  }

  private meadow(c: Ctx): void {
    c.fillStyle = this.looks.blade;
    const x0 = Math.floor(this.left / 2) * 2;
    const y0 = Math.floor(this.top / 2) * 2;
    for (let x = x0; x < this.left + this.w / this.u + 2; x += 2)
      for (let y = y0; y < this.top + this.h / this.u + 2; y += 2) {
        if (x > 0 && x < W - 1 && y > 0 && y < H - 1) continue;
        const n = x * 13 + y * 71;
        const px = x + hash(n) * 1.6;
        const py = y + hash(n + 1) * 1.6;
        poly(c, px - 0.16, py, px - 0.24, py - 0.5, px, py);
        c.fill();
        poly(c, px, py, px + 0.05, py - 0.65, px + 0.16, py);
        c.fill();
      }
  }
  private cloth(c: Ctx): void {
    const { light, dark } = this.looks;
    c.fillStyle = 'rgba(40, 30, 30, 0.18)';
    box(c, -0.05, 0.1, W + 0.3, H + 0.3, 0.4);
    c.fill();
    c.save();
    box(c, -0.2, -0.2, W + 0.4, H + 0.4, 0.4);
    c.fillStyle = light;
    c.fill();
    c.clip();
    // Quiet checks, so that numbers and ants stay easy to see.
    c.fillStyle = dark;
    c.globalAlpha = 0.17;
    for (let x = 0; x < W; x += 4) c.fillRect(x, -0.2, 2, H + 0.4);
    for (let y = 0; y < H; y += 4) c.fillRect(-0.2, y, W + 0.4, 2);
    c.globalAlpha = 0.85;
    c.strokeStyle = dark;
    c.lineWidth = 0.35;
    c.strokeRect(0.05, 0.05, W - 0.1, H - 0.1);
    c.restore();
  }
  private nest(c: Ctx, raid: Raid): void {
    const { x, y, r } = NEST;
    c.fillStyle = '#b88a52';
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      circle(
        c,
        x + Math.cos(a) * r * 0.86,
        y + Math.sin(a) * r * 0.86,
        0.36 + hash(i) * 0.24
      );
      c.fill();
    }
    c.fillStyle = '#d1a468';
    circle(c, x, y, r * 0.88);
    c.fill();
    c.fillStyle = '#a87942';
    circle(c, x, y, r * 0.55);
    c.fill();
    c.fillStyle = '#4a2b22';
    circle(c, x, y, r * 0.4);
    c.fill();
    // The loot so far, around the hole.
    for (let i = 0; i < raid.brought; i++) {
      const a = Math.PI * 1.1 + (i / raid.level.goal) * Math.PI * 1.8;
      c.save();
      c.translate(x + Math.cos(a) * r * 1.02, y + Math.sin(a) * r * 1.02);
      c.rotate(a);
      c.fillStyle = '#d9983f';
      box(c, -0.26, -0.21, 0.52, 0.42, 0.08);
      c.fill();
      c.fillStyle = '#f5c878';
      box(c, -0.19, -0.14, 0.38, 0.28, 0.05);
      c.fill();
      c.restore();
    }
  }
  private grain(c: Ctx, g: Spot): void {
    c.save();
    c.translate(g.x, g.y);
    c.rotate(g.x * 3);
    c.fillStyle = 'rgba(58, 31, 61, 0.22)';
    box(c, -0.18, -0.12, 0.42, 0.42, 0.08);
    c.fill();
    c.fillStyle = '#ffffff';
    box(c, -0.21, -0.21, 0.42, 0.42, 0.08);
    c.fill();
    c.fillStyle = '#cfe6ee';
    box(c, -0.21, 0.05, 0.42, 0.16, 0.06);
    c.fill();
    c.restore();
  }
  private ring(c: Ctx, p: Spot, r: number): void {
    c.strokeStyle = '#fffaf0';
    c.lineWidth = 0.22 + Math.sin(this.time * 7) * 0.08;
    circle(c, p.x, p.y, r);
    c.stroke();
    c.strokeStyle = '#2f7f93';
    c.setLineDash([0.5, 0.35]);
    c.lineWidth = 0.14;
    c.stroke();
    c.setLineDash([]);
  }
  private shade(c: Ctx, p: Spot, soon: boolean): void {
    c.fillStyle = 'rgba(47, 127, 147, 0.28)';
    circle(c, p.x, p.y, CUP);
    c.fill();
    if (soon) this.ring(c, p, CUP + 0.3);
  }
  private cup(c: Ctx, p: Cup, raid: Raid): void {
    const inside = Math.hypot(raid.x - p.x, raid.y - p.y) < CUP + 0.3;
    // A cup that walks: it wobbles, and somebody looks out from below.
    const walks = inside && raid.disguised;
    c.save();
    c.translate(p.x, p.y);
    if (walks && raid.moving) c.rotate(Math.sin(this.time * 13) * 0.09);
    c.globalAlpha = walks ? 0.8 : inside ? 0.35 : 1;
    c.fillStyle = 'rgba(58, 31, 61, 0.18)';
    circle(c, 0.14, 0.2, CUP);
    c.fill();
    c.fillStyle = '#7cc0cf';
    circle(c, 0, 0, CUP);
    c.fill();
    c.fillStyle = '#a9dbe4';
    circle(c, 0, 0, CUP * 0.84);
    c.fill();
    c.fillStyle = '#5da9bb';
    circle(c, 0, 0, CUP * 0.62);
    c.fill();
    c.fillStyle = '#8ccddb';
    circle(c, 0, 0, CUP * 0.52);
    c.fill();
    c.strokeStyle = '#ffffff';
    c.lineWidth = 0.13;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(0, 0, CUP * 0.73, Math.PI * 1.05, Math.PI * 1.45);
    c.stroke();
    if (walks)
      for (const s of [-1, 1]) {
        c.globalAlpha = 1;
        c.fillStyle = '#fff';
        circle(c, s * 0.36, CUP * 0.92, 0.3);
        c.fill();
        c.fillStyle = INK;
        circle(c, s * 0.36 + Math.sin(this.time * 4) * 0.09, CUP * 0.92, 0.15);
        c.fill();
      }
    c.restore();
  }

  private crowd(c: Ctx, raid: Raid): void {
    const t = this.time;
    // They duck as well.
    const size = raid.watched && (!raid.moving || raid.disguised) ? 0.46 : 0.62;
    for (let i = Math.min(raid.ants, 45); i >= 1; i--) {
      const k = i * 8;
      const p = raid.trail[k];
      const q = raid.trail[k - 2] ?? raid;
      if (!p) {
        // Not on the way yet: waits in the nest.
        if (i > 12) continue;
        const a = i * 2.4;
        c.save();
        c.translate(NEST.x + Math.cos(a) * 1.3, NEST.y + Math.sin(a) * 1.3);
        c.rotate(a + Math.sin(t + i) * 0.4);
        ant(c, 0.6, 0);
        c.restore();
        continue;
      }
      c.save();
      c.translate(p.x, p.y);
      c.rotate(Math.atan2(q.y - p.y, q.x - p.x));
      ant(c, size, raid.moving ? t * 16 + i : i);
      c.restore();
    }
  }
  /** New biscuits pop up one after the other. */
  private grown(raid: Raid, b: Biscuit): number {
    const q =
      (raid.time - raid.since) * 5 - raid.biscuits.indexOf(b) * 0.35 + 0.1;
    if (q >= 1) return raid.phase === 'carry' ? 1.3 : 1;
    return Math.max(0.01, Math.sin(Math.max(0, q) * 2.2) * 1.25);
  }
  private leader(c: Ctx, raid: Raid): void {
    const t = this.time;
    const n = raid.pile.length;
    // Below its biscuits, as if it were one, while the cat looks.
    const hides = raid.watched && !raid.moving;
    c.save();
    c.translate(raid.x, raid.y);
    c.save();
    if (raid.dizzy > 0) c.rotate(t * 5);
    c.fillStyle = 'rgba(255, 250, 240, 0.55)';
    circle(c, 0, 0, 1);
    c.fill();
    c.rotate(raid.turn);
    ant(c, hides ? 0.8 : 1.02, raid.moving ? t * 16 : 0, true, raid.dizzy > 0);
    c.restore();
    // The pile swings against the walk, the higher the more.
    const pull = raid.moving ? -Math.cos(raid.turn) * 0.12 : 0;
    this.leaning += (pull - this.lean) * 0.09 - this.leaning * 0.12;
    this.lean += this.leaning;
    const sway = this.lean + (raid.moving ? Math.sin(t * 9) * 0.02 : 0);
    let x = 0;
    let y = hides ? -0.15 : -0.95 + Math.sin(t * 12) * 0.05;
    for (let i = 0; i < n; i++) {
      c.save();
      c.translate(x, y);
      c.rotate(sway * i * 0.8 + Math.sin(i * 7) * 0.05);
      biscuit(c, raid.pile[i]!.value, 0.85);
      c.restore();
      x += sway * (i + 1) * 1.1;
      y -= 0.94;
    }
    const { gift } = raid;
    if (gift > n && n && !raid.watched && raid.cat.mood !== 'hunts') {
      // So many more, and there is a surprise.
      c.globalAlpha = 0.75;
      c.strokeStyle = '#b9792c';
      c.lineWidth = 0.09;
      c.setLineDash([0.22, 0.16]);
      for (let i = n; i < gift - 1; i++) {
        box(c, x - 0.75, y - 0.5, 1.5, 0.86, 0.14);
        c.stroke();
        y -= 0.94;
      }
      c.setLineDash([]);
      c.globalAlpha = 1;
      c.translate(x, y - 0.1 + Math.sin(t * 5) * 0.08);
      present(c, 0.62);
    } else if (hides) {
      // Two eyes look out from below.
      for (const s of [-1, 1]) {
        c.fillStyle = '#fff';
        circle(c, s * 0.28, 0.62, 0.2);
        c.fill();
        c.fillStyle = INK;
        circle(c, s * 0.28 + Math.sin(t * 3) * 0.06, 0.6, 0.1);
        c.fill();
      }
    }
    c.restore();
  }

  /** The look of the cat: everything else goes dark. */
  private stare(c: Ctx, raid: Raid, worn: readonly number[]): void {
    const k = raid.cat;
    const on = k.mood === 'peeks' ? 1 : raid.watched ? 0.45 : 0;
    this.gloom += (on - this.gloom) * 0.12;
    if (this.gloom < 0.02) return;
    c.fillStyle = `rgba(42, 24, 64, ${this.gloom * 0.42})`;
    c.fillRect(this.left, this.top, this.w / this.u, this.h / this.u);
    if (k.mood !== 'peeks') return;
    // Exactly as wide as the rules say, and redder the surer the cat gets.
    const open = Math.min(1, k.since / GLOW);
    const sure = Math.min(1, raid.doubt / GRACE);
    const color = `255, ${Math.round(240 - sure * 130)}, ${Math.round(150 - sure * 90)}`;
    c.save();
    c.translate(k.x, k.y);
    c.rotate(k.beam);
    const g = c.createLinearGradient(0, 0, 24, 0);
    g.addColorStop(0, `rgba(${color}, ${0.8 * open})`);
    g.addColorStop(1, `rgba(${color}, ${0.34 * open})`);
    c.fillStyle = g;
    const far = 40 * Math.tan(BEAM * open);
    poly(c, 0, 0, 40, -far, 40, far);
    c.fill();
    c.restore();
    if (Math.hypot(k.x - CUSHION.x, k.y - CUSHION.y) < 0.2) cushion(c, CUSHION);
    cat(c, k, this.time, worn);
  }

  /** Shows where all ants have to go now. */
  private hint(c: Ctx): void {
    const q = Math.sin(this.time * 6);
    c.save();
    c.translate(CUSHION.x, CUSHION.y);
    c.strokeStyle = '#d8402f';
    c.lineWidth = 0.28;
    c.setLineDash([0.8, 0.5]);
    c.lineDashOffset = -this.time * 2;
    circle(c, 0, 0, 2.9 + q * 0.12);
    c.stroke();
    c.setLineDash([]);
    c.fillStyle = '#d8402f';
    const x = -4.1 + q * 0.3;
    poly(c, x, -0.9, x + 1.2, 0, x, 0.9);
    c.fill();
    c.restore();
  }

  /** The sleeping cat on its cushion, on the backs of all ants. */
  private litter(c: Ctx, raid: Raid, worn: readonly number[]): void {
    const t = this.time;
    const up =
      raid.phase === 'lift'
        ? Math.max(0, raid.busy - 0.5) * 0.9 +
          (raid.busy < 0.6 ? Math.abs(Math.sin(t * 20)) * 0.12 : 0)
        : 0.72;
    const goes = raid.moving || raid.phase === 'parade';
    const { x, y } = raid.phase === 'lift' ? CUSHION : raid;
    c.save();
    c.translate(x, y);
    c.fillStyle = 'rgba(40, 24, 44, 0.3)';
    box(c, -2.4, -1.4, 5, 4.2, 1.2);
    c.fill();
    const n = Math.min(raid.ants + 1, 24);
    for (let i = 0; i < n; i++) {
      const a = Math.PI / 2 + (i / n) * TAU;
      // Around the edge of the cushion, all heading the same way.
      const px = Math.max(-1, Math.min(1, Math.cos(a) * 1.35)) * 2.4;
      const py = Math.max(-1, Math.min(1, Math.sin(a) * 1.35)) * 2.05;
      c.save();
      c.translate(px, py + 0.35);
      c.rotate(raid.phase === 'lift' ? a + Math.PI : raid.turn);
      ant(c, i ? 0.72 : 1, goes ? t * 16 + i : t * 5 + i, i === 0);
      c.restore();
    }
    c.translate(0, -up + (goes ? Math.sin(t * 11) * 0.07 : 0));
    c.rotate(goes ? Math.sin(t * 5.5) * 0.05 : 0);
    c.scale(1 + up * 0.1, 1 + up * 0.1);
    cushion(c, { x: 0, y: 0 });
    // After a wrong biscuit it opens its eyes twice, and shuts them again.
    const { hush } = raid;
    const open = hush > 0.2 && (hush < 0.6 || hush > 0.75);
    const mood = open ? 'peeks' : hush > 0 ? 'stirs' : 'carried';
    const k = { ...raid.cat, x: 0, y: 0, mood, beam: Math.PI / 2 } as const;
    cat(c, k, t, worn);
    c.restore();
  }

  private wave(c: Ctx, raid: Raid): void {
    const front = raid.front;
    if (!Number.isFinite(raid.level.calm)) return;
    // A bottle at the edge tips over in time.
    const tip = Math.max(0, Math.min(1, (WARN - raid.flood) / (WARN - 0.4)));
    c.save();
    c.translate(W - 2.2, -0.2);
    c.rotate(
      -0.12 -
        tip * 1.35 +
        (tip > 0 && tip < 1 ? Math.sin(this.time * 22) * 0.05 : 0)
    );
    c.fillStyle = '#f3b92f';
    box(c, -0.62, -2.4, 1.24, 2.4, 0.3);
    c.fill();
    c.fillStyle = '#fff3b8';
    box(c, -0.62, -1.6, 1.24, 0.75, 0.05);
    c.fill();
    c.fillStyle = '#f3b92f';
    box(c, -0.26, -3.2, 0.52, 1, 0.12);
    c.fill();
    c.fillStyle = '#d8402f';
    if (raid.flood > 0) {
      box(c, -0.31, -3.4, 0.62, 0.32, 0.08);
      c.fill();
    }
    c.restore();
    if (front === null) return;
    const edge = (y: number, shift: number): void => {
      for (let x = -0.2; x <= W + 0.2; x += 0.5)
        c.lineTo(x, y + Math.sin(x * 1.1 + this.time * 5 + shift) * 0.35);
    };
    c.save();
    c.beginPath();
    c.rect(-0.2, -0.2, W + 0.4, H + 0.4);
    c.clip();
    c.globalAlpha = 0.8;
    c.fillStyle = '#f8c93c';
    c.beginPath();
    c.moveTo(-0.2, front - 6);
    edge(front, 0);
    c.lineTo(W + 0.2, front - 6);
    c.closePath();
    c.fill();
    c.globalAlpha = 0.35;
    c.fillRect(-0.2, front - 6 - 5, W + 0.4, 5);
    c.globalAlpha = 1;
    c.strokeStyle = '#fffbe6';
    c.lineWidth = 0.42;
    c.beginPath();
    edge(front, 0);
    c.stroke();
    c.fillStyle = 'rgba(255, 255, 255, 0.8)';
    for (let i = 0; i < 26; i++) {
      const y = front - 0.8 - hash(i + 4) * 5;
      circle(
        c,
        hash(i) * W,
        y + Math.sin(this.time * 4 + i) * 0.2,
        0.1 + hash(i + 9) * 0.18
      );
      c.fill();
    }
    c.restore();
  }

  private dark(c: Ctx, raid: Raid): void {
    const g = c.createRadialGradient(raid.x, raid.y, 4, raid.x, raid.y, 17);
    g.addColorStop(0, 'rgba(24, 20, 70, 0)');
    g.addColorStop(1, 'rgba(24, 20, 70, 0.5)');
    c.fillStyle = g;
    c.fillRect(this.left, this.top, this.w / this.u, this.h / this.u);
  }

  /** Tells of a cat that hunts or looks while it is outside the picture. */
  private danger(c: Ctx, raid: Raid): void {
    const hunts = raid.cat.mood === 'hunts';
    if (hunts) {
      // Red around the edges, the closer the cat the stronger.
      const d = Math.hypot(raid.cat.x - raid.x, raid.cat.y - raid.y);
      const a = Math.max(0.12, 0.6 - d * 0.05);
      const { w, h } = this;
      const g = c.createRadialGradient(
        w / 2,
        h / 2,
        Math.min(w, h) * 0.42,
        w / 2,
        h / 2,
        Math.hypot(w, h) * 0.56
      );
      g.addColorStop(0, 'rgba(216, 40, 40, 0)');
      g.addColorStop(
        1,
        `rgba(216, 40, 40, ${a * (0.8 + Math.sin(this.time * 14) * 0.2)})`
      );
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
    const y = (raid.cat.y - this.top) * this.u;
    const looks = raid.watched || raid.cat.mood === 'peeks';
    if ((!hunts && !looks) || y > this.head - this.u) return;
    const x = Math.max(
      34,
      Math.min(this.w - 34, (raid.cat.x - this.left) * this.u)
    );
    c.save();
    c.translate(x, this.head + 66);
    c.fillStyle = hunts ? '#d8402f' : '#f8c93c';
    poly(c, -11, -12, 0, -26, 11, -12);
    c.fill();
    circle(c, 0, 4, 19 + Math.sin(this.time * 10) * 1.5);
    c.fill();
    c.fillStyle = '#e8954a';
    for (const s of [-1, 1]) {
      poly(c, s * 11, -8, s * 10, 4, s * 2, -3);
      c.fill();
    }
    circle(c, 0, 5, 11);
    c.fill();
    c.fillStyle = INK;
    for (const s of [-1, 1]) {
      if (raid.cat.mood === 'stirs') box(c, s * 4 - 2.5, 4, 5, 1.6);
      else circle(c, s * 4, 4, 2.4);
      c.fill();
    }
    c.restore();
  }

  /** Numbers at the edge for biscuits outside the picture. */
  private pointers(c: Ctx, raid: Raid): void {
    const used: number[] = [];
    for (const b of raid.biscuits) {
      const y = (b.y - this.top) * this.u;
      const up = y < this.head - 4;
      if (b.gone || (!up && y < this.h - 8)) continue;
      let x = (b.x - this.left) * this.u;
      for (const o of used) if (Math.abs(o - x) < 46) x = o + 46;
      used.push(x);
      const py = up ? this.head + 14 : this.h - 22;
      c.fillStyle = '#f5c878';
      const d = up ? -1 : 1;
      poly(c, x - 9, py + d * 10, x, py + d * 21, x + 9, py + d * 10);
      c.fill();
      box(c, x - 20, py - 13, 40, 26, 9);
      c.fill();
      label(c, String(b.value), x, py + 1, 18, INK);
    }
  }
}
