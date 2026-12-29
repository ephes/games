import {
  box,
  circle,
  type Ctx,
  down,
  hash,
  oval,
  poly
} from '../../core/paint.ts';
import type { Bed } from './garden.ts';

/** The harvested thing alone, about one unit wide around 0, 0. */
export function fruit(c: Ctx, id: string): void {
  const leaf = (x: number, y: number, turn: number, s = 1): void => {
    c.fillStyle = '#5d9a34';
    oval(c, x, y, 0.08 * s, 0.24 * s, turn);
    c.fill();
  };
  switch (id) {
    case 'radies':
      leaf(-0.13, -0.38, -0.5);
      leaf(0.13, -0.38, 0.5);
      leaf(0, -0.44, 0);
      c.fillStyle = '#e0366b';
      circle(c, 0, 0.02, 0.32);
      c.fill();
      c.fillStyle = '#fff5f2';
      poly(c, -0.16, 0.28, 0.16, 0.28, 0, 0.55);
      c.fill();
      c.fillStyle = 'rgba(255, 255, 255, 0.5)';
      oval(c, -0.12, -0.08, 0.07, 0.11, 0.5);
      c.fill();
      break;
    case 'moehre':
      leaf(-0.12, -0.42, -0.4);
      leaf(0.12, -0.42, 0.4);
      leaf(0, -0.46, 0);
      c.fillStyle = '#f0832a';
      c.beginPath();
      c.moveTo(-0.24, -0.2);
      c.quadraticCurveTo(0, -0.36, 0.24, -0.2);
      c.quadraticCurveTo(0.16, 0.25, 0, 0.55);
      c.quadraticCurveTo(-0.16, 0.25, -0.24, -0.2);
      c.fill();
      c.strokeStyle = '#c95f16';
      c.lineWidth = 0.04;
      c.beginPath();
      c.moveTo(-0.16, -0.02);
      c.lineTo(0, 0);
      c.moveTo(0.13, 0.14);
      c.lineTo(0.01, 0.17);
      c.stroke();
      break;
    case 'erdbeere':
      c.fillStyle = '#e02f3a';
      c.beginPath();
      c.moveTo(0, 0.48);
      c.bezierCurveTo(-0.62, 0.08, -0.42, -0.36, 0, -0.24);
      c.bezierCurveTo(0.42, -0.36, 0.62, 0.08, 0, 0.48);
      c.fill();
      c.fillStyle = '#ffe08a';
      for (const [x, y] of [
        [-0.2, -0.05],
        [0.18, -0.06],
        [0, 0.08],
        [-0.13, 0.2],
        [0.14, 0.2]
      ] as const) {
        oval(c, x, y, 0.024, 0.04);
        c.fill();
      }
      for (const t of [-1.1, -0.4, 0.4, 1.1])
        leaf(t * 0.16, -0.3, t * 1.1, 0.75);
      break;
    case 'tomate':
      c.fillStyle = '#e4432d';
      oval(c, 0, 0.06, 0.42, 0.38);
      c.fill();
      c.fillStyle = 'rgba(255, 255, 255, 0.45)';
      oval(c, -0.17, -0.08, 0.07, 0.11, 0.6);
      c.fill();
      for (const t of [-1.3, -0.5, 0.5, 1.3]) leaf(t * 0.12, -0.28, t, 0.7);
      break;
    case 'mais':
      c.fillStyle = '#ffd34d';
      oval(c, 0, -0.04, 0.2, 0.5);
      c.fill();
      c.fillStyle = '#e6a91f';
      for (let y = -4; y <= 2; y++)
        for (let x = -1; x <= 1; x++) {
          circle(c, x * 0.1 + (y % 2) * 0.03, y * 0.1, 0.028);
          c.fill();
        }
      c.fillStyle = '#6ba63c';
      for (const s of [-1, 1]) {
        c.beginPath();
        c.moveTo(0, 0.56);
        c.quadraticCurveTo(s * 0.44, 0.3, s * 0.3, -0.22);
        c.quadraticCurveTo(s * 0.1, 0.1, 0, 0.56);
        c.fill();
      }
      break;
    default:
      c.fillStyle = '#d96a17';
      oval(c, -0.24, 0.08, 0.26, 0.36);
      c.fill();
      oval(c, 0.24, 0.08, 0.26, 0.36);
      c.fill();
      c.fillStyle = '#f28c28';
      oval(c, 0, 0.08, 0.24, 0.39);
      c.fill();
      c.strokeStyle = '#4f7f2e';
      c.lineWidth = 0.11;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(0, -0.28);
      c.quadraticCurveTo(0.02, -0.44, 0.14, -0.46);
      c.stroke();
  }
}

/** One plant from sprout to ripe, standing at 0, 0 and one unit wide. */
export function plantAt(c: Ctx, id: string, g: number, sway: number): void {
  c.save();
  c.rotate(sway * 0.09 * g);
  if (g < 0.12) {
    c.fillStyle = '#8a5a34';
    oval(c, 0, -0.04, 0.2, 0.1);
    c.fill();
    c.restore();
    return;
  }
  const h = 0.2 + Math.min(1, g * 1.15) * 0.6;
  c.fillStyle = g < 0.55 ? '#8cc152' : '#639f39';
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(s * h * 0.75, -h * 0.35, s * h * 0.55, -h);
    c.quadraticCurveTo(s * h * 0.1, -h * 0.7, 0, 0);
    c.fill();
  }
  c.fillStyle = '#76b043';
  oval(c, 0, -h * 0.55, h * 0.16, h * 0.55);
  c.fill();
  if (g > 0.6) {
    const s = g >= 1 ? 0.82 : 0.3 + (g - 0.6) * 0.9;
    c.translate(0, -h * 0.5);
    c.scale(s, s);
    fruit(c, id);
  }
  c.restore();
}

export interface BedLook {
  growth: number;
  /** Rows counted so far while the solution is shown; -1 is none. */
  counted?: number;
  time: number;
}

/** Where the plants of a bed stand and how big they are. */
export function places(
  w: number,
  h: number,
  a: number,
  b: number
): {
  rim: number;
  size: number;
  ch: number;
  x(i: number): number;
  y(row: number): number;
} {
  const rim = Math.max(5, Math.min(w, h) * 0.055);
  const iw = w - rim * 3.2;
  const ih = h - rim * 3.6;
  const ch = ih / a;
  // Close enough together that a row reads as a row.
  const cw = Math.min(iw / b, Math.max(ch * 2, iw / 9));
  const x1 = rim * 1.6 + (iw - cw * b) / 2;
  return {
    rim,
    ch,
    // Plants may be taller than their row, rows in front cover those behind.
    size: Math.min(cw * 1.05, ch * 1.5, h * 0.42),
    x: i => x1 + (i + 0.5) * cw,
    y: row => rim * 1.4 + (row + 1) * ch - ch * 0.12
  };
}

/** A bed seen from above and in front, `a` rows with `b` plants each. */
export function bed(
  c: Ctx,
  w: number,
  h: number,
  b: Pick<Bed, 'a' | 'b' | 'crop' | 'giant' | 'gold'> | null,
  look: BedLook
): void {
  const { rim, ch, size, x, y } = places(w, h, b?.a ?? 5, b?.b ?? 5);
  c.fillStyle = 'rgba(58, 60, 20, 0.22)';
  box(c, 0, rim * 0.6, w, h - rim * 0.6, rim * 1.2);
  c.fill();
  c.fillStyle = b?.gold
    ? down(c, 0, h, '#ffe28a', '#e0a01c')
    : down(c, 0, h, '#c98d52', '#9a6231');
  box(c, 0, 0, w, h - rim * 0.7, rim);
  c.fill();
  c.fillStyle = down(c, rim, h, '#6f4526', '#5a3519');
  box(c, rim, rim, w - rim * 2, h - rim * 2.7, rim * 0.6);
  c.fill();
  if (!b) {
    c.strokeStyle = 'rgba(255, 230, 190, 0.16)';
    c.lineWidth = rim * 0.35;
    c.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      c.beginPath();
      c.moveTo(rim * 2.6, y(i) - ch * 0.38);
      c.lineTo(w - rim * 2.6, y(i) - ch * 0.38);
      c.stroke();
    }
    return;
  }
  const ripe = look.growth >= 1 && look.counted === undefined;
  if (b.giant) {
    // It trembles, as if it could hardly wait.
    const big = Math.min(w * 0.8, h * 0.92) * (0.35 + look.growth * 0.65);
    c.save();
    c.translate(w / 2 + (ripe ? Math.sin(look.time * 31) * 1.2 : 0), h * 0.86);
    c.scale(big * 1.25, big);
    c.fillStyle = '#7d5030';
    oval(c, 0, 0, 0.42, 0.13);
    c.fill();
    c.scale(0.8, 1);
    plantAt(c, b.crop, look.growth, Math.sin(look.time * 1.7));
    c.restore();
    return;
  }
  for (let r = 0; r < b.a; r++) {
    const lit = look.counted !== undefined && r < look.counted;
    c.fillStyle = lit ? 'rgba(255, 211, 107, 0.55)' : 'rgba(0, 0, 0, 0.12)';
    box(
      c,
      rim * 1.6,
      y(r) - ch * 0.8,
      w - rim * 3.2,
      ch * 0.86,
      Math.min(ch * 0.4, rim)
    );
    c.fill();
    for (let i = 0; i < b.b; i++) {
      c.save();
      c.translate(x(i), y(r));
      const hop = ripe
        ? Math.max(0, Math.sin(look.time * 3 - i * 0.45 - r * 0.3)) ** 8 * 0.12
        : 0;
      c.translate(0, -hop * size);
      c.scale(size, size);
      plantAt(c, b.crop, look.growth, Math.sin(look.time * 1.7 + i * 0.7 + r));
      c.restore();
    }
  }
  if (b.gold) {
    c.fillStyle = '#fff3b8';
    for (let i = 0; i < 7; i++) {
      const s = Math.max(0, Math.sin(look.time * 2.2 + i * 2.1)) * rim * 1.5;
      const px = rim * 2 + hash(i + 2) * (w - rim * 4);
      const py = rim * 2 + hash(i + 21) * (h - rim * 5);
      const k = s * 0.24;
      // prettier-ignore
      poly(c, px, py - s, px + k, py - k, px + s, py, px + k, py + k,
        px, py + s, px - k, py + k, px - s, py, px - k, py - k);
      c.fill();
    }
  }
}

/** A customer, always the same one for the same number. */
export function person(c: Ctx, n: number): void {
  const skin = ['#f3c9a5', '#e0a878', '#a8704a', '#f7d7bd'][
    Math.floor(hash(n + 3) * 4)
  ]!;
  const hair = ['#e9e4dc', '#5a3825', '#1f1a1d', '#b5562a', '#d9b24a'][
    Math.floor(hash(n + 11) * 5)
  ]!;
  const coat = ['#d8402f', '#2f7f93', '#86487e', '#5d8a3a', '#e0a526'][n % 5]!;
  c.fillStyle = coat;
  c.beginPath();
  c.ellipse(0, 0.95, 0.72, 0.55, 0, Math.PI, 0);
  c.fill();
  c.fillStyle = hair;
  circle(c, 0, -0.1, 0.52);
  c.fill();
  if (n % 2 === 0) {
    circle(c, -0.42, 0.22, 0.22);
    c.fill();
    circle(c, 0.42, 0.22, 0.22);
    c.fill();
  }
  c.fillStyle = skin;
  oval(c, 0, 0.06, 0.42, 0.46);
  c.fill();
  c.fillStyle = hair;
  c.beginPath();
  c.ellipse(0, -0.24, 0.43, 0.22, n % 3 === 0 ? 0.2 : -0.15, Math.PI, 0);
  c.fill();
  c.fillStyle = '#3a1f3d';
  for (const s of [-1, 1]) {
    circle(c, s * 0.16, 0.05, 0.05);
    c.fill();
  }
  if (n === 7 || n === 1) {
    // Cap
    c.fillStyle = n === 7 ? '#27406e' : '#fffaf0';
    box(c, -0.4, -0.58, 0.8, 0.28, 0.12);
    c.fill();
    c.fillRect(-0.46, -0.34, 0.92, 0.09);
  }
  if (n === 6 || n === 0) {
    c.strokeStyle = '#3a1f3d';
    c.lineWidth = 0.035;
    for (const s of [-1, 1]) {
      circle(c, s * 0.16, 0.05, 0.12);
      c.stroke();
    }
  }
  c.strokeStyle = '#3a1f3d';
  c.lineWidth = 0.05;
  c.lineCap = 'round';
  c.beginPath();
  c.arc(0, 0.18, 0.13, 0.25, Math.PI - 0.25);
  c.stroke();
}

/** Sky, hills, house and what has been bought for the garden. */
export function scenery(
  c: Ctx,
  w: number,
  h: number,
  horizon: number,
  helpers: string[],
  shed = true
): void {
  c.fillStyle = down(c, 0, horizon, '#9fd8ea', '#e6f5dc');
  c.fillRect(0, 0, w, horizon + 2);
  const u = Math.min(horizon / 3.2, 46);
  c.fillStyle = '#fff3b8';
  circle(c, w * 0.84, u * 0.9, u * 0.5);
  c.fill();
  c.fillStyle = 'rgba(255, 255, 255, 0.85)';
  for (const [x, y] of [
    [0.2, 0.5],
    [0.52, 0.9],
    [0.7, 0.35]
  ] as const)
    for (const [dx, r] of [
      [-0.5, 0.26],
      [0, 0.4],
      [0.5, 0.28]
    ] as const) {
      circle(c, w * x + dx * u, u * y, r * u);
      c.fill();
    }
  c.fillStyle = '#a9d48f';
  for (let i = 0; i < 6; i++) {
    oval(
      c,
      (i / 5) * w,
      horizon + u * 0.5,
      w * 0.17,
      u * (1.2 + hash(i) * 0.7)
    );
    c.fill();
  }
  c.fillStyle = down(c, horizon - 4, h, '#8cc468', '#5f9c48');
  c.fillRect(0, horizon, w, h - horizon);
  if (shed) {
    // Garden shed.
    c.save();
    c.translate(Math.max(u * 1.6, w * 0.09), horizon + u * 0.25);
    c.scale(u, u);
    c.fillStyle = '#fffaf0';
    box(c, -0.9, -1.2, 1.8, 1.2, 0.04);
    c.fill();
    c.fillStyle = '#d8402f';
    poly(c, -1.15, -1.1, 0, -2, 1.15, -1.1);
    c.fill();
    c.fillStyle = '#2f7f93';
    box(c, -0.62, -0.85, 0.5, 0.85, 0.05);
    c.fill();
    c.fillStyle = '#ffd36b';
    box(c, 0.15, -0.85, 0.45, 0.42, 0.04);
    c.fill();
    c.restore();
  }
  // Fence.
  c.fillStyle = '#fffaf0';
  for (let x = -4; x < w; x += u * 0.62) {
    poly(
      c,
      x,
      horizon + u * 0.3,
      x,
      horizon - u * 0.3,
      x + u * 0.14,
      horizon - u * 0.44,
      x + u * 0.28,
      horizon - u * 0.3,
      x + u * 0.28,
      horizon + u * 0.3
    );
    c.fill();
  }
  c.fillRect(0, horizon - u * 0.12, w, u * 0.12);
  // Tufts of grass and daisies.
  for (let i = 0; i < 60; i++) {
    const x = hash(i) * w;
    const y = horizon + u * 0.7 + hash(i + 90) * (h - horizon - u);
    c.fillStyle = i % 4 ? 'rgba(48, 100, 40, 0.28)' : '#fffaf0';
    if (i % 4) poly(c, x, y, x + 3, y - 9, x + 6, y, x + 9, y - 7, x + 11, y);
    else circle(c, x, y, 3);
    c.fill();
  }
  const place = (id: string, x: number, paint: () => void): void => {
    if (!helpers.includes(id)) return;
    c.save();
    c.translate(x, horizon + u * 0.55);
    c.scale(u, u);
    paint();
    c.restore();
  };
  place('bienen', w * 0.4, () => {
    c.fillStyle = '#e0a93f';
    for (let i = 0; i < 4; i++) {
      box(c, -0.5 + i * 0.07, -0.32 - i * 0.24, 1 - i * 0.14, 0.26, 0.13);
      c.fill();
    }
    c.fillStyle = '#5a3519';
    circle(c, 0, -0.22, 0.11);
    c.fill();
  });
  place('regentonne', w * 0.55, () => {
    c.fillStyle = '#2f7f93';
    box(c, -0.45, -1.05, 0.9, 1.05, 0.16);
    c.fill();
    c.fillStyle = '#8fd0de';
    oval(c, 0, -1.02, 0.4, 0.1);
    c.fill();
    c.fillStyle = 'rgba(255, 255, 255, 0.35)';
    box(c, -0.45, -0.72, 0.9, 0.07);
    c.fill();
    box(c, -0.45, -0.32, 0.9, 0.07);
    c.fill();
  });
  place('igel', w * 0.7, () => {
    c.fillStyle = '#6b4a35';
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI + (i / 12) * Math.PI * 0.86;
      poly(
        c,
        Math.cos(a - 0.16) * 0.45,
        Math.sin(a - 0.16) * 0.42,
        Math.cos(a) * 0.68,
        Math.sin(a) * 0.64,
        Math.cos(a + 0.16) * 0.45,
        Math.sin(a + 0.16) * 0.42
      );
      c.fill();
    }
    c.beginPath();
    c.arc(0, 0, 0.5, Math.PI, 0);
    c.fill();
    c.fillStyle = '#e9c9a5';
    c.beginPath();
    c.moveTo(0.22, 0);
    c.quadraticCurveTo(0.3, -0.42, 0.52, -0.3);
    c.lineTo(0.78, -0.06);
    c.lineTo(0.7, 0);
    c.fill();
    c.fillStyle = '#3a1f3d';
    circle(c, 0.78, -0.07, 0.06);
    c.fill();
    circle(c, 0.52, -0.18, 0.04);
    c.fill();
  });
}
