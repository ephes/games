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

const INK = '#3a1f3d';
const SHELLS = ['#fff4e0', '#f3cfa2', '#e8b487', '#fbe6c8', '#dfeae0'];

function eggPath(c: Ctx, r: number): void {
  c.beginPath();
  c.moveTo(0, -r * 1.3);
  c.bezierCurveTo(r * 0.72, -r * 1.3, r, -r * 0.35, r, r * 0.12);
  c.bezierCurveTo(r, r * 0.72, r * 0.55, r, 0, r);
  c.bezierCurveTo(-r * 0.55, r, -r, r * 0.72, -r, r * 0.12);
  c.bezierCurveTo(-r, -r * 0.35, -r * 0.72, -r * 1.3, 0, -r * 1.3);
  c.closePath();
}

export function egg(
  c: Ctx,
  r: number,
  n: number,
  face: Face | null,
  time: number
): void {
  c.fillStyle = SHELLS[n % SHELLS.length]!;
  eggPath(c, r);
  c.fill();
  c.fillStyle = 'rgba(120, 70, 40, 0.13)';
  c.save();
  c.clip();
  circle(c, r * 0.5, r * 0.55, r * 1.1);
  c.rect(-r * 2, -r * 2, r * 4, r * 4);
  c.fill('evenodd');
  c.restore();
  if (face) faceOf(c, r * 0.95, face, time);
}

export interface Look {
  /** Seconds left, or null in an exam. */
  left: number | null;
  /** What stands on the timer in an exam. */
  sign: string;
  /** Eggs so far and how many a carton holds. */
  eggs: number;
  slots: number;
}

export class View {
  private w = 1;
  private h = 1;
  /** Part of the picture the task card leaves free. */
  private room = { x: 0, y: 0, w: 1, h: 1 };
  private time = 0;
  private mood: { face: Face; until: number } = { face: 'froh', until: 0 };
  private flying: { t: number; slot: number; n: number }[] = [];
  private shake = 0;

  size(w: number, h: number, room: View['room']): void {
    this.w = w;
    this.h = h;
    this.room = room;
  }
  feel(face: Face, secs: number): void {
    this.mood = { face, until: this.time + secs };
  }
  /** One more egg jumps into the carton. */
  lay(eggs: number, slots: number): void {
    this.flying.push({ t: 0, slot: (eggs - 1) % slots, n: eggs - 1 });
    this.feel('jubelt', 0.7);
  }
  ring(): void {
    this.shake = 1;
  }
  clear(): void {
    this.flying = [];
    this.shake = 0;
  }

  draw(c: Ctx, look: Look, dpr: number): void {
    this.time += 1 / 60;
    this.shake = Math.max(0, this.shake - 1 / 90);
    const { room, time } = this;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const u = Math.min(room.w / 8.6, room.h / 6.9);
    const mid = room.x + room.w / 2;
    const table = room.y + room.h / 2 + u * 0.55;
    this.kitchen(c, table, u);

    c.save();
    c.translate(mid, table - u * 1.4);
    if (this.shake > 0) {
      c.translate(Math.sin(time * 60) * u * 0.07 * this.shake, 0);
      c.rotate(Math.sin(time * 47) * 0.06 * this.shake);
    }
    c.scale(u, u);
    this.timer(c, look);
    c.restore();

    const cols = look.slots / 2;
    const gap = Math.min(1.25, 7.8 / cols);
    c.save();
    c.translate(mid, table + u * 1.35);
    c.scale(u, u);
    this.carton(c, look, cols, gap);
    c.restore();
  }

  private slot(i: number, cols: number, gap: number): [number, number] {
    return [((i % cols) - (cols - 1) / 2) * gap, i < cols ? -0.35 : 0.5];
  }

  private carton(c: Ctx, look: Look, cols: number, gap: number): void {
    const { eggs, slots } = look;
    const w = cols * gap + 0.5;
    // A full carton stays a moment, until the next egg comes.
    const inside = eggs === 0 ? 0 : ((eggs - 1) % slots) + 1;
    const first = eggs - inside;
    c.fillStyle = 'rgba(58, 31, 61, 0.2)';
    box(c, -w / 2 + 0.1, -0.35, w, 1.75, 0.3);
    c.fill();
    c.fillStyle = '#8d9aa5';
    box(c, -w / 2, -0.75, w, 1, 0.25);
    c.fill();
    for (let r = 0; r < 2; r++) {
      for (let i = r * cols; i < (r + 1) * cols; i++) {
        const [x, y] = this.slot(i, cols, gap);
        c.fillStyle = '#5f6d79';
        oval(c, x, y + 0.02, gap * 0.4, 0.26);
        c.fill();
        if (i < inside) {
          const fly = this.flying.find(f => f.slot === i && f.n === first + i);
          if (fly) continue;
          c.save();
          c.translate(x, y - 0.2);
          egg(c, gap * 0.36, first + i, null, 0);
          c.restore();
        }
      }
      c.fillStyle = r ? '#a7b3bd' : '#98a5b0';
      const y = r ? 0.5 : -0.35;
      c.beginPath();
      c.moveTo(-w / 2, y + 0.05);
      for (let i = 0; i < cols; i++) {
        const x = (i - (cols - 1) / 2) * gap;
        c.lineTo(x - gap * 0.5, y - 0.06);
        c.quadraticCurveTo(x, y + 0.42, x + gap * 0.5, y - 0.06);
      }
      c.lineTo(w / 2, y + 0.05);
      c.lineTo(w / 2 - 0.12, y + 0.78);
      c.lineTo(-w / 2 + 0.12, y + 0.78);
      c.closePath();
      c.fill();
    }
    const full = Math.floor((eggs - inside) / slots);
    if (full)
      label(
        c,
        full === 1 ? '+ 1 volle Schachtel' : `+ ${full} volle Schachteln`,
        0,
        1.05,
        0.36,
        INK
      );
    this.flying = this.flying.filter(f => (f.t += 1 / 26) < 1);
    for (const f of this.flying) {
      if (f.n >= eggs) continue;
      const [x, y] = this.slot(f.slot, cols, gap);
      const t = f.t;
      c.save();
      c.translate(
        x * t,
        -3.4 + (y - 0.2 + 3.4) * t - Math.sin(t * Math.PI) * 1.4
      );
      c.rotate((1 - t) * 5);
      egg(c, 0.4, f.n, 'jubelt', this.time);
      c.restore();
    }
  }

  private timer(c: Ctx, look: Look): void {
    const r = 1.75;
    const { time } = this;
    c.fillStyle = 'rgba(58, 31, 61, 0.22)';
    oval(c, 0.1, r * 0.98, r * 0.85, 0.26);
    c.fill();
    const hurry = look.left !== null && look.left < 10 && look.left > 0;
    if (hurry) c.rotate(Math.sin(time * 26) * 0.02);
    c.save();
    eggPath(c, r);
    c.fillStyle = '#d8402f';
    c.fill();
    c.clip();
    c.fillStyle = 'rgba(255, 255, 255, 0.2)';
    oval(c, -0.75, -1.25, 0.42, 0.75, 0.5);
    c.fill();
    c.fillStyle = '#b22c22';
    c.fillRect(-r, 0.42, r * 2, 2);
    // The dial between the halves; it turns with the time.
    c.fillStyle = '#fffaf0';
    c.fillRect(-r, 0.4, r * 2, 0.72);
    if (look.left === null) label(c, look.sign, 0, 0.78, 0.56, INK);
    else {
      for (let s = 0; s <= 100; s += 5) {
        const a = (s - look.left) / 17;
        if (Math.abs(a) > 1.45) continue;
        const x = Math.sin(a) * r * 0.98;
        c.fillStyle = INK;
        c.globalAlpha = Math.max(0, Math.cos(a));
        c.fillRect(
          x - 0.025,
          0.42,
          0.05 * Math.cos(a) + 0.01,
          s % 10 ? 0.12 : 0.2
        );
        if (s % 10 === 0) {
          c.save();
          c.translate(x, 0.86);
          c.scale(Math.max(0.1, Math.cos(a)), 1);
          label(c, String(s), 0, 0, 0.36, INK);
          c.restore();
        }
      }
      c.globalAlpha = 1;
      c.fillStyle = '#ffd36b';
      poly(c, -0.14, 0.2, 0.14, 0.2, 0, 0.46);
      c.fill();
    }
    c.restore();
    const face: Face =
      this.mood.until > time ? this.mood.face : hurry ? 'staunt' : 'froh';
    c.save();
    c.translate(0, -0.42);
    c.scale(0.95, 0.95);
    faceOf(c, 1.35, face, time);
    c.restore();
  }

  private kitchen(c: Ctx, table: number, u: number): void {
    const { w, h } = this;
    c.fillStyle = '#cfe5e4';
    c.fillRect(0, 0, w, h);
    const s = Math.max(46, u * 1.5);
    c.strokeStyle = '#ffffff';
    c.lineWidth = 3;
    const x0 = (w / 2) % s;
    for (let y = table - s; y > -s; y -= s)
      for (let x = x0 - s; x < w; x += s) {
        const n =
          Math.round((x - w / 2) / s) * 7 + Math.round((y - table) / s) * 13;
        if (hash(n + 900) < 0.12) {
          c.fillStyle = '#b4d6d6';
          c.fillRect(x, y, s, s);
        }
        c.strokeRect(x, y, s, s);
      }
    c.fillStyle = down(c, table, h, '#e4b479', '#c98e4f');
    c.fillRect(0, table - u * 0.2, w, h);
    c.fillStyle = 'rgba(255, 255, 255, 0.35)';
    c.fillRect(0, table - u * 0.2, w, 4);
    c.strokeStyle = 'rgba(120, 70, 30, 0.2)';
    c.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      const y = table + (i + 0.4) * u * 0.8;
      c.beginPath();
      c.moveTo(0, y);
      c.bezierCurveTo(
        w * 0.3,
        y + hash(i) * 14,
        w * 0.6,
        y - hash(i + 5) * 14,
        w,
        y + 4
      );
      c.stroke();
    }
  }
}

/** The seal for a table: 3 gold, 2 silver, 1 bronze. */
export function seal(c: Ctx, r: number, rank: number, text: string): void {
  const [rim, face] = [
    ['#a8653a', '#d99a68'],
    ['#8b98a3', '#d5dde3'],
    ['#d59413', '#ffd564']
  ][rank - 1]! as [string, string];
  c.fillStyle = '#d8402f';
  poly(
    c,
    -r * 0.62,
    r * 0.4,
    -r * 0.8,
    r * 1.55,
    -r * 0.4,
    r * 1.3,
    -r * 0.1,
    r * 1.6,
    0,
    r * 0.5
  );
  c.fill();
  poly(
    c,
    r * 0.62,
    r * 0.4,
    r * 0.8,
    r * 1.55,
    r * 0.4,
    r * 1.3,
    r * 0.1,
    r * 1.6,
    0,
    r * 0.5
  );
  c.fill();
  c.fillStyle = rim;
  c.beginPath();
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * TAU;
    const q = i % 2 ? r : r * 0.9;
    c.lineTo(Math.cos(a) * q, Math.sin(a) * q);
  }
  c.closePath();
  c.fill();
  c.fillStyle = face;
  circle(c, 0, 0, r * 0.76);
  c.fill();
  label(c, text, 0, r * 0.03, r * (text.length > 2 ? 0.62 : 0.85), INK);
}
