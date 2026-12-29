import type { Boss } from '../sim/boss.ts';
import { TILE } from '../sim/constants.ts';
import { type Entity, Light, type Wind } from '../sim/entities.ts';
import { type GameEvent, T } from '../sim/types.ts';
import type { World } from '../sim/world.ts';
import {
  drawArenaGate,
  drawEntity,
  drawFlame,
  drawGlimmer,
  drawPlayer,
  drawShadowTile,
  drawThrown,
  PlayerPose
} from './actors.ts';
import { Background } from './background.ts';
import { Particles, star } from './particles.ts';
import { Terrain } from './terrain.ts';
import { PALETTES } from './themes.ts';
import {
  clamp,
  type Ctx,
  drawGlow,
  ellipse,
  lerp,
  makeCanvas
} from './util.ts';

export interface View {
  /** Visible part of the world in game pixels. */
  w: number;
  h: number;
  /** Device pixels per game pixel. */
  s: number;
}

export interface FxOptions {
  shake: boolean;
  flashes: boolean;
}

const BEHIND = new Set(['Lamp', 'Beacon', 'Brazier', 'Gate']);

export class Renderer {
  private canvas: HTMLCanvasElement;
  private g: Ctx;
  private light: HTMLCanvasElement;
  private lg: Ctx;
  private vignette: HTMLCanvasElement;
  view: View = { w: 426, h: 240, s: 2 };
  private world!: World;
  private terrain!: Terrain;
  private background!: Background;
  private particles = new Particles();
  private pose = new PlayerPose();
  private camX = 0;
  private camY = 0;
  private oldX = 0;
  private oldY = 0;
  private ahead = 0;
  private baseY = 0;
  private shake = 0;
  private flash = 0;
  private freeze = 0;
  /** Solidity of light tiles as shown, easing between 0 and 1. */
  private tiles = new Map<number, number>();
  private before = new Map<Entity, [number, number]>();
  private oldPlayer: [number, number] = [0, 0];
  private oldFlame: [number, number] = [0, 0];
  private dawn = 0;
  fx: FxOptions = { shake: true, flashes: true };
  /** 0 to 1: closes the view to a circle around the player. */
  iris = 0;
  seed = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d', { alpha: false })!;
    [this.light, this.lg] = makeCanvas(8, 8);
    const [v, vg] = makeCanvas(256, 256);
    const grad = vg.createRadialGradient(128, 128, 70, 128, 128, 182);
    grad.addColorStop(0, 'rgba(6,4,20,0)');
    grad.addColorStop(1, 'rgba(6,4,20,0.55)');
    vg.fillStyle = grad;
    vg.fillRect(0, 0, 256, 256);
    this.vignette = v;
  }

  resize(cssW: number, cssH: number, dpr: number): void {
    // Height decides the zoom in landscape, width in portrait.
    const aspect = cssW / cssH;
    const h = aspect >= 1 ? 240 : clamp(270 / aspect, 240, 380);
    const w = clamp(h * aspect, 200, 740);
    const s = clamp((cssH * dpr) / h, 1, 4);
    this.canvas.width = Math.round(w * s);
    this.canvas.height = Math.round(h * s);
    const changed = Math.abs(s - this.view.s) > 0.01;
    this.view = { w, h, s };
    this.light.width = Math.ceil(w / 2);
    this.light.height = Math.ceil(h / 2);
    if (this.world) {
      if (changed)
        this.background = new Background(this.world.level.theme, this.seed, s);
      this.snapCamera();
    }
  }

  setWorld(world: World, seed: number): void {
    this.world = world;
    this.seed = seed;
    this.terrain = new Terrain(world.level);
    this.background = new Background(world.level.theme, seed, this.view.s);
    this.particles = new Particles();
    this.pose = new PlayerPose();
    this.tiles.clear();
    this.dawn = 0;
    this.shake = 0;
    this.flash = 0;
    this.snapCamera();
    this.remember();
  }

  /** Call before each simulation step: drawing blends from here. */
  remember(): void {
    const w = this.world;
    this.oldX = this.camX;
    this.oldY = this.camY;
    this.oldPlayer = [w.player.x, w.player.y];
    this.oldFlame = [w.flame.x, w.flame.y];
    this.before.clear();
    for (const e of w.entities) this.before.set(e, [e.x, e.y]);
  }

  /** Hit stop: the caller skips this many simulation steps. */
  takeFreeze(): boolean {
    if (this.freeze <= 0) return false;
    this.freeze--;
    return true;
  }

  // --- Camera --------------------------------------------------------------

  private bounds(): [number, number, number, number] {
    const l = this.world.level;
    let x0 = 0;
    let x1 = l.w * TILE;
    const b = this.world.boss;
    if (b?.fighting) {
      const pad = Math.max(0, (this.view.w - (b.right - b.left)) / 2);
      x0 = Math.max(x0, b.left - 24 - pad);
      x1 = Math.min(x1, b.right + 24 + pad);
    }
    return [x0, x1, 0, l.h * TILE];
  }

  private goal(): [number, number] {
    const { w, h } = this.view;
    const p = this.world.player;
    const f = this.world.flame;
    let x = p.cx + this.ahead - w / 2;
    let y = this.baseY - h * 0.58;
    if (f.state === 'fly' || f.state === 'hover') {
      x += clamp((f.x - p.cx) * 0.3, -w * 0.2, w * 0.2);
      y += clamp((f.y - p.cy) * 0.35, -h * 0.25, h * 0.25);
    }
    const [x0, x1, y0, y1] = this.bounds();
    x = x1 - x0 <= w ? (x0 + x1 - w) / 2 : clamp(x, x0, x1 - w);
    y = y1 - y0 <= h ? y1 - h : clamp(y, y0, y1 - h);
    return [x, y];
  }

  private snapCamera(): void {
    if (!this.world) return;
    this.baseY = this.world.player.y + 18;
    this.ahead = this.world.player.face * 24;
    [this.camX, this.camY] = this.goal();
    this.oldX = this.camX;
    this.oldY = this.camY;
  }

  private moveCamera(): void {
    const p = this.world.player;
    const look = p.face * Math.min(this.view.w * 0.13, 52);
    if (Math.abs(p.vx) > 0.5) this.ahead += (look - this.ahead) * 0.035;
    const foot = p.y + p.h;
    // Vertical: settle on landing, follow at once only near the rims.
    if (p.grounded || p.leaping) this.baseY = foot;
    else {
      const room = this.view.h * 0.2;
      if (foot < this.baseY - room * 1.6) this.baseY = foot + room * 1.6;
      if (foot > this.baseY + room * 0.5) this.baseY = foot - room * 0.5;
    }
    const [x, y] = this.goal();
    this.camX += (x - this.camX) * 0.13;
    this.camY += (y - this.camY) * 0.09;
  }

  // --- Per step ------------------------------------------------------------

  update(events: GameEvent[]): void {
    const w = this.world;
    for (const e of events) this.react(e);
    if (w.outTimer > 0 && w.outTimer === 1) this.ahead = w.player.face * 24;
    this.moveCamera();
    if (events.some(e => e.type === 'respawn')) this.snapCamera();
    this.pose.update(w);
    this.background.update(!this.fx.flashes);
    this.shake *= 0.88;
    if (this.flash > 0) this.flash--;
    if (w.won && w.level.theme === 'lantern')
      this.dawn = Math.min(1, this.dawn + 0.004);
    this.ambientFx();
    this.particles.update(w);
    this.easeTiles();
  }

  private react(e: GameEvent): void {
    const P = this.particles;
    const { x, y } = e;
    const dust = PALETTES[this.world.level.theme].rim;
    switch (e.type) {
      case 'jump':
        this.pose.squash = -0.22;
        P.burst('dust', x, y, 5, 0.8, { color: dust, size: 2.4, max: 22 });
        break;
      case 'land':
        this.pose.squash = clamp(e.n * 0.07, 0.08, 0.34);
        for (const s of [-1, 1])
          for (let i = 0; i < 3; i++)
            P.add('dust', x + s * 3, y - 1, {
              vx: s * (0.4 + Math.random() * e.n * 0.2),
              vy: -Math.random() * 0.4,
              color: dust,
              size: 2.2,
              max: 24
            });
        break;
      case 'throw':
        this.pose.squash = 0.14;
        P.burst('ember', x, y, 8, 1.4, { color: '#ffd27a', max: 26 });
        break;
      case 'hover':
        P.burst('ember', x, y, 10, 1.6, { color: '#ffd27a', max: 30 });
        break;
      case 'leap':
        P.burst('dust', x, y, 8, 1.5, { color: '#fff2d0', size: 2.6, max: 22 });
        break;
      case 'catch':
        this.pose.squash = -0.25;
        P.burst('ember', x, y, 14, 2.1, { color: '#ffe08a', max: 32 });
        break;
      case 'fizzle':
        P.burst('smoke', x, y, 5, 0.5, {
          color: '#9aa0c0',
          size: 2.6,
          max: 34
        });
        break;
      case 'spark':
        P.burst('star', x, y, 7, 1.5, {
          color: '#ffe27a',
          size: 2.6,
          max: 24,
          spin: 0.2
        });
        break;
      case 'firefly':
        P.burst('star', x, y, 22, 2.6, {
          color: '#d8ff70',
          size: 3.4,
          max: 60,
          spin: 0.2
        });
        break;
      case 'lily':
        P.burst('leaf', x, y, 8, 1.4, {
          color: '#ff8a4a',
          size: 2.6,
          max: 40,
          spin: 0.2
        });
        P.burst('ember', x, y, 8, 1.6, { color: '#ffd27a', max: 34 });
        break;
      case 'wax':
        P.burst('star', x, y, 10, 1.4, {
          color: '#fff4dc',
          size: 2.6,
          max: 34
        });
        break;
      case 'lamp':
      case 'brazier':
        P.burst('ember', x, y, 24, 2.4, { color: '#ffd27a', max: 60 });
        break;
      case 'gate':
        this.shake = 3;
        break;
      case 'beacon':
        P.burst('star', x, y, 40, 3.4, {
          color: '#ffe9a8',
          size: 3.4,
          max: 90,
          spin: 0.2
        });
        if (this.fx.flashes) this.flash = 12;
        break;
      case 'stomp':
      case 'knock':
        this.freeze = 4;
        this.shake = 3;
        P.burst('smoke', x, y, 8, 1.3, { color: '#8d78c0', size: 3, max: 30 });
        P.burst('star', x, y, 5, 2, { color: '#fff', size: 2.6, max: 18 });
        if (e.n === 1)
          P.add('cap', x, y - 6, {
            vx: (Math.random() - 0.5) * 3 + this.world.player.vx * 0.3,
            vy: -3.4,
            spin: 0.24,
            max: 110
          });
        break;
      case 'spring':
        this.pose.squash = -0.3;
        P.burst('star', x, y, 6, 1.6, { color: '#ffe08a', size: 2.4, max: 20 });
        break;
      case 'hurt':
        this.freeze = 5;
        this.shake = 6;
        if (this.fx.flashes) this.flash = 5;
        P.burst('ink', x, y, 10, 2, { color: '#fff0d0', size: 1.8, max: 34 });
        break;
      case 'out':
        P.burst('smoke', x, y, 22, 1.4, { color: '#b9bfdc', size: 4, max: 60 });
        break;
      case 'respawn':
        P.burst('ember', x, y, 14, 1.8, { color: '#ffd27a', max: 40 });
        break;
      case 'drip':
        P.burst('ink', x, y - 1, 5, 1.1, {
          color: '#7a3ac0',
          size: 1.4,
          max: 20
        });
        break;
      case 'bossSlam':
        this.shake = 9;
        for (let i = 0; i < 22; i++)
          P.add('dust', x + (Math.random() - 0.5) * 60, y - 2, {
            vx: (Math.random() - 0.5) * 4,
            vy: -Math.random() * 1.4,
            color: dust,
            size: 4,
            max: 44
          });
        break;
      case 'bossHit':
        this.freeze = 9;
        this.shake = 11;
        if (this.fx.flashes) this.flash = 7;
        P.burst('star', x, y, 26, 4, {
          color: '#ffe27a',
          size: 4,
          max: 44,
          spin: 0.3
        });
        break;
      case 'bossDown':
        this.shake = 14;
        if (this.fx.flashes) this.flash = 14;
        P.burst('star', x, y, 60, 5, {
          color: '#ffd98a',
          size: 4,
          max: 90,
          spin: 0.3
        });
        P.burst('smoke', x, y, 30, 3, { color: '#4a3570', size: 6, max: 80 });
        P.add('cap', x, y - 10, { vx: 1, vy: -5, spin: 0.2, max: 200 });
        break;
      case 'bossWake':
        this.shake = 6;
        break;
    }
  }

  private ambientFx(): void {
    const w = this.world;
    const P = this.particles;
    const f = w.flame;
    const { w: vw, h: vh } = this.view;
    const rx = this.camX + Math.random() * vw;
    const ry = this.camY + Math.random() * vh;
    if (f.state !== 'gone' && f.state !== 'held' && w.tick % 3 === 0)
      P.add('ember', f.x + (Math.random() - 0.5) * 4, f.y, {
        vx: (Math.random() - 0.5) * 0.4,
        vy: -0.4,
        color: '#ffc05a',
        max: 34
      });
    if (f.state === 'held' && w.tick % 14 === 0)
      P.add('ember', f.x, f.y - 8, {
        vy: -0.3,
        color: '#ffc05a',
        size: 1.4,
        max: 30
      });
    if (f.state !== 'held' && w.outTimer === 0 && w.tick % 9 === 0)
      P.add('smoke', w.player.cx, w.player.y - 2, {
        vy: -0.35,
        color: '#c8cce0',
        size: 1.4,
        max: 40
      });
    if (w.player.leaping) {
      for (let i = 0; i < 2; i++)
        P.add(
          'ember',
          w.player.cx + (Math.random() - 0.5) * 8,
          w.player.cy + (Math.random() - 0.5) * 12,
          {
            color: '#ffb64a',
            size: 2.6,
            max: 22
          }
        );
    }
    for (const e of w.entities)
      if (
        e instanceof Light &&
        e.lit &&
        (w.tick + e.id * 7) % 16 === 0 &&
        Math.abs(e.cx - this.camX - vw / 2) < vw
      )
        P.add('ember', e.cx + (Math.random() - 0.5) * 4, e.ly - 2, {
          vy: -0.35,
          color: '#ffc05a',
          size: 1.5,
          max: 40
        });
    switch (w.level.theme) {
      case 'dusk':
        if (w.tick % 26 === 0)
          P.add('leaf', rx, this.camY - 4, {
            vx: 0.35,
            vy: 0.35,
            color: '#ffc0cf',
            size: 1.8,
            spin: 0.04,
            max: 420
          });
        break;
      case 'woods':
        if (w.tick % 34 === 0)
          P.add('leaf', rx, this.camY - 4, {
            vx: -0.2,
            vy: 0.4,
            color: '#9ad070',
            size: 2.2,
            spin: 0.05,
            max: 420
          });
        if (w.tick % 40 === 0)
          P.add('ember', rx, ry, { color: '#c8ffb0', size: 1.4, max: 130 });
        break;
      case 'cave':
        if (w.tick % 24 === 0)
          P.add('ember', rx, ry, { color: '#8fd8ff', size: 1.2, max: 120 });
        break;
    }
    for (const e of w.entities)
      if (e.type === 'Wind' && w.tick % 3 === 0) {
        const wind = e as Wind;
        const k = wind.strength(w.tick);
        if (Math.random() < k) {
          const x = e.x + Math.random() * e.w;
          const y = e.y + Math.random() * e.h;
          if (Math.abs(x - this.camX - vw / 2) < vw * 0.7)
            P.add('streak', x, y, {
              vx: wind.vx * 3.2,
              vy: wind.vy * 3.2,
              color: '#dff2ff',
              size: 5,
              max: 26
            });
        }
      }
  }

  private easeTiles(): void {
    const w = this.world;
    const l = w.level;
    const x0 = Math.max(0, Math.floor(this.camX / TILE) - 3);
    const x1 = Math.min(
      l.w - 1,
      Math.floor((this.camX + this.view.w) / TILE) + 3
    );
    const y0 = Math.max(0, Math.floor(this.camY / TILE) - 3);
    const y1 = Math.min(
      l.h - 1,
      Math.floor((this.camY + this.view.h) / TILE) + 3
    );
    for (let ty = y0; ty <= y1; ty++)
      for (let tx = x0; tx <= x1; tx++) {
        const i = ty * l.w + tx;
        const t = l.tiles[i];
        if (t !== T.glimmer && t !== T.shadow) continue;
        const on = w.lightTileSolid(t, tx, ty) ? 1 : 0;
        const k = this.tiles.get(i) ?? on;
        this.tiles.set(i, k + (on - k) * 0.3);
        if (Math.abs(on - k) > 0.6 && Math.random() < 0.5)
          this.particles.add(
            t === T.glimmer ? 'shard' : 'ink',
            tx * TILE + 8,
            ty * TILE + 8,
            {
              vx: (Math.random() - 0.5) * 1.6,
              vy: (Math.random() - 0.7) * 1.6,
              color: t === T.glimmer ? '#9fecff' : '#1c0f33',
              size: 1.8,
              spin: 0.2,
              max: 26
            }
          );
      }
  }

  // --- Drawing -------------------------------------------------------------

  draw(alpha: number): void {
    const { g, world: w } = this;
    const { w: vw, h: vh, s } = this.view;
    const t = w.tick;
    const quake = this.fx.shake ? this.shake : 0;
    const cx =
      lerp(this.oldX, this.camX, alpha) + Math.sin(t * 2.3) * quake * 0.4;
    const cy =
      lerp(this.oldY, this.camY, alpha) + Math.cos(t * 2.9) * quake * 0.4;
    const ox = Math.round(cx * s) / s;
    const oy = Math.round(cy * s) / s;
    const calm = !this.fx.flashes;
    const back: [Entity, number, number][] = [];
    for (const e of w.entities) {
      const o = this.before.get(e);
      if (!o || Math.abs(o[0] - e.x) + Math.abs(o[1] - e.y) > 40) continue;
      back.push([e, e.x, e.y]);
      e.x = lerp(o[0], e.x, alpha);
      e.y = lerp(o[1], e.y, alpha);
    }

    g.setTransform(s, 0, 0, s, 0, 0);
    g.globalAlpha = 1;
    this.background.draw(g, ox, oy, vw, vh, w.level.h * TILE, t);
    if (this.dawn > 0) this.drawDawn(g, vw, vh);

    g.setTransform(s, 0, 0, s, -ox * s, -oy * s);
    const near = (e: Entity): boolean =>
      e.x < ox + vw + 60 &&
      e.x + e.w > ox - 60 &&
      e.y < oy + vh + 340 &&
      e.y + e.h > oy - 60;
    for (const e of w.entities)
      if (!e.gone && BEHIND.has(e.type) && near(e)) drawEntity(g, e, w, calm);
    if (w.boss?.active) drawArenaGate(g, w.boss, w);
    this.drawInk(g, ox, oy, vw, vh, t);
    this.terrain.draw(g, ox, oy, vw, vh, s);
    this.drawLightTiles(g, ox, oy, vw, vh, t);
    for (const e of w.entities)
      if (!e.gone && !BEHIND.has(e.type) && near(e)) drawEntity(g, e, w, calm);
    const p = w.player;
    const jump =
      Math.abs(p.x - this.oldPlayer[0]) + Math.abs(p.y - this.oldPlayer[1]) >
      40;
    const px = jump ? p.x : lerp(this.oldPlayer[0], p.x, alpha);
    const py = jump ? p.y : lerp(this.oldPlayer[1], p.y, alpha);
    drawPlayer(g, w, this.pose, px, py, calm);
    g.globalAlpha = 1;
    this.particles.draw(g, false);

    const f = w.flame;
    const flameNow: [number, number] = [f.x, f.y];
    if (f.state === 'held') {
      f.x = px + p.w / 2;
      f.y = py - 1;
    } else if (
      Math.hypot(f.x - this.oldFlame[0], f.y - this.oldFlame[1]) < 40
    ) {
      f.x = lerp(this.oldFlame[0], f.x, alpha);
      f.y = lerp(this.oldFlame[1], f.y, alpha);
    }
    this.drawLight(ox, oy, vw, vh, t);

    // Things that shine by themselves, on top of the darkness
    g.setTransform(s, 0, 0, s, -ox * s, -oy * s);
    g.globalCompositeOperation = 'lighter';
    this.drawGlows(g, near, t);
    this.particles.draw(g, true);
    g.globalCompositeOperation = 'source-over';
    drawThrown(g, w);
    [f.x, f.y] = flameNow;
    for (const [e, x, y] of back) {
      e.x = x;
      e.y = y;
    }

    g.setTransform(s, 0, 0, s, 0, 0);
    if (w.level.theme === 'storm') this.drawRain(g, ox, oy, vw, vh, t);
    g.drawImage(this.vignette, 0, 0, vw, vh);
    if (this.flash > 0) {
      g.fillStyle = `rgba(255,244,220,${this.flash * 0.045})`;
      g.fillRect(0, 0, vw, vh);
    }
    let close = this.iris;
    if (w.outTimer > 0) {
      const total = w.outKind === 'out' ? 60 : 34;
      close = Math.max(close, 1 - (w.outTimer - alpha) / total);
      if (w.outKind === 'out') close = clamp(close * 1.6 - 0.5, 0, 1);
    }
    if (close > 0)
      this.drawIris(g, close, px + p.w / 2 - ox, py + p.h / 2 - oy, vw, vh);
  }

  private drawInk(
    g: Ctx,
    ox: number,
    oy: number,
    vw: number,
    vh: number,
    t: number
  ): void {
    const l = this.world.level;
    const x0 = Math.max(0, Math.floor(ox / TILE) - 1);
    const x1 = Math.min(l.w - 1, Math.floor((ox + vw) / TILE) + 1);
    const y1 = Math.min(l.h - 1, Math.floor((oy + vh) / TILE) + 1);
    for (let ty = Math.max(0, Math.floor(oy / TILE)); ty <= y1; ty++) {
      let run = -1;
      for (let tx = x0; tx <= x1 + 1; tx++) {
        const ink = tx <= x1 && l.tiles[ty * l.w + tx] === T.ink;
        if (ink && run < 0) run = tx;
        if (ink || run < 0) continue;
        const a = run * TILE - 3;
        const b = tx * TILE + 3;
        const y = ty * TILE;
        const top = ty === 0 || l.tiles[(ty - 1) * l.w + run] !== T.ink;
        g.fillStyle = top ? '#25124a' : '#170a30';
        if (!top) g.fillRect(a, y - 1, b - a, 18);
        else {
          const wave = (x: number): number =>
            y +
            5 +
            Math.sin(x * 0.09 + t * 0.045) * 1.6 +
            Math.sin(x * 0.21 - t * 0.06) * 0.8;
          g.beginPath();
          g.moveTo(a, y + 17);
          for (let x = a; x <= b; x += 3) g.lineTo(x, wave(x));
          g.lineTo(b, y + 17);
          g.fill();
          g.strokeStyle = '#9a68e8';
          g.lineWidth = 1.3;
          g.beginPath();
          for (let x = a; x <= b; x += 3)
            x === a ? g.moveTo(x, wave(x)) : g.lineTo(x, wave(x));
          g.stroke();
          g.fillStyle = 'rgba(200,160,255,0.35)';
          for (let x = Math.ceil(a / 23) * 23; x < b - 4; x += 23) {
            const k = ((t + x * 13) % 170) / 170;
            ellipse(
              g,
              x,
              y + 15 - k * 8,
              1.2 * (1 - k * 0.4),
              1.2 * (1 - k * 0.4)
            );
          }
        }
        run = -1;
      }
    }
  }

  private drawLightTiles(
    g: Ctx,
    ox: number,
    oy: number,
    vw: number,
    vh: number,
    t: number
  ): void {
    const l = this.world.level;
    for (const [i, k] of this.tiles) {
      const tx = i % l.w;
      const ty = (i - tx) / l.w;
      const x = tx * TILE;
      const y = ty * TILE;
      if (x < ox - 20 || x > ox + vw || y < oy - 20 || y > oy + vh) continue;
      if (l.tiles[i] === T.glimmer) drawGlimmer(g, tx, ty, k, t);
      else drawShadowTile(g, tx, ty, k, t);
    }
  }

  private drawLight(
    ox: number,
    oy: number,
    vw: number,
    vh: number,
    t: number
  ): void {
    const { lg, light, g, world: w } = this;
    const s = this.view.s;
    const k = light.width / vw;
    lg.setTransform(1, 0, 0, 1, 0, 0);
    lg.globalCompositeOperation = 'source-over';
    lg.fillStyle = PALETTES[w.level.theme].ambient;
    lg.fillRect(0, 0, light.width, light.height);
    if (this.dawn > 0) {
      lg.fillStyle = `rgba(255,235,215,${this.dawn})`;
      lg.fillRect(0, 0, light.width, light.height);
    }
    lg.globalCompositeOperation = 'lighter';
    if (w.level.theme === 'dusk')
      drawGlow(
        lg,
        '255,235,200',
        light.width * 0.68,
        light.height * 0.5,
        light.height * 0.36,
        0.9
      );
    lg.setTransform(
      k,
      0,
      0,
      light.height / vh,
      -ox * k,
      (-oy * light.height) / vh
    );
    const flick = 1 + Math.sin(t * 0.37) * 0.015 + Math.sin(t * 0.83) * 0.012;
    for (const l of w.lights()) {
      const isFlame =
        l === w.lights()[0] && w.flame.state !== 'gone' && w.outTimer === 0;
      const x = isFlame ? w.flame.x : l.x;
      const y = isFlame ? w.flame.y : l.y;
      if (
        x < ox - 200 ||
        x > ox + vw + 200 ||
        y < oy - 200 ||
        y > oy + vh + 200
      )
        continue;
      drawGlow(
        lg,
        '255,214,160',
        x,
        y,
        l.r * 1.55 * flick,
        l.bright ? 1 : 0.85
      );
      drawGlow(
        lg,
        '255,214,160',
        x,
        y,
        l.r * 1.0 * flick,
        l.bright ? 0.6 : 0.35
      );
    }
    for (const e of w.entities) {
      if (e.gone) continue;
      if (e.type === 'Spark') drawGlow(lg, '255,214,120', e.cx, e.cy, 16, 0.5);
      else if (e.type === 'Firefly')
        drawGlow(lg, '190,255,120', e.cx, e.cy, 44, 0.8);
      else if (e.type === 'Lily')
        drawGlow(lg, '255,140,90', e.cx, e.cy, 34, 0.7);
      else if (e.type === 'Boss')
        drawGlow(lg, '255,200,120', e.cx, e.cy, 100, 0.55);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'multiply';
    g.imageSmoothingEnabled = true;
    g.drawImage(light, 0, 0, Math.ceil(vw * s), Math.ceil(vh * s));
    g.globalCompositeOperation = 'source-over';
  }

  private drawGlows(g: Ctx, near: (e: Entity) => boolean, t: number): void {
    const w = this.world;
    const f = w.flame;
    if (f.state !== 'gone' && w.outTimer === 0) {
      const thrown = f.state !== 'held';
      drawGlow(
        g,
        '255,150,60',
        f.x,
        f.y - 3,
        thrown ? 62 : 34,
        thrown ? 0.5 : 0.36
      );
      drawGlow(g, '255,235,180', f.x, f.y - 3, thrown ? 20 : 11, 0.6);
      if (thrown) {
        // The rim shows exactly what the flame reaches.
        g.strokeStyle = 'rgba(255,205,130,0.20)';
        g.lineWidth = 1;
        g.setLineDash([3, 5]);
        g.lineDashOffset = -t * 0.25;
        g.beginPath();
        g.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        g.stroke();
        g.setLineDash([]);
      }
    }
    for (const e of w.entities) {
      if (e.gone || !near(e)) continue;
      if (e instanceof Light && e.lit) {
        const big = e.type === 'Beacon';
        const since = Math.min(1, (w.tick - e.litAt) / 30);
        drawGlow(
          g,
          '255,160,70',
          e.cx,
          e.ly - (big ? -14 : 0),
          (big ? 120 : 46) * since,
          0.42
        );
        drawGlow(
          g,
          '255,240,190',
          e.cx,
          e.ly - (big ? -14 : 0),
          big ? 34 : 13,
          0.6
        );
        if (big) this.drawBeams(g, e.cx, e.y + 23, t, since);
      } else if (e.type === 'Spark')
        drawGlow(g, '255,200,80', e.cx, e.cy, 10, 0.4);
      else if (e.type === 'Firefly')
        drawGlow(
          g,
          '190,255,110',
          e.cx,
          e.cy,
          22,
          0.5 + 0.2 * Math.sin(t * 0.1)
        );
      else if (e.type === 'Lily')
        drawGlow(g, '255,110,60', e.cx, e.cy, 20, 0.34);
      else if (e.type === 'Shade')
        drawGlow(g, '130,70,230', e.cx, e.cy, 24, 0.3);
      else if (e.type === 'Boss') {
        const b = e as Boss;
        if (b.state === 'warn')
          drawGlow(g, '255,70,90', e.cx, e.y + e.h, 50, 0.5);
      }
    }
  }

  private drawBeams(g: Ctx, x: number, y: number, t: number, k: number): void {
    const a = t * 0.012;
    for (let i = 0; i < 2; i++) {
      const dir = Math.cos(a + i * Math.PI);
      const len = 620 * k;
      const wide = 60 * Math.abs(dir) + 16;
      const s = g.createLinearGradient(x, y, x + dir * len, y);
      s.addColorStop(0, 'rgba(255,226,150,0.34)');
      s.addColorStop(1, 'rgba(255,226,150,0)');
      g.fillStyle = s;
      g.beginPath();
      g.moveTo(x, y - 5);
      g.lineTo(x + dir * len, y - wide);
      g.lineTo(x + dir * len, y + wide);
      g.lineTo(x, y + 5);
      g.fill();
    }
  }

  private drawDawn(g: Ctx, vw: number, vh: number): void {
    const s = g.createLinearGradient(0, 0, 0, vh);
    s.addColorStop(0, `rgba(92,110,190,${this.dawn * 0.7})`);
    s.addColorStop(0.6, `rgba(255,160,130,${this.dawn * 0.75})`);
    s.addColorStop(1, `rgba(255,220,150,${this.dawn * 0.8})`);
    g.fillStyle = s;
    g.fillRect(0, 0, vw, vh);
    drawGlow(
      g,
      '255,232,180',
      vw * 0.5,
      vh * (1.05 - this.dawn * 0.4),
      170,
      this.dawn
    );
  }

  private drawRain(
    g: Ctx,
    ox: number,
    oy: number,
    vw: number,
    vh: number,
    t: number
  ): void {
    g.strokeStyle = 'rgba(190,220,240,0.28)';
    g.lineWidth = 0.8;
    g.beginPath();
    for (let i = 0; i < 90; i++) {
      const sp = 6 + (i % 4);
      const x =
        ((((i * 97.3 - t * 2.2 - ox * 1.1) % (vw + 40)) + vw + 40) %
          (vw + 40)) -
        20;
      const y =
        ((((i * 53.7 + t * sp - oy) % (vh + 30)) + vh + 30) % (vh + 30)) - 20;
      g.moveTo(x, y);
      g.lineTo(x - 3.2, y + 9);
    }
    g.stroke();
  }

  private drawIris(
    g: Ctx,
    k: number,
    x: number,
    y: number,
    vw: number,
    vh: number
  ): void {
    const far = Math.hypot(Math.max(x, vw - x), Math.max(y, vh - y));
    const r = far * (1 - k) ** 1.4;
    g.fillStyle = '#07050f';
    g.beginPath();
    g.rect(-1, -1, vw + 2, vh + 2);
    g.arc(
      clamp(x, 0, vw),
      clamp(y, 0, vh),
      Math.max(0, r),
      0,
      Math.PI * 2,
      true
    );
    g.fill('evenodd');
  }

  /** Still icon for the page: used by the HUD and the menus. */
  static icon(
    kind: 'spark' | 'firefly' | 'flame' | 'wax',
    size: number,
    dpr: number
  ): HTMLCanvasElement {
    const [c, g] = makeCanvas(size * dpr, size * dpr);
    c.style.width = c.style.height = `${size}px`;
    g.scale((size * dpr) / 20, (size * dpr) / 20);
    if (kind === 'spark') {
      g.fillStyle = '#ffcf4a';
      star(g, 10, 10, 9, 0.4);
      g.fillStyle = '#fffbe0';
      ellipse(g, 10, 10, 2.6, 2.6);
    } else if (kind === 'firefly') {
      drawGlow(g, '190,255,110', 10, 10, 10, 0.9);
      g.fillStyle = '#d8ff70';
      ellipse(g, 10, 11, 3.4, 4);
      g.fillStyle = 'rgba(240,255,225,0.8)';
      ellipse(g, 6, 6.4, 4, 2, 0.6);
      ellipse(g, 14, 6.4, 4, 2, -0.6);
    } else if (kind === 'flame') drawFlame(g, 10, 18, 8, 0);
    else {
      g.fillStyle = '#ffe2b0';
      g.beginPath();
      g.roundRect(4, 4, 12, 14, 3);
      g.fill();
      g.fillStyle = '#fff7e4';
      ellipse(g, 10, 5, 6, 2.4);
      ellipse(g, 6, 8, 1.4, 3.6);
    }
    return c;
  }
}
