import { PLAYER, TILE } from './constants.ts';
import { Entity, Moth, overlaps, Wave } from './entities.ts';
import type { EntityData } from './types.ts';
import type { World } from './world.ts';

export type BossState =
  | 'sleep'
  | 'wake'
  | 'hunt'
  | 'warn'
  | 'slam'
  | 'stuck'
  | 'reel'
  | 'dying'
  | 'dead';

export const BOSS_HP = 6;

/**
 * The Snuffer: hovers above the player, slams down and gets stuck. While it
 * is stuck a leap through it hits home. Every second hit starts a new phase.
 */
export class Boss extends Entity {
  state: BossState = 'sleep';
  timer = 0;
  hp = BOSS_HP;
  vy = 0;
  vx = 0;
  /** Quick slams to come before it rests; only in the last phase. */
  combo = 0;
  /** The last slam was a quick one, so the next follows at once. */
  quick = false;
  wokeAt = 0;
  floor: number;
  top: number;
  left: number;
  right: number;

  constructor(d: EntityData, id: number) {
    super('Boss', d, id, d);
    this.top = d.y;
    const n = (k: string, v: number) =>
      typeof d.props[k] === 'number' ? (d.props[k] as number) * TILE : v;
    this.floor = n('floor', d.y + 160);
    this.left = n('left', d.x - 160);
    this.right = n('right', d.x + 160);
  }

  get phase(): number {
    return this.hp > 4 ? 1 : this.hp > 2 ? 2 : 3;
  }
  get active(): boolean {
    return this.state !== 'sleep' && this.state !== 'dead';
  }

  /** The arena is closed. */
  get fighting(): boolean {
    return this.active && this.state !== 'dying';
  }

  private go(state: BossState, timer: number): void {
    this.state = state;
    this.timer = timer;
  }

  override update(w: World): void {
    const p = w.player;
    if (this.timer > 0) this.timer--;
    switch (this.state) {
      case 'sleep':
        if (p.cx > this.left + 24 && p.y > this.top && w.outTimer === 0) {
          this.go('wake', 110);
          this.wokeAt = w.tick;
          w.emit('bossWake', this.cx, this.cy);
        }
        break;
      case 'wake':
        if (this.timer === 0) this.go('hunt', 80);
        break;
      case 'hunt': {
        const speed = [0, 1.5, 1.85, 2.15][this.phase]!;
        const dx = p.cx - this.cx;
        this.vx += (Math.max(-speed, Math.min(speed, dx * 0.08)) - this.vx) / 8;
        this.x = Math.max(
          this.left,
          Math.min(this.right - this.w, this.x + this.vx)
        );
        this.y += (this.top + Math.sin(w.tick / 24) * 5 - this.y) * 0.06;
        if (this.timer === 0 && (Math.abs(dx) < 26 || this.quick)) {
          this.go('warn', this.quick || this.combo > 0 ? 22 : 34);
          w.emit('bossWarn', this.cx, this.y + this.h);
        }
        break;
      }
      case 'warn':
        if (this.timer === 0) {
          this.vy = 1;
          this.go('slam', 0);
        }
        break;
      case 'slam': {
        this.vy = Math.min(8.5, this.vy + 0.75);
        this.y += this.vy;
        const f = w.flame;
        const mouth = { x: this.x + 6, y: this.y + 20, w: this.w - 12, h: 34 };
        if (
          f.state === 'hover' &&
          overlaps(mouth, { x: f.x - 2, y: f.y - 2, w: 4, h: 4 })
        )
          w.snuffFlame();
        if (overlaps(mouth, p)) w.hurt(this.cx, 1);
        if (this.y + this.h >= this.floor) {
          this.y = this.floor - this.h;
          w.emit('bossSlam', this.cx, this.floor, this.phase);
          if (this.phase > 1) {
            const v = this.phase === 2 ? 2 : 2.4;
            w.spawn(new Wave(this.x, this.floor, -v));
            w.spawn(new Wave(this.x + this.w, this.floor, v));
          }
          this.quick = this.combo > 0;
          if (this.quick) {
            this.combo--;
            this.go('stuck', 26);
          } else this.go('stuck', this.phase === 3 ? 105 : 125);
        }
        break;
      }
      case 'stuck':
        if (p.leaping && overlaps(this, p)) this.strike(w);
        else if (this.timer === 0) {
          this.go('hunt', this.quick ? 34 : 70);
          if (!this.quick) this.combo = this.phase === 3 ? 1 : 0;
        }
        break;
      case 'reel':
        this.y += (this.top - this.y) * 0.05;
        if (this.timer === 0) {
          this.combo = this.phase === 3 ? 1 : 0;
          this.quick = false;
          this.go('hunt', 50);
        }
        break;
      case 'dying':
        if (this.timer === 0) {
          this.state = 'dead';
          this.gone = true;
          w.locked = false;
          w.emit('bossDown', this.cx, this.cy);
        }
        break;
      case 'dead':
        break;
    }
    // A stuck bell is a wall you may stand beside, not a hit box.
  }

  private strike(w: World): void {
    this.hp--;
    w.emit('bossHit', this.cx, this.cy, this.hp);
    if (this.hp === 0) {
      // Nothing may hurt Docht any more once the bell is beaten.
      for (const e of w.entities)
        if (e.type === 'Moth' || e.type === 'Wave') e.gone = true;
      this.go('dying', 130);
      return;
    }
    this.go('reel', 80);
    if (this.hp % 2 === 0) {
      w.emit('bossPhase', this.cx, this.cy, this.phase);
      const side = w.player.cx < (this.left + this.right) / 2;
      for (let i = 0; i < this.phase - 1; i++) {
        const x = side ? this.right - 40 - i * 30 : this.left + 30 + i * 30;
        w.spawn(
          new Moth(
            {
              type: 'Moth',
              x,
              y: this.top + 40,
              w: 12,
              h: 10,
              props: {}
            },
            -1
          )
        );
      }
      w.heal(w.player.wax < PLAYER.wax ? 1 : 0);
    }
  }
}
