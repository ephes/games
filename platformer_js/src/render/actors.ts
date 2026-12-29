import type { Boss } from '../sim/boss.ts';
import { TILE } from '../sim/constants.ts';
import type {
  Dripper,
  Entity,
  Gate,
  Light,
  Moth,
  Mover,
  Pickup,
  Shade,
  Snuffler,
  Wave
} from '../sim/entities.ts';
import type { Rect } from '../sim/types.ts';
import type { World } from '../sim/world.ts';
import { capShape, star } from './particles.ts';
import { clamp, type Ctx, drawGlow, ellipse, lerp } from './util.ts';

/** Candle flame with its foot at x, y. */
export function drawFlame(
  g: Ctx,
  x: number,
  y: number,
  size: number,
  t: number,
  leanX = 0,
  face = 0
): void {
  const flick = Math.sin(t * 0.31) * 0.06 + Math.sin(t * 0.73) * 0.05;
  const h = size * (1.9 + flick * 2);
  const w = size * (0.72 - flick);
  const tip = leanX * size + Math.sin(t * 0.21) * size * 0.14;
  const tear = (k: number, color: string): void => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(x + tip * k, y - h * k);
    g.bezierCurveTo(
      x + w * 0.5 * k + tip * 0.5 * k,
      y - h * 0.62 * k,
      x + w * 1.15 * k,
      y - h * 0.34 * k,
      x + w * 0.86 * k,
      y - h * 0.13 * k
    );
    g.quadraticCurveTo(x, y + h * 0.1 * k, x - w * 0.86 * k, y - h * 0.13 * k);
    g.bezierCurveTo(
      x - w * 1.15 * k,
      y - h * 0.34 * k,
      x - w * 0.5 * k + tip * 0.5 * k,
      y - h * 0.62 * k,
      x + tip * k,
      y - h * k
    );
    g.fill();
  };
  tear(1, '#ff7a2e');
  tear(0.8, '#ffb83e');
  tear(0.56, '#fff0a8');
  if (face) {
    g.fillStyle = '#8a3a12';
    ellipse(
      g,
      x - size * 0.2 + face * 0.9,
      y - h * 0.3,
      size * 0.07,
      size * 0.12
    );
    ellipse(
      g,
      x + size * 0.24 + face * 0.9,
      y - h * 0.3,
      size * 0.07,
      size * 0.12
    );
  }
}

/** What the renderer remembers about Docht between frames. */
export class PlayerPose {
  squash = 0;
  run = 0;
  wax = 3;
  blink = 0;
  scarf: { x: number; y: number }[] = [];

  update(w: World): void {
    const p = w.player;
    this.squash *= 0.8;
    this.run += Math.abs(p.vx) * 0.16;
    this.wax = lerp(this.wax, Math.max(1, p.wax), 0.12);
    this.blink = (this.blink + 1) % 190;
    const ax = p.cx - p.face * 2.6;
    const ay = p.y + 8 + (3 - Math.min(3, this.wax)) * 2;
    if (
      !this.scarf.length ||
      Math.hypot(this.scarf[0]!.x - ax, this.scarf[0]!.y - ay) > 60
    )
      this.scarf = Array.from({ length: 5 }, () => ({ x: ax, y: ay }));
    this.scarf[0] = { x: ax, y: ay };
    const wind = w.windAt(p.cx, p.cy);
    for (let i = 1; i < this.scarf.length; i++) {
      const a = this.scarf[i - 1]!;
      const b = this.scarf[i]!;
      b.x += -p.face * 0.35 + wind.x * 0.8;
      b.y += 0.35 + Math.sin(w.tick * 0.15 + i) * 0.16;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > 2.9) {
        b.x = a.x + (dx / d) * 2.9;
        b.y = a.y + (dy / d) * 2.9;
      }
    }
  }
}

export function drawPlayer(
  g: Ctx,
  w: World,
  pose: PlayerPose,
  x: number,
  y: number,
  calm: boolean
): void {
  const p = w.player;
  if (w.outTimer > 0 && w.outKind === 'out') return;
  const safe = p.invulnerable > 0 && w.outTimer === 0;
  // Without flashes Docht turns pale instead of blinking.
  if (safe && !calm && p.invulnerable % 8 < 3) return;
  g.globalAlpha = safe && calm ? 0.6 : 1;
  const held = w.flame.state === 'held';
  const cx = x + p.w / 2;
  const foot = y + p.h;
  const t = w.tick;

  // Scarf behind the body, following the drawn position
  if (pose.scarf.length) {
    const ox = x - p.x;
    const oy = y - p.y;
    g.strokeStyle = '#3f6fd8';
    g.lineWidth = 2.8;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    pose.scarf.forEach((s, i) =>
      i ? g.lineTo(s.x + ox, s.y + oy) : g.moveTo(s.x + ox, s.y + oy)
    );
    g.stroke();
    g.strokeStyle = '#7fa8ff';
    g.lineWidth = 0.9;
    g.stroke();
  }

  g.save();
  g.translate(cx, foot);
  let sy = 1 - pose.squash;
  if (!p.grounded && !p.leaping)
    sy *= 1 + clamp(Math.abs(p.vy) * 0.03, 0, 0.14);
  if (p.leaping) {
    const a = Math.atan2(p.vy, p.vx);
    g.translate(0, -p.h / 2);
    g.rotate(a + Math.PI / 2);
    g.translate(0, p.h / 2);
    sy = 1.3;
  } else g.rotate(clamp(p.vx * 0.045, -0.12, 0.12));
  g.scale((1 / sy) * p.face, sy);

  const moving = Math.abs(p.vx) > 0.3 && p.grounded;
  const bob = moving
    ? Math.abs(Math.sin(pose.run)) * 1.1
    : Math.sin(t * 0.06) * 0.35;

  // Legs
  g.strokeStyle = '#3a2438';
  g.lineWidth = 2;
  g.lineCap = 'round';
  for (const s of [0, Math.PI]) {
    const k = moving ? Math.sin(pose.run + s) : 0;
    const lift = moving
      ? Math.max(0, Math.cos(pose.run + s)) * 2
      : p.grounded
        ? 0
        : 1.4;
    const bx = s ? 2 : -2;
    g.beginPath();
    g.moveTo(bx, -4.5);
    g.lineTo(bx + k * 3, -0.8 - lift);
    g.lineTo(bx + k * 3 + 1.4, -0.8 - lift);
    g.stroke();
  }

  // Wax body: shorter with every piece of wax that is gone
  const h = 8.5 + pose.wax * 2.2;
  const top = -3 - h - bob;
  const wax = g.createLinearGradient(-5, 0, 5, 0);
  wax.addColorStop(0, held ? '#e9cfa6' : '#a9afd0');
  wax.addColorStop(0.55, held ? '#fff4dc' : '#ccd2ea');
  wax.addColorStop(1, held ? '#ffe2b0' : '#b3b9da');
  g.fillStyle = wax;
  g.beginPath();
  g.moveTo(-4.6, -3 - bob);
  g.lineTo(-4.6, top + 2.4);
  g.quadraticCurveTo(-4.8, top - 0.4, -2.6, top + 0.5);
  g.quadraticCurveTo(0, top + 1.5, 2.2, top + 0.2);
  g.quadraticCurveTo(4.9, top - 0.6, 4.7, top + 2.4);
  g.lineTo(4.7, -3 - bob);
  g.quadraticCurveTo(0, -1.4 - bob, -4.6, -3 - bob);
  g.fill();
  // Drips
  g.fillStyle = held ? '#fffaf0' : '#dde2f4';
  ellipse(g, -3.4, top + 3.4, 1.1, 2.6);
  ellipse(g, 3.2, top + 2.6, 1, 1.9);
  // Scarf knot
  g.fillStyle = '#4f80ea';
  g.beginPath();
  g.roundRect(-5, top + h * 0.56, 10, 2.8, 1.4);
  g.fill();

  // Face
  const ey = top + h * 0.36;
  const scared = !held;
  const shut = pose.blink < 5 && !scared;
  g.fillStyle = '#3a2438';
  if (shut) {
    g.fillRect(-0.4, ey, 1.8, 0.7);
    g.fillRect(2.8, ey, 1.6, 0.7);
  } else {
    ellipse(g, 0.5, ey, scared ? 1.25 : 0.95, scared ? 1.6 : 1.35);
    ellipse(g, 3.5, ey, scared ? 1.15 : 0.85, scared ? 1.6 : 1.35);
    g.fillStyle = '#fff';
    ellipse(g, 0.8, ey - 0.5, 0.35, 0.4);
    ellipse(g, 3.8, ey - 0.5, 0.3, 0.4);
  }
  if (held) {
    g.fillStyle = 'rgba(255,130,110,0.5)';
    ellipse(g, -1.6, ey + 1.9, 1.1, 0.7);
  }

  // Wick
  g.strokeStyle = '#4a3040';
  g.lineWidth = 1.1;
  g.beginPath();
  g.moveTo(0, top + 1);
  g.quadraticCurveTo(0.2, top - 1, 0.7, top - 2);
  g.stroke();
  if (held) {
    const low = w.flame.charged || p.grounded ? 1 : 0.72;
    drawFlame(
      g,
      0.6,
      top - 0.6,
      4.5 * low,
      t,
      clamp(-Math.abs(p.vx) * 0.22, -0.5, 0)
    );
  }
  g.restore();
}

export function drawThrown(g: Ctx, w: World): void {
  const f = w.flame;
  if (f.state === 'held' || f.state === 'gone') return;
  const t = w.tick;
  const bob = f.state === 'hover' ? Math.sin(t * 0.12) * 1.6 : 0;
  const lean = f.state === 'fly' ? clamp(-f.vx * 0.12, -0.8, 0.8) : 0;
  const late = f.state === 'hover' && f.timer < 70 && f.timer % 12 < 5;
  drawFlame(
    g,
    f.x,
    f.y + 7 + bob,
    late ? 5.4 : 7.4,
    t,
    lean,
    Math.sign(w.player.cx - f.x) || 1
  );
}

// --- Scenery with a job ----------------------------------------------------

function drawLamp(g: Ctx, e: Light, t: number): void {
  const x = e.cx;
  const y = e.y + e.h;
  g.strokeStyle = '#2c2744';
  g.lineCap = 'round';
  g.lineWidth = 2.6;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x, y - 17);
  g.stroke();
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(x - 4, y - 14);
  g.quadraticCurveTo(x, y - 18, x + 4, y - 14);
  g.stroke();
  g.fillStyle = '#2c2744';
  g.beginPath();
  g.roundRect(x - 5, y - 2.4, 10, 2.8, 1.2);
  g.fill();
  // Glass
  g.fillStyle = e.lit ? '#ffe9a6' : '#53608f';
  g.beginPath();
  g.moveTo(x - 4, y - 18);
  g.lineTo(x - 5.6, y - 28);
  g.lineTo(x + 5.6, y - 28);
  g.lineTo(x + 4, y - 18);
  g.fill();
  if (e.lit) drawFlame(g, x, y - 18.6, 3.6, t);
  else {
    g.fillStyle = 'rgba(255,255,255,0.25)';
    g.beginPath();
    g.moveTo(x - 3, y - 20);
    g.lineTo(x - 4, y - 27);
    g.lineTo(x - 2, y - 27);
    g.lineTo(x - 1.6, y - 20);
    g.fill();
  }
  g.fillStyle = '#3b3459';
  g.fillRect(x - 5, y - 18.6, 10, 1.8);
  g.beginPath();
  g.moveTo(x - 7.4, y - 27.6);
  g.quadraticCurveTo(x - 2, y - 30, x, y - 34);
  g.quadraticCurveTo(x + 2, y - 30, x + 7.4, y - 27.6);
  g.fill();
}

function drawBeacon(g: Ctx, e: Light, t: number, locked: boolean): void {
  const x = e.cx;
  const y = e.y + e.h;
  g.fillStyle = '#3b3459';
  g.beginPath();
  g.moveTo(x - 15, y);
  g.lineTo(x - 11, y - 7);
  g.lineTo(x - 7, y - 30);
  g.lineTo(x + 7, y - 30);
  g.lineTo(x + 11, y - 7);
  g.lineTo(x + 15, y);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.10)';
  for (let i = 0; i < 4; i++) g.fillRect(x - 10 + i * 0.7, y - 9 - i * 6, 8, 1);
  g.fillStyle = e.lit ? '#fff0b8' : locked ? '#39395e' : '#5a6aa0';
  g.beginPath();
  g.roundRect(x - 10, y - 52, 20, 22, 4);
  g.fill();
  if (e.lit) drawFlame(g, x, y - 32, 8, t);
  else {
    g.strokeStyle = 'rgba(255,255,255,0.28)';
    g.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.arc(x, y - 41, 2.5 + i * 2.6, 0, 7);
      g.stroke();
    }
  }
  g.fillStyle = '#c8923c';
  g.fillRect(x - 12, y - 32, 24, 3);
  g.fillRect(x - 11, y - 54, 22, 2.6);
  g.fillStyle = '#e8bd62';
  g.beginPath();
  g.moveTo(x - 13, y - 54);
  g.quadraticCurveTo(x, y - 72, x + 13, y - 54);
  g.fill();
  ellipse(g, x, y - 65, 2, 2.6);
  g.fillStyle = '#2c2744';
  g.fillRect(x - 5.4, y - 52, 1.2, 21);
  g.fillRect(x + 4.2, y - 52, 1.2, 21);
}

function drawBrazier(g: Ctx, e: Light, t: number): void {
  const x = e.cx;
  const y = e.y + e.h;
  g.strokeStyle = '#2c2744';
  g.lineWidth = 1.6;
  g.lineCap = 'round';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(x + s * 2, y - 8);
    g.lineTo(x + s * 5.5, y);
    g.stroke();
  }
  if (e.lit) drawFlame(g, x, y - 8, 6, t);
  g.fillStyle = '#544a78';
  g.beginPath();
  g.moveTo(x - 7.5, y - 11);
  g.quadraticCurveTo(x - 6, y - 5, x, y - 5);
  g.quadraticCurveTo(x + 6, y - 5, x + 7.5, y - 11);
  g.fill();
  g.fillStyle = e.lit ? '#ffb347' : '#7d73a8';
  g.fillRect(x - 8, y - 12, 16, 1.8);
}

function drawGate(g: Ctx, e: Gate, t: number): void {
  bars(g, e, e.open ? clamp((t - e.openAt) / 40, 0, 1) : 0);
}

/** Drops behind the player when the boss wakes and rises when it falls. */
export function drawArenaGate(g: Ctx, b: Boss, w: World): void {
  let y = b.floor - TILE;
  while (y > 0 && !w.firmAt(b.left - 8, y - 8)) y -= TILE;
  const k = b.fighting
    ? 1 - clamp((w.tick - b.wokeAt) / 24, 0, 1)
    : clamp(1 - b.timer / 110, 0, 1);
  bars(g, { x: b.left - 26, y, w: 25, h: b.floor - y }, k);
}

/** A portcullis; `k` runs from 0 (closed) to 1 (open). */
function bars(g: Ctx, e: Rect, k: number): void {
  if (k === 1) return;
  g.save();
  g.beginPath();
  g.rect(e.x - 2, e.y, e.w + 4, e.h);
  g.clip();
  g.translate(0, -e.h * k * k);
  g.fillStyle = '#4c4a6e';
  const n = Math.max(2, Math.round(e.w / 6));
  for (let i = 0; i < n; i++) {
    const bx = e.x + ((i + 0.5) / n) * e.w - 1.5;
    g.fillRect(bx, e.y, 3, e.h - 3);
    g.beginPath();
    g.moveTo(bx - 0.6, e.y + e.h - 4);
    g.lineTo(bx + 1.5, e.y + e.h);
    g.lineTo(bx + 3.6, e.y + e.h - 4);
    g.fill();
  }
  g.fillStyle = '#7a77a6';
  for (let y = e.y + 4; y < e.y + e.h - 5; y += 12)
    g.fillRect(e.x, y, e.w, 2.4);
  g.restore();
}

function drawMover(g: Ctx, e: Mover): void {
  g.strokeStyle = 'rgba(200,190,230,0.22)';
  g.lineWidth = 1;
  g.setLineDash([2, 4]);
  g.beginPath();
  g.moveTo(e.ox + e.w / 2, e.oy + 4);
  g.lineTo(e.ox + e.dx + e.w / 2, e.oy + e.dy + 4);
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = '#4b3450';
  g.beginPath();
  g.roundRect(e.x + 2, e.y + 4, e.w - 4, 5, 2);
  g.fill();
  g.fillStyle = '#b98a58';
  g.beginPath();
  g.roundRect(e.x, e.y, e.w, 5.4, 2);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.28)';
  g.fillRect(e.x + 2, e.y, e.w - 4, 1);
  g.fillStyle = '#e8bd62';
  ellipse(g, e.cx, e.y + 7, 3, 3);
  g.fillStyle = '#6d431c';
  ellipse(g, e.cx, e.y + 7, 1.1, 1.1);
}

function drawPickup(g: Ctx, e: Pickup, t: number): void {
  const bob = Math.sin(t * 0.06 + e.x * 0.05) * 1.6;
  const x = e.cx;
  const y = e.cy + bob;
  switch (e.type) {
    case 'Spark':
      g.fillStyle = '#ffcf4a';
      star(g, x, y, 4.6 + Math.sin(t * 0.13 + e.x) * 0.7, t * 0.02);
      g.fillStyle = '#fffbe0';
      ellipse(g, x, y, 1.4, 1.4);
      break;
    case 'Firefly': {
      const a = t * 0.05 + e.id;
      const fx = x + Math.cos(a) * 5;
      const fy = y + Math.sin(a * 1.7) * 4;
      g.fillStyle = 'rgba(220,255,200,0.7)';
      const f = Math.sin(t * 1.4) * 1.6;
      ellipse(g, fx - 2.4, fy - 2.4, 2.6, 1.3 + f * 0.3, 0.6);
      ellipse(g, fx + 2.4, fy - 2.4, 2.6, 1.3 - f * 0.3, -0.6);
      g.fillStyle = '#3c5a2a';
      ellipse(g, fx, fy - 1.4, 1.5, 2);
      g.fillStyle = '#d8ff70';
      ellipse(g, fx, fy + 1.4, 1.9, 2.2);
      break;
    }
    case 'Lily': {
      const open = e.rest > 0 ? 0.35 : 1;
      g.strokeStyle = '#4f9a62';
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(x, y + 4);
      g.quadraticCurveTo(x + 3, y + 9, x, y + 13);
      g.stroke();
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 + (i - 2.5) * 0.5 * open;
        g.fillStyle = e.rest > 0 ? '#6d4a62' : i % 2 ? '#ff8a4a' : '#ff5c52';
        g.save();
        g.translate(x, y + 3);
        g.rotate(a);
        ellipse(g, 5, 0, 5, 2.1);
        g.restore();
      }
      if (!e.rest) {
        g.fillStyle = '#fff0a0';
        ellipse(g, x, y, 2, 2);
      }
      break;
    }
    case 'Wax':
      g.fillStyle = '#e6c68e';
      g.beginPath();
      g.roundRect(x - 5, y - 4, 10, 9, 2.5);
      g.fill();
      g.fillStyle = '#fff4dc';
      g.beginPath();
      g.roundRect(x - 5, y - 5, 10, 6, 2.5);
      g.fill();
      ellipse(g, x - 3, y + 1.4, 1.2, 2.4);
      ellipse(g, x + 2.6, y + 1, 1.2, 1.8);
      g.fillStyle = '#ff8a4a';
      g.beginPath();
      g.moveTo(x, y + 2.2);
      g.bezierCurveTo(x - 5, y - 1.4, x - 2.4, y - 4.6, x, y - 2);
      g.bezierCurveTo(x + 2.4, y - 4.6, x + 5, y - 1.4, x, y + 2.2);
      g.fill();
      break;
  }
}

// --- Enemies ---------------------------------------------------------------

function drawSnuffler(g: Ctx, e: Snuffler, t: number): void {
  const x = e.cx;
  const y = e.y + e.h;
  const hid = e.hidden > 0;
  const press = e.bounced > 0 ? e.bounced / 14 : 0;
  g.save();
  g.translate(x, y);
  g.scale(e.dir, 1);
  if (!hid) {
    const s = Math.sin(t * 0.25);
    g.fillStyle = '#1e1533';
    ellipse(g, -3 + s, -1, 2.4, 1.5);
    ellipse(g, 3 - s, -1, 2.4, 1.5);
    g.fillStyle = '#35254f';
    ellipse(g, 0, -5.4, 6.4, 5);
    g.fillStyle = '#ffe58a';
    ellipse(g, 1, -5, 1.3, 1.7);
    ellipse(g, 4.4, -5, 1.1, 1.6);
    g.fillStyle = '#1e1533';
    ellipse(g, 1.5, -4.8, 0.6, 0.9);
    ellipse(g, 4.8, -4.8, 0.5, 0.9);
    g.translate(-0.6, -11.6 + Math.abs(s) * 0.6);
    g.rotate(-0.1);
    capShape(g, 15, 10);
  } else {
    g.translate(0, -6.5 + press * 3);
    g.scale(1 + press * 0.3, 1 - press * 0.45);
    if (Math.floor(t / 4) % 5 === 0) g.translate(0.4, 0);
    capShape(g, 17, 13);
    g.fillStyle = 'rgba(30,21,51,0.85)';
    g.fillRect(-4, 2, 8, 2.2);
    g.fillStyle = '#ffe58a';
    ellipse(g, -1.6, 3.1, 0.9, 0.7);
    ellipse(g, 1.6, 3.1, 0.9, 0.7);
  }
  g.restore();
}

function drawMoth(g: Ctx, e: Moth): void {
  const x = e.cx;
  const y = e.cy;
  const flap = Math.sin(e.t * 0.55);
  g.save();
  g.translate(x, y);
  g.rotate(clamp(e.vx * 0.25, -0.4, 0.4));
  for (const s of [-1, 1]) {
    g.save();
    g.scale(s * (0.45 + Math.abs(flap) * 0.65), 1);
    g.fillStyle = '#7d62b8';
    g.beginPath();
    g.moveTo(0, -1);
    g.bezierCurveTo(4, -10, 13, -8, 11, -1);
    g.quadraticCurveTo(9, 2, 0, 1);
    g.fill();
    g.fillStyle = '#a58ad8';
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(5, 1, 9, 5, 6, 8);
    g.quadraticCurveTo(2, 8, 0, 3);
    g.fill();
    g.fillStyle = '#ffd98a';
    ellipse(g, 7, -4, 1.7, 1.7);
    g.fillStyle = '#3a2358';
    ellipse(g, 7, -4, 0.8, 0.8);
    g.restore();
  }
  g.fillStyle = '#e3d5f5';
  ellipse(g, 0, 0.4, 2.2, 4.6);
  g.fillStyle = '#3a2358';
  ellipse(g, -1, -3, 0.8, 1);
  ellipse(g, 1, -3, 0.8, 1);
  g.strokeStyle = '#e3d5f5';
  g.lineWidth = 0.6;
  g.beginPath();
  g.moveTo(-0.8, -4);
  g.quadraticCurveTo(-3, -8, -4.4, -7.4);
  g.moveTo(0.8, -4);
  g.quadraticCurveTo(3, -8, 4.4, -7.4);
  g.stroke();
  g.restore();
}

function drawShade(g: Ctx, e: Shade, t: number): void {
  const x = e.cx;
  const y = e.cy;
  g.save();
  g.translate(x, y);
  if (e.stunned > 0) g.globalAlpha = 0.45;
  g.fillStyle = '#150c26';
  g.beginPath();
  g.moveTo(-8, 4);
  g.bezierCurveTo(-10, -12, 10, -12, 8, 4);
  for (let i = 0; i <= 4; i++) {
    const px = 8 - i * 4;
    const d = 10 + Math.sin(t * 0.14 + i * 1.4) * 3;
    g.quadraticCurveTo(px + 1, d + 3, px - 2, 5 + (i % 2) * 2);
  }
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(150,100,230,0.6)';
  g.lineWidth = 0.9;
  g.stroke();
  const look = clamp(e.vx * 1.4, -2, 2);
  g.fillStyle = e.awake ? '#ff6a8a' : '#b9a0e8';
  const h = e.stunned > 0 ? 0.5 : e.awake ? 2.4 : 1.1;
  ellipse(g, -3 + look, -3, 1.7, h);
  ellipse(g, 3 + look, -3, 1.7, h);
  g.restore();
}

function drawDripper(g: Ctx, e: Dripper, t: number): void {
  const k = e.swell(t);
  g.fillStyle = '#2a1546';
  ellipse(g, e.cx, e.y, 7, 3.4);
  ellipse(g, e.cx, e.y + 2 + k * 3, 2 + k * 1.6, 2 + k * 4);
  g.fillStyle = '#a070e0';
  ellipse(g, e.cx - 1, e.y + 2 + k * 4, 0.7, 1.1);
}

function drawBoss(g: Ctx, e: Boss, t: number, calm: boolean): void {
  if (e.state === 'dead') return;
  const shake =
    e.state === 'warn' || e.state === 'reel' || e.state === 'dying'
      ? Math.sin(t * 1.9) * (e.state === 'warn' ? 1.6 : 2.6)
      : 0;
  const x = e.cx + shake;
  const y = e.y;
  const W = e.w;
  const H = e.h;
  // Chain up into the dark
  g.strokeStyle = '#6d5a4a';
  g.lineWidth = 2;
  g.setLineDash([4, 2.5]);
  g.beginPath();
  g.moveTo(x, y + 4);
  g.lineTo(e.cx, y - 320);
  g.stroke();
  g.setLineDash([]);

  g.save();
  g.translate(x, y + H);
  const stuck = e.state === 'stuck';
  const tilt = stuck
    ? Math.sin(t * 0.09) * 0.045
    : clamp(e.vx * -0.05, -0.14, 0.14);
  g.rotate(tilt + (e.state === 'dying' ? Math.sin(t * 0.5) * 0.16 : 0));
  // What lives inside: ink, eyes and arms
  if (!stuck) {
    g.fillStyle = '#120a20';
    for (let i = -2; i <= 2; i++) {
      const d =
        9 + Math.sin(t * 0.13 + i * 1.7) * 5 + (e.state === 'warn' ? 7 : 0);
      g.beginPath();
      g.moveTo(i * 8 - 5, -8);
      g.quadraticCurveTo(
        i * 9 + Math.sin(t * 0.1 + i) * 4,
        d,
        i * 9 + 1,
        d + 3
      );
      g.quadraticCurveTo(i * 9 + 5, d - 6, i * 8 + 5, -8);
      g.fill();
    }
    g.fillStyle = '#120a20';
    ellipse(g, 0, -2, W * 0.44, 12);
    const mad = e.phase === 3 || e.state === 'warn';
    g.fillStyle = mad ? '#ff5a6a' : '#ffd35a';
    const open = e.state === 'sleep' ? 0.5 : 4;
    ellipse(g, -8, 4, 4.6, open, 0.2);
    ellipse(g, 8, 4, 4.6, open, -0.2);
    g.fillStyle = '#120a20';
    if (open > 1) {
      ellipse(g, -7, 5, 1.4, 2.6);
      ellipse(g, 7, 5, 1.4, 2.6);
    }
  }
  // The bell
  const s = g.createLinearGradient(-W / 2, 0, W / 2, 0);
  const hurt = !calm && e.state === 'reel' && Math.floor(t / 4) % 2 === 0;
  s.addColorStop(0, hurt ? '#fff' : '#6d431c');
  s.addColorStop(0.3, hurt ? '#fff' : '#f3cf72');
  s.addColorStop(0.55, hurt ? '#ffe' : '#c8923c');
  s.addColorStop(1, hurt ? '#fff' : '#4d2d14');
  g.fillStyle = s;
  g.beginPath();
  g.moveTo(-W / 2 - 4, -4);
  g.bezierCurveTo(-W * 0.36, -H * 0.32, -W * 0.34, -H * 0.8, -W * 0.13, -H + 4);
  g.quadraticCurveTo(0, -H - 3, W * 0.13, -H + 4);
  g.bezierCurveTo(W * 0.34, -H * 0.8, W * 0.36, -H * 0.32, W / 2 + 4, -4);
  g.quadraticCurveTo(0, 5, -W / 2 - 4, -4);
  g.fill();
  g.strokeStyle = 'rgba(80,45,15,0.75)';
  g.lineWidth = 1.6;
  for (const k of [0.2, 0.28, 0.66]) {
    const hw = W * (k < 0.5 ? 0.42 - k * 0.24 : 0.27);
    g.beginPath();
    g.moveTo(-hw, -H * k);
    g.quadraticCurveTo(0, -H * k + 5, hw, -H * k);
    g.stroke();
  }
  // Cracks show the damage
  g.strokeStyle = '#ffdf9a';
  g.lineWidth = 1.1;
  for (let i = 0; i < 6 - e.hp; i++) {
    const cx = -14 + ((i * 11) % 30);
    const cy = -14 - ((i * 17) % 32);
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + 3, cy - 5);
    g.lineTo(cx - 1, cy - 8);
    g.lineTo(cx + 4, cy - 14);
    g.stroke();
  }
  g.fillStyle = '#e8bd62';
  g.beginPath();
  g.arc(0, -H - 3, 5, 0, 7);
  g.arc(0, -H - 3, 2.2, 0, 7, true);
  g.fill();
  if (stuck && !e.combo) {
    // The rim glows: now is the time to leap through
    g.globalCompositeOperation = 'lighter';
    drawGlow(
      g,
      '255,190,90',
      0,
      -H * 0.45,
      46,
      0.35 + Math.sin(t * 0.25) * 0.18
    );
  }
  g.restore();
}

function drawWave(g: Ctx, e: Wave, t: number): void {
  g.save();
  g.translate(e.cx, e.y + e.h);
  g.scale(Math.sign(e.vx), 1);
  g.fillStyle = '#2a1546';
  g.beginPath();
  g.moveTo(-12, 0);
  g.quadraticCurveTo(-3, -3, 1, -13 + Math.sin(t * 0.5) * 2);
  g.quadraticCurveTo(9, -10, 7, 0);
  g.fill();
  g.strokeStyle = '#a070e0';
  g.lineWidth = 1.2;
  g.stroke();
  g.restore();
}

export function drawEntity(g: Ctx, e: Entity, w: World, calm: boolean): void {
  const t = w.tick;
  switch (e.type) {
    case 'Lamp':
      return drawLamp(g, e as Light, t);
    case 'Beacon':
      return drawBeacon(g, e as Light, t, w.locked);
    case 'Brazier':
      return drawBrazier(g, e as Light, t);
    case 'Gate':
      return drawGate(g, e as Gate, t);
    case 'Mover':
      return drawMover(g, e as Mover);
    case 'Spark':
    case 'Firefly':
    case 'Lily':
    case 'Wax':
      return drawPickup(g, e as Pickup, t);
    case 'Snuffler':
      return drawSnuffler(g, e as Snuffler, t);
    case 'Moth':
      return drawMoth(g, e as Moth);
    case 'Shade':
      return drawShade(g, e as Shade, t);
    case 'Dripper':
      return drawDripper(g, e as Dripper, t);
    case 'Drop':
      g.fillStyle = '#7a3ac0';
      ellipse(g, e.cx, e.cy + 1, 2.8, 3.6);
      g.fillStyle = '#d0a8ff';
      ellipse(g, e.cx - 0.8, e.cy, 0.7, 1.2);
      return;
    case 'Wave':
      return drawWave(g, e as Wave, t);
    case 'Boss':
      return drawBoss(g, e as Boss, t, calm);
  }
}

// --- Tiles that react to light ---------------------------------------------

/** `k` runs from 0 (gone) to 1 (solid). */
export function drawGlimmer(
  g: Ctx,
  tx: number,
  ty: number,
  k: number,
  t: number
): void {
  const x = tx * TILE;
  const y = ty * TILE;
  g.globalAlpha = 0.5 - k * 0.3;
  g.strokeStyle = '#8fe4ff';
  g.lineWidth = 0.9;
  g.setLineDash([2, 3]);
  g.strokeRect(x + 1.5, y + 1.5, 13, 13);
  g.setLineDash([]);
  if (k > 0.02) {
    const q = Math.min(1, k * 1.15);
    const i = 8 - 8 * q;
    g.globalAlpha = k;
    g.fillStyle = '#2f9fd8';
    g.beginPath();
    g.roundRect(x + i, y + i, 16 - i * 2, 16 - i * 2, 2);
    g.fill();
    g.fillStyle = '#7fe6ff';
    g.beginPath();
    g.moveTo(x + i, y + i + 1);
    g.lineTo(x + 16 - i, y + i + 1);
    g.lineTo(x + 8 + ((tx * 5) % 5), y + 9);
    g.fill();
    g.fillStyle = '#d6fbff';
    g.fillRect(x + i, y + i, 16 - i * 2, 1.6);
    g.globalAlpha = k * (0.35 + 0.35 * Math.sin(t * 0.08 + tx * 1.3 + ty));
    star(g, x + 4 + ((tx * 7) % 8), y + 5 + ((ty * 5) % 6), 2.6);
  }
  g.globalAlpha = 1;
}

export function drawShadowTile(
  g: Ctx,
  tx: number,
  ty: number,
  k: number,
  t: number
): void {
  const x = tx * TILE + 8;
  const y = ty * TILE + 8;
  g.globalAlpha = 0.45;
  g.strokeStyle = '#a070e0';
  g.lineWidth = 0.8;
  g.setLineDash([1, 4]);
  g.strokeRect(x - 6.5, y - 6.5, 13, 13);
  g.setLineDash([]);
  if (k < 0.02) {
    g.globalAlpha = 1;
    return;
  }
  g.globalAlpha = 1;
  g.fillStyle = '#0f081d';
  const r = 8.8 * k;
  g.beginPath();
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    // Square with soft, moving edges
    const q = Math.min(1 / Math.max(Math.abs(c), Math.abs(s)), 1.28);
    const o = r * q + Math.sin(t * 0.07 + i * 2 + tx + ty * 2) * 0.55;
    g.lineTo(x + c * o, y + s * o);
  }
  g.fill();
  g.strokeStyle = 'rgba(140,90,220,0.55)';
  g.lineWidth = 0.8;
  g.stroke();
}
