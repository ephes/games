import { box, circle, type Ctx, oval, poly, TAU } from '../../core/paint.ts';
import { SLOTS } from './sim.ts';

/** What the ants put on the cat: four things for every blanket, in the order
 * hat, eyes, mouth, neck. */
export const THINGS = [
  'ein Strohhut',
  'eine Blumenbrille',
  'ein Schnurrbart',
  'ein Halstuch',
  'eine Badekappe',
  'eine Taucherbrille',
  'ein Schnorchel',
  'ein Schwimmring',
  'ein Vogelnest',
  'eine Eulenbrille',
  'ein Schnabel',
  'ein Federkragen',
  'ein Partyhut',
  'eine Sternbrille',
  'eine rote Nase',
  'eine Halskrause',
  'zwei Fühler',
  'eine Raumbrille',
  'ein Mondbart',
  'ein Umhang'
];
/** Who the cat is once the four things of a blanket are complete. */
export const ROLES = [
  'Mops, der Gärtner',
  'Mops, der Taucher',
  'Mops, der Vogel',
  'Mops, der Clown',
  'Mops aus dem Weltall'
];

/** Where things sit on a head of radius 1 around 0, 0. */
export interface Head {
  ex: number;
  ey: number;
  /** Nose and mouth. */
  ny: number;
  my: number;
  top: number;
  /** Below zero if the body is on the far side of the face. */
  neck: number;
}
export const FRONT: Head = {
  ex: 0.32,
  ey: -0.05,
  ny: 0.2,
  my: 0.42,
  top: -0.85,
  neck: 0.95
};
/** Seen from above, lying and running. */
export const LYING: Head = {
  ex: 0.45,
  ey: 0.27,
  ny: 0.86,
  my: 1.02,
  top: -0.55,
  neck: 0.85
};
export const RUNNING: Head = { ...LYING, neck: -0.85 };

const INK = '#3a1f3d';

function star(c: Ctx, x: number, y: number, r: number, inner = 0.48): void {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const q = i % 2 ? r * inner : r;
    c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  c.closePath();
}
const both = (draw: (s: number) => void): void => {
  draw(-1);
  draw(1);
};
/** Round frames; the eyes stay to be seen. */
function rings(c: Ctx, h: Head, color: string, r: number, w: number): void {
  c.strokeStyle = color;
  c.lineWidth = w;
  both(s => {
    circle(c, s * h.ex, h.ey, r);
    c.stroke();
  });
  c.beginPath();
  c.moveTo(-h.ex + r, h.ey);
  c.lineTo(h.ex - r, h.ey);
  c.stroke();
}

const HATS: ((c: Ctx, y: number) => void)[] = [
  (c, y) => {
    c.fillStyle = '#d9a441';
    oval(c, 0, y + 0.2, 1.4, 0.32);
    c.fill();
    c.fillStyle = '#f0c863';
    oval(c, 0, y + 0.14, 1.36, 0.28);
    c.fill();
    c.beginPath();
    c.moveTo(-0.72, y + 0.12);
    c.bezierCurveTo(-0.7, y - 0.95, 0.7, y - 0.95, 0.72, y + 0.12);
    c.closePath();
    c.fill();
    c.fillStyle = '#d8402f';
    c.beginPath();
    c.moveTo(-0.73, y + 0.14);
    c.quadraticCurveTo(0, y + 0.3, 0.73, y + 0.14);
    c.lineTo(0.7, y - 0.12);
    c.quadraticCurveTo(0, y + 0.04, -0.7, y - 0.12);
    c.closePath();
    c.fill();
  },
  (c, y) => {
    c.fillStyle = '#3b8ea5';
    c.beginPath();
    c.moveTo(-0.98, y + 0.5);
    c.bezierCurveTo(-0.95, y - 0.55, 0.95, y - 0.55, 0.98, y + 0.5);
    c.quadraticCurveTo(0, y + 0.18, -0.98, y + 0.5);
    c.fill();
    c.fillStyle = '#fff6e6';
    for (const [x, z] of [
      [-0.55, 0.05],
      [0, -0.12],
      [0.55, 0.05],
      [-0.25, 0.2],
      [0.28, 0.2]
    ] as const) {
      circle(c, x, y + z, 0.1);
      c.fill();
    }
  },
  (c, y) => {
    c.fillStyle = '#fff6e6';
    both(s => {
      oval(c, s * 0.3, y - 0.28, 0.2, 0.28, s * 0.2);
      c.fill();
    });
    c.fillStyle = '#ffd36b';
    circle(c, 0, y - 0.42, 0.26);
    c.fill();
    c.fillStyle = INK;
    both(s => {
      circle(c, s * 0.1, y - 0.46, 0.04);
      c.fill();
    });
    c.fillStyle = '#e58a2f';
    poly(c, -0.07, y - 0.38, 0.07, y - 0.38, 0, y - 0.27);
    c.fill();
    c.fillStyle = '#8a5a34';
    c.beginPath();
    c.moveTo(-0.95, y - 0.24);
    c.quadraticCurveTo(0, y, 0.95, y - 0.24);
    c.quadraticCurveTo(0.8, y + 0.36, 0, y + 0.36);
    c.quadraticCurveTo(-0.8, y + 0.36, -0.95, y - 0.24);
    c.fill();
    c.strokeStyle = '#c99a5c';
    c.lineWidth = 0.07;
    for (let i = 0; i < 6; i++) {
      c.beginPath();
      c.moveTo(-0.85 + i * 0.26, y - 0.08 + (i % 2) * 0.12);
      c.lineTo(-0.4 + i * 0.26, y + 0.02 + ((i + 1) % 2) * 0.14);
      c.stroke();
    }
  },
  (c, y) => {
    c.save();
    c.translate(0.1, y + 0.18);
    c.rotate(0.14);
    c.fillStyle = '#5b9cb0';
    poly(c, -0.6, 0, 0.6, 0, 0, -1.5);
    c.fill();
    c.save();
    c.clip();
    c.fillStyle = '#ffd36b';
    for (const z of [-0.25, -0.75, -1.25]) {
      c.save();
      c.translate(0, z);
      c.rotate(-0.3);
      c.fillRect(-1, -0.1, 2, 0.2);
      c.restore();
    }
    c.restore();
    c.fillStyle = '#d8402f';
    circle(c, 0, -1.5, 0.22);
    c.fill();
    c.restore();
  },
  (c, y) => {
    c.strokeStyle = '#7b6ab8';
    c.lineWidth = 0.1;
    both(s => {
      c.beginPath();
      c.moveTo(s * 0.3, y + 0.2);
      c.quadraticCurveTo(s * 0.3, y - 0.5, s * 0.75, y - 0.75);
      c.stroke();
      c.fillStyle = '#93c83e';
      circle(c, s * 0.78, y - 0.78, 0.24);
      c.fill();
      c.fillStyle = '#e4f7b0';
      circle(c, s * 0.78 - 0.08, y - 0.86, 0.08);
      c.fill();
    });
  }
];

const EYES: ((c: Ctx, h: Head) => void)[] = [
  (c, h) => {
    both(s => {
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU;
        c.fillStyle = i % 2 ? '#fffaf0' : '#f6c3cf';
        circle(
          c,
          s * h.ex + Math.cos(a) * 0.32,
          h.ey + Math.sin(a) * 0.32,
          0.13
        );
        c.fill();
      }
    });
    rings(c, h, '#ee6f8f', 0.23, 0.08);
  },
  (c, h) => {
    const w = h.ex + 0.42;
    c.fillStyle = 'rgba(150, 222, 236, 0.45)';
    box(c, -w, h.ey - 0.32, 2 * w, 0.64, 0.28);
    c.fill();
    c.strokeStyle = '#e58a2f';
    c.lineWidth = 0.13;
    c.stroke();
    c.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    c.lineWidth = 0.07;
    c.beginPath();
    c.moveTo(-w + 0.2, h.ey + 0.08);
    c.lineTo(-w + 0.42, h.ey - 0.18);
    c.stroke();
  },
  (c, h) => {
    rings(c, h, '#6b4423', 0.3, 0.13);
    c.fillStyle = 'rgba(255, 211, 107, 0.35)';
    both(s => {
      circle(c, s * h.ex, h.ey, 0.27);
      c.fill();
    });
  },
  (c, h) => {
    c.fillStyle = '#ee6f8f';
    both(s => {
      star(c, s * h.ex, h.ey, 0.5, 0.62);
      // A hole to look through.
      c.moveTo(s * h.ex + 0.22, h.ey);
      c.arc(s * h.ex, h.ey, 0.22, 0, TAU, true);
      c.fill();
    });
  },
  (c, h) => {
    const w = h.ex + 0.5;
    c.fillStyle = 'rgba(110, 214, 224, 0.5)';
    box(c, -w, h.ey - 0.24, 2 * w, 0.48, 0.24);
    c.fill();
    c.strokeStyle = '#c9ccd8';
    c.lineWidth = 0.12;
    c.stroke();
    c.fillStyle = '#d8402f';
    both(s => {
      circle(c, s * w, h.ey, 0.13);
      c.fill();
    });
  }
];

const MOUTHS: ((c: Ctx, h: Head) => void)[] = [
  (c, h) => {
    const y = (h.ny + h.my) / 2 + 0.06;
    c.fillStyle = INK;
    both(s => {
      c.beginPath();
      c.moveTo(0, y - 0.09);
      c.bezierCurveTo(s * 0.3, y - 0.22, s * 0.5, y + 0.22, s * 0.86, y - 0.16);
      c.bezierCurveTo(s * 0.78, y + 0.34, s * 0.3, y + 0.34, 0, y + 0.09);
      c.fill();
    });
  },
  (c, h) => {
    c.strokeStyle = '#e58a2f';
    c.lineWidth = 0.2;
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(0, h.my + 0.04);
    c.lineTo(0.7, h.my + 0.1);
    c.quadraticCurveTo(1.22, h.my + 0.1, 1.24, h.my - 0.5);
    c.lineTo(1.24, h.ey - 0.75);
    c.stroke();
    c.strokeStyle = '#fff6e6';
    c.beginPath();
    c.moveTo(1.24, h.ey - 0.75);
    c.lineTo(1.24, h.ey - 1);
    c.stroke();
  },
  (c, h) => {
    const y = h.ny;
    c.fillStyle = '#c96a1e';
    poly(c, -0.3, y + 0.05, 0.3, y + 0.05, 0, y + 0.62);
    c.fill();
    c.fillStyle = '#f3a52f';
    c.beginPath();
    c.moveTo(-0.4, y + 0.06);
    c.quadraticCurveTo(0, y - 0.4, 0.4, y + 0.06);
    c.quadraticCurveTo(0.14, y + 0.16, 0, y + 0.44);
    c.quadraticCurveTo(-0.14, y + 0.16, -0.4, y + 0.06);
    c.fill();
  },
  (c, h) => {
    c.fillStyle = '#d8402f';
    circle(c, 0, h.ny + 0.02, 0.3);
    c.fill();
    c.fillStyle = 'rgba(255, 255, 255, 0.75)';
    circle(c, -0.1, h.ny - 0.09, 0.08);
    c.fill();
  },
  (c, h) => {
    const y = h.my + 0.1;
    c.fillStyle = '#f3f1fb';
    for (const [x, z, r] of [
      [-0.5, 0, 0.24],
      [0.5, 0, 0.24],
      [-0.28, 0.24, 0.28],
      [0.28, 0.24, 0.28],
      [0, 0.44, 0.32]
    ] as const) {
      circle(c, x, y + z, r);
      c.fill();
    }
    c.fillStyle = '#ffd36b';
    star(c, 0, y + 0.44, 0.2);
    c.fill();
  }
];

/** All of these hang on `side`, the side of the body. */
const NECKS: ((c: Ctx, y: number, side: number) => void)[] = [
  (c, y, d) => {
    c.fillStyle = '#d8402f';
    c.beginPath();
    c.moveTo(-0.95, y - d * 0.2);
    c.quadraticCurveTo(0, y + d * 0.2, 0.95, y - d * 0.2);
    c.lineTo(0, y + d * 0.95);
    c.closePath();
    c.fill();
    c.fillStyle = '#fff6e6';
    for (const [x, z] of [
      [-0.45, 0.16],
      [0, 0.24],
      [0.45, 0.16],
      [-0.2, 0.5],
      [0.2, 0.5]
    ] as const) {
      circle(c, x, y + d * z, 0.07);
      c.fill();
    }
  },
  (c, y, d) => {
    c.lineWidth = 0.42;
    for (let i = 0; i < 10; i++) {
      c.strokeStyle = i % 2 ? '#fff6e6' : '#d8402f';
      c.beginPath();
      c.ellipse(
        0,
        y - d * 0.1,
        1.35,
        0.62,
        0,
        (i / 10) * TAU,
        ((i + 1.05) / 10) * TAU
      );
      c.stroke();
    }
  },
  (c, y, d) => {
    const colors = ['#5b9cb0', '#93c83e', '#ffd36b', '#ee6f8f'];
    for (let i = 0; i < 9; i++) {
      const a = (i / 8) * Math.PI;
      c.fillStyle = colors[i % 4]!;
      oval(
        c,
        Math.cos(a) * 1.02,
        y - d * 0.35 + d * Math.sin(a) * 0.62,
        0.46,
        0.18,
        d * a
      );
      c.fill();
    }
  },
  (c, y, d) => {
    const at = y - d * 0.2;
    c.fillStyle = '#5b9cb0';
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      circle(c, Math.cos(a) * 1.25, at + Math.sin(a) * 0.62, 0.22);
      c.fill();
    }
    c.fillStyle = '#fffaf0';
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      circle(c, Math.cos(a) * 1.14, at + Math.sin(a) * 0.54, 0.22);
      c.fill();
    }
    oval(c, 0, at, 1.1, 0.5);
    c.fill();
  },
  (c, y, d) => {
    c.fillStyle = '#5a4a9c';
    c.beginPath();
    c.moveTo(-0.8, y - d * 0.3);
    c.lineTo(0.8, y - d * 0.3);
    c.quadraticCurveTo(1.25, y + d * 0.7, 1.55, y + d * 1.15);
    c.quadraticCurveTo(0.8, y + d * 1.5, 0, y + d * 1.2);
    c.quadraticCurveTo(-0.8, y + d * 1.5, -1.55, y + d * 1.15);
    c.quadraticCurveTo(-1.25, y + d * 0.7, -0.8, y - d * 0.3);
    c.fill();
    c.fillStyle = '#ffd36b';
    for (const [x, z] of [
      [-0.8, 0.8],
      [0.85, 0.9],
      [0.1, 0.75]
    ] as const) {
      star(c, x, y + d * z, 0.17);
      c.fill();
    }
  }
];

const has = (worn: readonly number[], slot: number): number | null => {
  const t = worn[slot];
  return t === undefined || t < 0 ? null : Math.floor(t / SLOTS);
};
/** What lies around the neck; to be drawn before the head. */
export function neckwear(c: Ctx, worn: readonly number[], h: Head): void {
  const n = has(worn, 3);
  c.lineCap = 'butt';
  if (n !== null) NECKS[n]!(c, h.neck, Math.sign(h.neck));
}
/** Hat, glasses and what is on the mouth; to be drawn after the head. */
export function headwear(c: Ctx, worn: readonly number[], h: Head): void {
  c.lineCap = 'round';
  const mouth = has(worn, 2);
  if (mouth !== null) MOUTHS[mouth]!(c, h);
  const eyes = has(worn, 1);
  if (eyes !== null) EYES[eyes]!(c, h);
  const hat = has(worn, 0);
  if (hat !== null) HATS[hat]!(c, h.top);
}
/** One thing alone, about 2 wide and high around 0, 0. */
export function single(c: Ctx, thing: number): void {
  const slot = thing % SLOTS;
  const worn = [-1, -1, -1, -1];
  worn[slot] = thing;
  c.save();
  if (slot === 0) c.translate(0, -FRONT.top + 0.25);
  if (slot === 1) c.translate(0, -FRONT.ey);
  if (slot === 2) c.translate(0, -0.42);
  if (slot === 3) c.translate(0, -FRONT.neck - 0.15);
  neckwear(c, worn, FRONT);
  headwear(c, worn, FRONT);
  c.restore();
}
