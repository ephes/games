import { TILE } from '../sim/constants.ts';
import type { World } from '../sim/world.ts';
import { type Ctx, drawGlow, ellipse } from './util.ts';

type Kind =
  | 'dust'
  | 'ember'
  | 'smoke'
  | 'star'
  | 'ink'
  | 'cap'
  | 'shard'
  | 'leaf'
  | 'streak';

interface Particle {
  kind: Kind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  rot: number;
  spin: number;
  color: string;
}

const rand = (a: number, b: number): number => a + Math.random() * (b - a);

/** Decoration only, so real randomness is fine here. */
export class Particles {
  private list: Particle[] = [];

  add(kind: Kind, x: number, y: number, o: Partial<Particle> = {}): void {
    if (this.list.length > 420) this.list.shift();
    const max = o.max ?? 40;
    this.list.push({
      kind,
      x,
      y,
      vx: 0,
      vy: 0,
      life: max,
      size: 2,
      rot: Math.random() * 7,
      spin: 0,
      color: '#fff',
      ...o,
      max
    });
  }

  burst(
    kind: Kind,
    x: number,
    y: number,
    n: number,
    speed: number,
    o: Partial<Particle> = {}
  ): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * rand(0.35, 1);
      this.add(kind, x, y, {
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        max: Math.round((o.max ?? 40) * rand(0.6, 1.2)),
        size: (o.size ?? 2) * rand(0.6, 1.3),
        ...(o.color ? { color: o.color } : {}),
        ...(o.spin ? { spin: o.spin * rand(-1, 1) } : {})
      });
    }
  }

  update(w: World): void {
    for (const p of this.list) {
      p.life--;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.spin;
      switch (p.kind) {
        case 'dust':
        case 'smoke':
          p.vx *= 0.92;
          p.vy = p.vy * 0.92 - (p.kind === 'smoke' ? 0.03 : 0.006);
          break;
        case 'ember':
          p.vx = p.vx * 0.95 + rand(-0.05, 0.05);
          p.vy = p.vy * 0.95 - 0.02;
          break;
        case 'star':
          p.vx *= 0.93;
          p.vy *= 0.93;
          break;
        case 'streak':
          break;
        case 'leaf':
          p.vx += Math.sin(p.life / 14) * 0.012;
          break;
        default: {
          p.vy += 0.2;
          if (
            p.kind === 'cap' &&
            p.vy > 0 &&
            w.solidAt(p.x, p.y + 5, true) &&
            w.tileAt(p.x, p.y + 5) !== 0
          ) {
            p.y = Math.floor((p.y + 5) / TILE) * TILE - 5;
            p.vy *= -0.45;
            p.vx *= 0.7;
            p.spin *= 0.6;
          }
        }
      }
    }
    this.list = this.list.filter(p => p.life > 0);
  }

  draw(g: Ctx, glowing: boolean): void {
    for (const p of this.list) {
      const shines =
        p.kind === 'ember' || p.kind === 'star' || p.kind === 'shard';
      if (shines !== glowing) continue;
      const k = p.life / p.max;
      g.globalAlpha = Math.min(1, k * 1.6);
      g.fillStyle = p.color;
      switch (p.kind) {
        case 'dust':
          g.globalAlpha = k * 0.5;
          ellipse(g, p.x, p.y, p.size * (1.7 - k), p.size * (1.7 - k));
          break;
        case 'smoke':
          g.globalAlpha = k * 0.35;
          ellipse(
            g,
            p.x,
            p.y,
            p.size * (2.4 - k * 1.4),
            p.size * (2.4 - k * 1.4)
          );
          break;
        case 'ink':
          ellipse(g, p.x, p.y, p.size * k + 0.4, p.size * k + 0.4);
          break;
        case 'ember':
          drawGlow(g, '255,150,60', p.x, p.y, p.size * 3, k * 0.5);
          ellipse(g, p.x, p.y, p.size * 0.5 * k + 0.2, p.size * 0.5 * k + 0.2);
          break;
        case 'star':
          star(g, p.x, p.y, p.size * (0.4 + k), p.rot);
          break;
        case 'streak':
          g.globalAlpha = Math.sin(k * Math.PI) * 0.5;
          g.strokeStyle = p.color;
          g.lineWidth = 0.9;
          g.beginPath();
          g.moveTo(p.x, p.y);
          g.lineTo(p.x - p.vx * 7, p.y - p.vy * 7);
          g.stroke();
          break;
        case 'leaf':
          ellipse(g, p.x, p.y, p.size, p.size * 0.45, p.rot);
          break;
        case 'shard':
          g.save();
          g.translate(p.x, p.y);
          g.rotate(p.rot);
          g.fillRect(-p.size / 2, -p.size, p.size, p.size * 2);
          g.restore();
          break;
        case 'cap':
          g.save();
          g.translate(p.x, p.y);
          g.rotate(p.rot);
          capShape(g, 13, 10);
          g.restore();
          break;
      }
    }
    g.globalAlpha = 1;
  }
}

export function star(g: Ctx, x: number, y: number, r: number, rot = 0): void {
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = rot + (i / 8) * Math.PI * 2;
    const q = i % 2 ? r * 0.34 : r;
    g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  g.closePath();
  g.fill();
}

/** Brass candle snuffer, centred, opening downwards. */
export function capShape(g: Ctx, w: number, h: number): void {
  const s = g.createLinearGradient(-w / 2, 0, w / 2, 0);
  s.addColorStop(0, '#8a5a22');
  s.addColorStop(0.35, '#f3cf72');
  s.addColorStop(0.6, '#c8923c');
  s.addColorStop(1, '#6d431c');
  g.fillStyle = s;
  g.beginPath();
  g.moveTo(-w / 2, h / 2);
  g.quadraticCurveTo(-w * 0.3, h * 0.1, -w * 0.13, -h / 2);
  g.quadraticCurveTo(0, -h * 0.72, w * 0.13, -h / 2);
  g.quadraticCurveTo(w * 0.3, h * 0.1, w / 2, h / 2);
  g.closePath();
  g.fill();
  g.fillStyle = '#7a4c1e';
  g.fillRect(-w / 2 - 0.6, h / 2 - 1.6, w + 1.2, 1.8);
}
