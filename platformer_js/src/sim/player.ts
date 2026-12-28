import { FLAME, PLAYER, SPRING, STOMP, TILE } from './constants.ts';
import { KEY, type Rect } from './types.ts';
import type { World } from './world.ts';

const approach = (v: number, to: number, by: number): number =>
  v < to ? Math.min(to, v + by) : Math.max(to, v - by);

export class Player implements Rect {
  x: number;
  y: number;
  w: number = PLAYER.w;
  h: number = PLAYER.h;
  vx = 0;
  vy = 0;
  face = 1;
  grounded = false;
  wax: number = PLAYER.wax;
  invulnerable = 0;
  coyote = 0;
  buffer = 0;
  /** Jump button still held from the jump that is under way. */
  rising = false;
  leaping = false;
  leapStuck = 0;
  /** Ticks of light gravity after an air throw. */
  hang = 0;
  stunned = 0;
  dropThrough = 0;
  /** Mover carrying the player, by index into world.entities. */
  ride = -1;
  safeX: number;
  safeY: number;

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
    this.safeX = x;
    this.safeY = y;
  }

  get cx(): number {
    return this.x + this.w / 2;
  }
  get cy(): number {
    return this.y + this.h / 2;
  }

  clone(): Player {
    return Object.assign(Object.create(Player.prototype), this);
  }

  step(w: World, keys: number, pressed: number): void {
    const dirX = (keys & KEY.right ? 1 : 0) - (keys & KEY.left ? 1 : 0);
    if (this.invulnerable > 0) this.invulnerable--;
    if (this.dropThrough > 0) this.dropThrough--;
    if (this.hang > 0) this.hang--;
    if (this.buffer > 0) this.buffer--;
    if (pressed & KEY.jump) this.buffer = PLAYER.buffer;

    if (this.leaping) {
      this.leap(w);
      return;
    }

    const control = this.stunned > 0 ? 0 : dirX;
    if (this.stunned > 0) this.stunned--;
    if (control) this.face = control;

    // Running
    const target = control * PLAYER.run;
    const turning = control !== 0 && Math.sign(this.vx) === -control;
    const rate = this.grounded
      ? control && !turning
        ? PLAYER.accel
        : PLAYER.decel
      : control
        ? PLAYER.airAccel
        : PLAYER.airDecel;
    if (this.stunned === 0) this.vx = approach(this.vx, target, rate);

    // Jumping
    if (this.grounded) this.coyote = PLAYER.coyote;
    else if (this.coyote > 0) this.coyote--;
    if (this.buffer > 0 && this.coyote > 0 && this.stunned === 0) {
      if (keys & KEY.down && this.onLedge(w)) {
        this.dropThrough = 10;
        this.y += 2;
      } else {
        this.vy = -PLAYER.jump;
        this.rising = true;
        w.emit('jump', this.cx, this.y + this.h);
      }
      this.buffer = 0;
      this.coyote = 0;
      this.grounded = false;
      this.ride = -1;
    }
    if (this.rising && !(keys & KEY.jump)) {
      if (this.vy < 0) this.vy *= PLAYER.cut;
      this.rising = false;
    }
    if (this.vy >= 0) this.rising = false;

    // Gravity
    let g: number = this.vy < 0 ? PLAYER.gravity : PLAYER.fallGravity;
    if (Math.abs(this.vy) < PLAYER.apexSpeed && keys & KEY.jump)
      g = PLAYER.apexGravity;
    if (this.hang > 0) g *= 0.25;
    this.vy = Math.min(PLAYER.maxFall, this.vy + g);

    const wind = w.windAt(this.cx, this.cy);
    const gust = this.grounded ? 0.35 : 1;
    if (wind.y < 0 && this.vy > wind.y * 2.4) this.vy += wind.y * 0.34;

    const wasGrounded = this.grounded;
    const fall = this.vy;
    if (this.ride >= 0) {
      const m = w.entities[this.ride];
      if (m && m.type === 'Mover') {
        this.moveX(w, (m as unknown as { mx: number }).mx, false);
        this.y = m.y - this.h;
      }
    }
    this.moveX(w, this.vx + wind.x * gust, this.grounded);
    this.moveY(w, this.vy);
    if (this.grounded && !wasGrounded && fall > 1.5)
      w.emit('land', this.cx, this.y + this.h, fall);
    if (this.grounded) this.noteSafe(w);
  }

  startLeap(w: World): void {
    const f = w.flame;
    const dx = f.x - this.cx;
    const dy = f.y - this.cy;
    const d = Math.hypot(dx, dy);
    f.leapX = d > 1 ? dx / d : this.face;
    f.leapY = d > 1 ? dy / d : 0;
    this.leaping = true;
    this.leapStuck = 0;
    this.ride = -1;
    this.grounded = false;
    this.rising = false;
    this.hang = 0;
  }

  /** Straight dash to the flame, ending with a small hop. */
  private leap(w: World): void {
    const f = w.flame;
    const dx = f.x - this.cx;
    const dy = f.y - this.cy;
    const d = Math.hypot(dx, dy);
    if (d < 9 || this.leapStuck > 3) {
      this.endLeap(w);
      return;
    }
    const s = Math.min(FLAME.leapSpeed, d);
    const ux = dx / d;
    const uy = dy / d;
    if (Math.abs(ux) > 0.2) this.face = Math.sign(ux);
    this.vx = ux * s;
    this.vy = uy * s;
    this.moveX(w, this.vx, true);
    this.moveY(w, this.vy);
    this.grounded = false;
    const left = Math.hypot(f.x - this.cx, f.y - this.cy);
    if (d - left < 1) this.leapStuck++;
    f.leapX = ux;
    f.leapY = uy;
  }

  private endLeap(w: World): void {
    const f = w.flame;
    this.leaping = false;
    this.vx = f.leapX * 2.6;
    this.vy = f.leapY < -0.3 ? -3.6 : f.leapY > 0.3 ? 0.5 : -2.6;
    this.hang = 0;
    f.state = 'held';
    // A leap ends in the air, but a wall right below still counts as ground.
    this.coyote = 0;
    w.emit('catch', this.cx, this.cy);
  }

  bounce(high: boolean): void {
    this.vy = high ? -SPRING : -STOMP;
    this.rising = false;
    this.grounded = false;
    this.coyote = 0;
    this.leaping = false;
    this.ride = -1;
  }

  moveX(w: World, amount: number, stepUp: boolean): void {
    if (!amount) return;
    const nx = this.x + amount;
    if (!w.solidRect(nx, this.y, this.w, this.h, false, 0)) {
      this.x = nx;
      return;
    }
    if (stepUp) {
      for (let up = 1; up <= PLAYER.ledge; up++) {
        if (!w.solidRect(nx, this.y - up, this.w, this.h, false, 0)) {
          this.x = nx;
          this.y -= up;
          return;
        }
      }
    }
    // Close the gap to the wall pixel by pixel.
    const dir = Math.sign(amount);
    for (let i = 0; i < Math.abs(amount); i++) {
      if (w.solidRect(this.x + dir, this.y, this.w, this.h, false, 0)) break;
      this.x += dir;
    }
    if (!this.leaping) this.vx = 0;
  }

  private moveY(w: World, amount: number): void {
    const wasRide = this.ride;
    this.ride = -1;
    this.grounded = false;
    const ny = this.y + amount;
    if (amount >= 0) {
      if (!this.leaping) {
        const m = w.moverUnder(this, amount, wasRide);
        if (m >= 0) {
          this.y = w.entities[m]!.y - this.h;
          this.vy = 0;
          this.grounded = true;
          this.ride = m;
          return;
        }
      }
      const top = this.leaping
        ? null
        : w.ledgeUnder(this, amount, this.dropThrough > 0);
      const solid = w.solidRect(this.x, ny, this.w, this.h, false, 0);
      if (!solid && top === null) {
        this.y = ny;
        return;
      }
      if (solid) {
        let y = this.y;
        while (!w.solidRect(this.x, y + 0.5, this.w, this.h, false, 0))
          y += 0.5;
        const snapped = Math.round((y + this.h) / TILE) * TILE - this.h;
        this.y =
          Math.abs(snapped - y) < 1 &&
          !w.solidRect(this.x, snapped, this.w, this.h, false, 0)
            ? snapped
            : y;
      }
      if (top !== null && (!solid || top - this.h < this.y))
        this.y = top - this.h;
      this.vy = 0;
      this.grounded = true;
      return;
    }
    if (!w.solidRect(this.x, ny, this.w, this.h, false, 0)) {
      this.y = ny;
      return;
    }
    // Head bump: try to slip around the corner first.
    for (let s = 1; s <= PLAYER.corner; s++) {
      for (const dir of [1, -1]) {
        if (!w.solidRect(this.x + s * dir, ny, this.w, this.h, false, 0)) {
          this.x += s * dir;
          this.y = ny;
          return;
        }
      }
    }
    if (!this.leaping) this.vy = 0;
  }

  private onLedge(w: World): boolean {
    return (
      w.ledgeUnder(this, 1, false) !== null &&
      !w.solidRect(this.x, this.y + 2, this.w, this.h, false, 0)
    );
  }

  /** Remember the last firm ground for a restart after thorns or ink. */
  private noteSafe(w: World): void {
    if (this.ride >= 0) return;
    const y = this.y + this.h + 2;
    if (w.deadlyAt(this.x - 4, y - 4) || w.deadlyAt(this.x + this.w + 4, y - 4))
      return;
    if (!w.firmAt(this.x - 4, y) || !w.firmAt(this.x + this.w + 4, y)) return;
    this.safeX = this.x;
    this.safeY = this.y;
  }
}
