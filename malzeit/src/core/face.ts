import { circle, type Ctx, oval, TAU } from './paint.ts';

export type Face = 'froh' | 'staunt' | 'jubelt' | 'taumelt';

/** The face all figures share, for a head of radius `r` around 0, 0. */
export function faceOf(c: Ctx, r: number, face: Face, time: number): void {
  const ink = '#3a1f3d';
  const ex = r * 0.3;
  const ey = -r * 0.08;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.strokeStyle = ink;
  c.lineWidth = r * 0.075;
  if (face === 'jubelt') {
    for (const s of [-1, 1]) {
      c.beginPath();
      c.arc(s * ex, ey + r * 0.06, r * 0.13, Math.PI * 1.08, Math.PI * 1.92);
      c.stroke();
    }
  } else if (face === 'taumelt') {
    for (const s of [-1, 1]) {
      c.beginPath();
      for (let i = 0; i <= 18; i++) {
        const a = i * 0.62 + time * 7;
        const q = (i / 18) * r * 0.17;
        c.lineTo(s * ex + Math.cos(a) * q, ey + Math.sin(a) * q);
      }
      c.lineWidth = r * 0.05;
      c.stroke();
    }
  } else {
    const blink = time % 3.4 < 0.12;
    const big = face === 'staunt' ? 1.18 : 1;
    for (const s of [-1, 1]) {
      c.fillStyle = '#fff';
      oval(c, s * ex, ey, r * 0.17 * big, blink ? r * 0.02 : r * 0.2 * big);
      c.fill();
      if (blink) c.stroke();
      else {
        c.fillStyle = ink;
        circle(c, s * ex, ey - r * 0.05, r * 0.105);
        c.fill();
        c.fillStyle = '#fff';
        circle(c, s * ex + r * 0.035, ey - r * 0.095, r * 0.036);
        c.fill();
      }
    }
  }
  c.fillStyle = 'rgba(232, 92, 70, 0.35)';
  for (const s of [-1, 1]) {
    oval(c, s * r * 0.56, r * 0.19, r * 0.13, r * 0.085);
    c.fill();
  }
  c.lineWidth = r * 0.075;
  const my = r * 0.25;
  c.beginPath();
  if (face === 'staunt') {
    c.ellipse(0, my + r * 0.05, r * 0.09, r * 0.12, 0, 0, TAU);
    c.fillStyle = '#8c2f3a';
    c.fill();
    c.stroke();
  } else if (face === 'taumelt') {
    c.moveTo(-r * 0.2, my + r * 0.05);
    c.quadraticCurveTo(-r * 0.1, my - r * 0.06, 0, my + r * 0.05);
    c.quadraticCurveTo(r * 0.1, my + r * 0.16, r * 0.2, my + r * 0.05);
    c.stroke();
  } else {
    const w = r * (face === 'jubelt' ? 0.27 : 0.2);
    c.moveTo(-w, my);
    c.quadraticCurveTo(0, my + w * 1.35, w, my);
    if (face === 'jubelt') {
      c.closePath();
      c.fillStyle = '#8c2f3a';
      c.fill();
    }
    c.stroke();
  }
}
