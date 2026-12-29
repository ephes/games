import { faceOf, type Face } from '../../core/face.ts';
import { box, circle, type Ctx, oval, poly } from '../../core/paint.ts';

/**
 * The friends in the garden. Each stands with its feet at 0, 0, looks at us
 * and is about as tall as its `SIZE`; Moritz is one unit tall.
 */
const SIZE: Record<string, number> = {
  maus: 0.62,
  frosch: 0.72,
  spatz: 0.6,
  ente: 0.8,
  eichhorn: 0.82,
  dachs: 1.02
};
const FUR: Record<string, [body: string, belly: string]> = {
  maus: ['#a9a1ad', '#e9e2ea'],
  frosch: ['#6fae3a', '#d9edab'],
  spatz: ['#9a6a42', '#f0dcc0'],
  ente: ['#fffaf0', '#fffaf0'],
  eichhorn: ['#d8763a', '#fbe3c6'],
  dachs: ['#6b6570', '#fffaf0']
};

export interface Pose {
  time: number;
  face?: Face;
  /** Both hands to the right, on the rope. */
  pulls?: boolean;
  /** 0 standing to 1 at the top of a jump. */
  hop?: number;
}

export function animal(c: Ctx, id: string, p: Pose): void {
  const s = SIZE[id] ?? 0.7;
  const [body, belly] = FUR[id] ?? FUR.maus!;
  const hop = p.hop ?? 0;
  c.save();
  c.scale(s, s);
  // Shadow stays on the ground.
  c.fillStyle = 'rgba(40, 60, 20, 0.2)';
  oval(c, 0, 0.01, 0.34 * (1 - hop * 0.4), 0.06);
  c.fill();
  c.translate(0, -hop * 0.5);
  // What is behind the body.
  if (id === 'maus') {
    c.strokeStyle = '#d99aa0';
    c.lineWidth = 0.05;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-0.24, -0.1);
    c.quadraticCurveTo(-0.62, -0.02, -0.56, -0.3 + Math.sin(p.time * 4) * 0.06);
    c.stroke();
    for (const x of [-1, 1]) {
      c.fillStyle = body;
      circle(c, x * 0.27, -0.9, 0.2);
      c.fill();
      c.fillStyle = '#f2b6b6';
      circle(c, x * 0.27, -0.89, 0.12);
      c.fill();
    }
  } else if (id === 'eichhorn') {
    c.fillStyle = '#b9591f';
    c.save();
    c.translate(-0.26, -0.08);
    c.rotate(Math.sin(p.time * 2.2) * 0.07);
    oval(c, -0.16, -0.42, 0.21, 0.46, -0.2);
    c.fill();
    circle(c, -0.14, -0.84, 0.19);
    c.fill();
    c.restore();
    c.fillStyle = body;
    for (const x of [-1, 1]) {
      poly(c, x * 0.3, -0.76, x * 0.28, -1.12, x * 0.08, -0.88);
      c.fill();
    }
  } else if (id === 'dachs') {
    c.fillStyle = '#3f3a45';
    for (const x of [-1, 1]) {
      circle(c, x * 0.26, -0.92, 0.1);
      c.fill();
    }
  } else if (id === 'spatz') {
    c.fillStyle = '#6e4526';
    poly(c, -0.24, -0.26, -0.62, -0.12, -0.56, -0.32, -0.3, -0.46);
    c.fill();
  } else if (id === 'ente') {
    c.fillStyle = '#efe3cc';
    poly(c, -0.26, -0.18, -0.6, -0.46, -0.3, -0.46);
    c.fill();
  }
  // Feet.
  c.fillStyle =
    id === 'ente' || id === 'spatz'
      ? '#f08a2a'
      : id === 'frosch'
        ? '#558d28'
        : '#e9a89a';
  for (const x of [-1, 1]) {
    oval(c, x * 0.16, -0.02, 0.13, 0.055);
    c.fill();
  }
  // Body and head in one, like a bean.
  c.fillStyle = body;
  if (id === 'frosch') box(c, -0.36, -0.9, 0.72, 0.88, 0.34);
  else box(c, -0.33, -0.98, 0.66, 0.96, 0.33);
  c.fill();
  c.fillStyle = belly;
  oval(c, 0, -0.24, 0.21, 0.19);
  c.fill();
  if (id === 'frosch') {
    c.fillStyle = body;
    for (const x of [-1, 1]) {
      circle(c, x * 0.17, -0.9, 0.16);
      c.fill();
    }
  }
  if (id === 'dachs') {
    c.fillStyle = '#fffaf0';
    box(c, -0.28, -0.95, 0.56, 0.56, 0.27);
    c.fill();
    c.fillStyle = '#3f3a45';
    for (const x of [-1, 1]) {
      oval(c, x * 0.15, -0.72, 0.08, 0.22, x * 0.12);
      c.fill();
    }
  }
  // Hands.
  c.fillStyle = body;
  for (const x of [-1, 1]) {
    if (p.pulls) oval(c, 0.26 + x * 0.09, -0.36, 0.13, 0.075, -0.15);
    else oval(c, x * 0.33, hop > 0.1 ? -0.56 : -0.3, 0.075, 0.13, x * -0.4);
    c.fill();
  }
  c.save();
  // A frog has its eyes on top of the head.
  const frog = id === 'frosch';
  c.translate(0, frog ? -0.86 : -0.66);
  faceOf(c, frog ? 0.52 : 0.33, p.face ?? 'froh', p.time);
  if (id === 'ente' || id === 'spatz') {
    c.fillStyle = id === 'ente' ? '#f5a623' : '#4c3526';
    const w = id === 'ente' ? 0.15 : 0.08;
    oval(c, 0, 0.09, w, 0.065);
    c.fill();
  } else if (id !== 'frosch') {
    c.fillStyle = id === 'maus' ? '#e8605e' : '#3a1f3d';
    oval(c, 0, 0.035, 0.045, 0.035);
    c.fill();
  }
  c.restore();
  c.restore();
}
