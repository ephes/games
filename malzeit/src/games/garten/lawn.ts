import { type Ctx, hash } from '../../core/paint.ts';
import { animal } from './animals.ts';
import { type Area, basket, mole } from './joy.ts';

/** The strip of grass where Moritz stands with his basket and friends play. */

interface Friend {
  id: string;
  /** From 0 to 1 along the free part of the strip. */
  x: number;
  to: number;
  rest: number;
  /** Seconds this jump still goes on. */
  jump: number;
}

export class Lawn {
  private friends: Friend[] = [];
  private time = 0;
  private joy = 0;
  private soaked = 0;
  private crop = 'radies';
  private full = 0;
  private hits: { id: string; x: number; y: number; r: number }[] = [];
  /** Where fruit is thrown to. */
  basket = { x: 0, y: 0, size: 1 };

  private calm: boolean;

  /** `calm` leaves out everything that moves by itself. */
  constructor(calm: boolean) {
    this.calm = calm;
  }

  invite(ids: string[]): void {
    // Who lives here is here, only new ones come walking.
    const here = this.calm || !this.time;
    this.friends = ids.map(
      (id, i) =>
        this.friends.find(f => f.id === id) ?? {
          id,
          x: here ? (i + 0.5) / ids.length : 1.15,
          to: (i + 0.5) / ids.length,
          rest: 0,
          jump: 0
        }
    );
  }
  cheer(secs: number): void {
    this.joy = Math.max(this.joy, secs);
  }
  /** Moritz got the rain that was meant for the bed. */
  soak(): void {
    this.soaked = 1.6;
  }
  fill(crop: string, part: number): void {
    this.crop = crop;
    this.full = part;
  }
  /** Who is at this place? It jumps. */
  tap(x: number, y: number): string | null {
    const hit = this.hits.find(h => Math.hypot(h.x - x, h.y - y) < h.r);
    if (!hit) return null;
    const f = this.friends.find(f => f.id === hit.id);
    if (f) f.jump = 0.9;
    else this.cheer(0.9);
    return hit.id;
  }
  /** Where Moritz stands, for the cloud that misses. */
  moritz(a: Area): Area {
    const u = this.unit(a);
    return { x: a.x + u * 0.05, y: a.y - u * 0.55, w: u * 0.95, h: u * 1.5 };
  }
  private unit(a: Area): number {
    return Math.min(a.h, 96, a.w * 0.3);
  }

  draw(c: Ctx, a: Area, dt: number): void {
    if (this.calm) dt = 0;
    this.time += dt;
    this.joy = Math.max(0, this.joy - dt);
    this.soaked = Math.max(0, this.soaked - dt);
    const t = this.time;
    const u = this.unit(a);
    const y = a.y + a.h - 2;
    this.hits = [
      { id: 'moritz', x: a.x + u * 0.5, y: y - u * 0.4, r: u * 0.5 }
    ];

    // Friends walk about behind the basket.
    const from = a.x + u * 1.95;
    // A little smaller when there are many.
    const small = u * (this.friends.length > 3 ? 0.68 : 0.82);
    const room = Math.max(10, a.x + a.w - from - u * 0.3);
    for (const [i, f] of this.friends.entries()) {
      f.jump = Math.max(0, f.jump - dt);
      let hop = 0;
      if (f.jump > 0) hop = Math.abs(Math.sin((0.9 - f.jump) * 7)) * 0.7;
      else if (this.joy > 0) hop = Math.abs(Math.sin((t + i * 0.3) * 7)) * 0.5;
      else if ((f.rest -= dt) <= 0) {
        // Whoever has far to go hurries.
        const far = Math.abs(f.to - f.x) * room;
        const step = (dt * Math.max(26, far * 0.8)) / room;
        if (Math.abs(f.to - f.x) < step) {
          f.rest = 2 + hash(t + i) * 5;
          f.to = Math.min(1, Math.max(0, f.x + (hash(t * 3 + i) - 0.5) * 0.7));
        } else {
          f.x += Math.sign(f.to - f.x) * step;
          hop = Math.abs(Math.sin(t * 8 + i)) * 0.14;
        }
      }
      const x = from + f.x * room;
      const deep = (i % 3) * u * 0.05;
      c.save();
      c.translate(x, y - deep);
      c.scale(small, small);
      animal(c, f.id, {
        time: t + i * 1.7,
        hop,
        face: this.joy > 0 || f.jump > 0 ? 'jubelt' : 'froh'
      });
      c.restore();
      this.hits.push({ id: f.id, x, y: y - deep - u * 0.3, r: u * 0.36 });
    }

    c.save();
    c.translate(a.x + u * 0.5, y);
    if (this.soaked > 0) c.rotate(Math.sin(t * 45) * 0.06);
    c.scale(u, u);
    mole(c, t, this.joy > 0);
    c.restore();
    this.basket = { x: a.x + u * 1.42, y: y - u * 0.45, size: u * 0.27 };
    c.save();
    c.translate(this.basket.x, y);
    c.scale(u * 0.9, u * 0.9);
    basket(c, this.crop, this.full);
    c.restore();
  }
}
