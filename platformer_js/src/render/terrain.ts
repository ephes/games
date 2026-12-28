import { TILE } from '../sim/constants.ts';
import { type LevelData, T, type Theme } from '../sim/types.ts';
import { type Palette, PALETTES } from './themes.ts';
import { clamp, type Ctx, makeCanvas, noise, rng } from './util.ts';

const CHUNK = 16;

/**
 * Static ground of a stage. The outline of all solid tiles becomes one
 * slightly uneven, rounded path, painted into chunks when they come into view.
 */
export class Terrain {
  private level: LevelData;
  private pal: Palette;
  private theme: Theme;
  private path: Path2D;
  private shade: HTMLCanvasElement;
  private chunks = new Map<number, { c: HTMLCanvasElement; used: number }>();
  private clock = 0;
  scale = 0;

  constructor(level: LevelData) {
    this.level = level;
    this.theme = level.theme;
    this.pal = PALETTES[level.theme];
    this.path = this.trace();
    this.shade = this.depthMap();
  }

  private solid(x: number, y: number): boolean {
    const { w, h, tiles } = this.level;
    // The world goes on beyond its borders, so no edge is drawn there.
    const cx = clamp(x, 0, w - 1);
    if (y < 0) return this.level.theme === 'cave' && this.solid(cx, 0);
    const cy = Math.min(y, h - 1);
    const t = tiles[cy * w + cx];
    return t === T.ground || t === T.brick;
  }
  private at(x: number, y: number): number {
    const { w, h, tiles } = this.level;
    return x < 0 || y < 0 || x >= w || y >= h ? T.air : tiles[y * w + x]!;
  }

  private trace(): Path2D {
    const { w, h } = this.level;
    const next = new Map<string, [number, number][]>();
    const edge = (x0: number, y0: number, x1: number, y1: number): void => {
      const k = `${x0},${y0}`;
      const list = next.get(k);
      if (list) list.push([x1, y1]);
      else next.set(k, [[x1, y1]]);
    };
    for (let y = -2; y <= h + 1; y++)
      for (let x = -2; x <= w + 1; x++) {
        if (!this.solid(x, y)) continue;
        const inside = (a: number, b: number): boolean =>
          a >= -2 && a <= w + 1 && b >= -2 && b <= h + 1 && this.solid(a, b);
        if (!inside(x, y - 1)) edge(x, y, x + 1, y);
        if (!inside(x + 1, y)) edge(x + 1, y, x + 1, y + 1);
        if (!inside(x, y + 1)) edge(x + 1, y + 1, x, y + 1);
        if (!inside(x - 1, y)) edge(x, y + 1, x, y);
      }
    const path = new Path2D();
    while (next.size) {
      const [start] = next.keys();
      let key = start!;
      const pts: [number, number][] = [];
      let dir: [number, number] = [0, 0];
      for (;;) {
        const list = next.get(key);
        if (!list) break;
        const [x, y] = key.split(',').map(Number) as [number, number];
        // At a diagonal touch turn right, which keeps the shapes apart.
        let i = 0;
        if (list.length > 1)
          i = Math.max(
            0,
            list.findIndex(([a, b]) => a - x === -dir[1] && b - y === dir[0])
          );
        const [nx, ny] = list.splice(i, 1)[0]!;
        if (!list.length) next.delete(key);
        dir = [nx - x, ny - y];
        for (let s = 0; s < 4; s++) {
          const px = (x + (dir[0] * s) / 4) * TILE;
          const py = (y + (dir[1] * s) / 4) * TILE;
          const n = noise(px, py);
          const top = dir[0] > 0;
          const built = this.theme === 'tower' || this.theme === 'lantern';
          const amp = built ? 0 : top ? 0.35 : 1.3;
          pts.push([
            px + (dir[1] !== 0 ? n * amp : 0),
            py + (dir[0] !== 0 ? n * amp : 0)
          ]);
        }
        key = `${nx},${ny}`;
      }
      const mid = (a: [number, number], b: [number, number]) =>
        [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const;
      const first = mid(pts[pts.length - 1]!, pts[0]!);
      path.moveTo(first[0], first[1]);
      pts.forEach((p, i) => {
        const m = mid(p, pts[(i + 1) % pts.length]!);
        path.quadraticCurveTo(p[0], p[1], m[0], m[1]);
      });
      path.closePath();
    }
    return path;
  }

  /** One pixel per tile: how deep it lies below the surface. */
  private depthMap(): HTMLCanvasElement {
    const { w, h } = this.level;
    const [c, g] = makeCanvas(w, h);
    const depth = new Int16Array(w * h).fill(99);
    const queue: number[] = [];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        if (!this.solid(x, y)) {
          depth[y * w + x] = 0;
          queue.push(y * w + x);
        }
    for (let i = 0; i < queue.length; i++) {
      const p = queue[i]!;
      const x = p % w;
      const y = (p - x) / w;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1]
      ] as const) {
        const a = x + dx;
        const b = y + dy;
        if (a < 0 || b < 0 || a >= w || b >= h) continue;
        const q = b * w + a;
        if (depth[q]! > depth[p]! + 1) {
          depth[q] = depth[p]! + 1;
          queue.push(q);
        }
      }
    }
    const img = g.createImageData(w, h);
    const n = parseInt(this.pal.deep.slice(1), 16);
    for (let i = 0; i < w * h; i++) {
      img.data[i * 4] = n >> 16;
      img.data[i * 4 + 1] = (n >> 8) & 255;
      img.data[i * 4 + 2] = n & 255;
      img.data[i * 4 + 3] = clamp((depth[i]! - 0.9) / 4.5, 0, 1) * 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  draw(
    g: Ctx,
    vx: number,
    vy: number,
    vw: number,
    vh: number,
    s: number
  ): void {
    if (s !== this.scale) {
      this.chunks.clear();
      this.scale = s;
    }
    this.clock++;
    const size = CHUNK * TILE;
    const x1 = Math.floor((vx + vw) / size);
    const y1 = Math.floor((vy + vh) / size);
    for (let cy = Math.floor(vy / size); cy <= y1; cy++)
      for (let cx = Math.floor(vx / size); cx <= x1; cx++) {
        const key = (cy + 8) * 4096 + cx + 8;
        let e = this.chunks.get(key);
        if (!e) {
          e = { c: this.paint(cx, cy, s), used: 0 };
          this.chunks.set(key, e);
        }
        e.used = this.clock;
        g.drawImage(e.c, cx * size - 8, cy * size - 8, size + 16, size + 16);
      }
    if (this.chunks.size > 14)
      for (const [k, e] of this.chunks)
        if (this.clock - e.used > 240) {
          e.c.width = 0;
          this.chunks.delete(k);
        }
  }

  private paint(cx: number, cy: number, s: number): HTMLCanvasElement {
    const size = CHUNK * TILE;
    const x0 = cx * size;
    const y0 = cy * size;
    const [c, g] = makeCanvas((size + 16) * s, (size + 16) * s);
    g.setTransform(s, 0, 0, s, (8 - x0) * s, (8 - y0) * s);
    g.beginPath();
    // Two pixels of overlap hide seams; plants may reach further out.
    const p = this.pal;
    const tx0 = cx * CHUNK;
    const ty0 = cy * CHUNK;

    g.save();
    g.rect(x0 - 0.5, y0 - 0.5, size + 1, size + 1);
    g.clip();
    g.save();
    g.clip(this.path);
    g.fillStyle = p.body;
    g.fillRect(x0 - 8, y0 - 8, size + 16, size + 16);
    this.texture(g, tx0, ty0);
    g.imageSmoothingEnabled = true;
    g.drawImage(this.shade, 0, 0, this.level.w * TILE, this.level.h * TILE);
    g.lineJoin = 'round';
    g.strokeStyle = p.rim;
    g.globalAlpha = 0.22;
    g.lineWidth = 9;
    g.stroke(this.path);
    g.globalAlpha = 0.75;
    g.lineWidth = 2.2;
    g.stroke(this.path);
    g.restore();
    g.restore();

    for (let ty = ty0 - 1; ty <= ty0 + CHUNK; ty++)
      for (let tx = tx0 - 1; tx <= tx0 + CHUNK; tx++) this.details(g, tx, ty);
    return c;
  }

  private texture(g: Ctx, tx0: number, ty0: number): void {
    const p = this.pal;
    for (let ty = ty0 - 1; ty <= ty0 + CHUNK; ty++)
      for (let tx = tx0 - 1; tx <= tx0 + CHUNK; tx++) {
        const x = tx * TILE;
        const y = ty * TILE;
        const kind = this.at(clamp(tx, 0, this.level.w - 1), ty);
        const r = rng((tx + 999) * 7919 + ty * 104729);
        if (kind === T.brick) {
          g.fillStyle = p.mortar;
          g.fillRect(x, y, TILE, TILE);
          for (let row = 0; row < 2; row++) {
            const off = row ? 0 : 8;
            for (let i = -1; i < 2; i++) {
              const bx = x + i * 16 + off;
              const a = Math.max(x, bx + 0.6);
              const b = Math.min(x + 16, bx + 15.4);
              if (b <= a) continue;
              g.fillStyle = p.brick;
              g.globalAlpha =
                0.78 + noise(Math.floor(bx / 16 + 0.5) * 3 + row, ty) * 0.2;
              g.fillRect(a, y + row * 8 + 0.6, b - a, 6.8);
              g.globalAlpha = 0.18;
              g.fillStyle = '#fff';
              g.fillRect(a, y + row * 8 + 0.6, b - a, 1);
            }
          }
          g.globalAlpha = 1;
        } else {
          // Pebbles and cracks
          for (let i = 0; i < 2; i++) {
            const px = x + r() * 16;
            const py = y + r() * 16;
            g.fillStyle = r() > 0.5 ? p.rim : p.deep;
            g.globalAlpha = 0.1 + r() * 0.16;
            g.beginPath();
            g.ellipse(px, py, 1.5 + r() * 4, 1 + r() * 2.2, r() - 0.5, 0, 7);
            g.fill();
          }
          if (r() > 0.8) {
            g.strokeStyle = p.deep;
            g.globalAlpha = 0.35;
            g.lineWidth = 0.7;
            g.beginPath();
            g.moveTo(x + r() * 16, y);
            g.lineTo(x + r() * 16, y + 7);
            g.lineTo(x + r() * 16, y + 14);
            g.stroke();
          }
          g.globalAlpha = 1;
        }
      }
  }

  private details(g: Ctx, tx: number, ty: number): void {
    const t = this.at(tx, ty);
    const x = tx * TILE;
    const y = ty * TILE;
    const r = rng((tx + 77) * 6271 + ty * 7907);
    const p = this.pal;
    if (t === T.ledge) {
      const left = this.at(tx - 1, ty) !== T.ledge;
      const right = this.at(tx + 1, ty) !== T.ledge;
      g.fillStyle = p.deep;
      g.fillRect(
        x + (left ? 1 : 0),
        y + 4,
        16 - (left ? 1 : 0) - (right ? 1 : 0),
        2.5
      );
      if (left || right) {
        g.strokeStyle = p.wood;
        g.globalAlpha = 0.7;
        g.lineWidth = 1.6;
        g.beginPath();
        const px = left ? x + 3 : x + 13;
        g.moveTo(px, y + 4);
        g.lineTo(px + (left ? 5 : -5), y + 11);
        g.stroke();
        g.globalAlpha = 1;
      }
      g.fillStyle = p.wood;
      g.beginPath();
      g.roundRect(
        x + (left ? -1 : 0),
        y,
        16 + (left ? 1 : 0) + (right ? 1 : 0),
        4.6,
        [left ? 2 : 0, right ? 2 : 0, right ? 2 : 0, left ? 2 : 0]
      );
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.22)';
      g.fillRect(x, y, 16, 1);
      g.fillStyle = 'rgba(0,0,0,0.28)';
      g.fillRect(x + 7 + r() * 3, y + 0.5, 0.8, 4);
      g.fillRect(x + 2 + r() * 3, y + 2.4, 3, 0.6);
      return;
    }
    if (t === T.thorns) {
      const up = this.solid(tx, ty - 1) && !this.solid(tx, ty + 1);
      g.save();
      g.translate(x, up ? y : y + 16);
      if (up) g.scale(1, -1);
      for (let i = 0; i < 4; i++) {
        const bx = 2 + i * 4 + r() * 1.5;
        const h = 7 + r() * 5;
        const lean = (r() - 0.5) * 5;
        const grad = g.createLinearGradient(0, 0, 0, -h);
        grad.addColorStop(0, '#3a1840');
        grad.addColorStop(0.55, '#93335f');
        grad.addColorStop(1, '#ff8fa8');
        g.fillStyle = grad;
        g.beginPath();
        g.moveTo(bx - 2.2, 1);
        g.quadraticCurveTo(bx - 0.6 + lean * 0.2, -h * 0.5, bx + lean, -h);
        g.quadraticCurveTo(bx + 1 + lean * 0.4, -h * 0.4, bx + 2.2, 1);
        g.fill();
      }
      g.restore();
      return;
    }
    if (!this.solid(tx, ty) || tx < 0 || tx >= this.level.w) return;
    const brick = t === T.brick;
    if (!this.solid(tx, ty - 1) && this.at(tx, ty - 1) !== T.ink) {
      if (brick) {
        g.fillStyle = 'rgba(255,255,255,0.12)';
        g.fillRect(x, y, 16, 1.4);
        return;
      }
      this.plants(g, x, y, r);
    }
    if (!this.solid(tx, ty + 1) && !brick && r() > 0.45) {
      // Roots and stalactites
      g.strokeStyle = p.body;
      g.fillStyle = p.body;
      if (this.theme === 'cave') {
        const bx = x + 4 + r() * 8;
        const h = 4 + r() * 8;
        g.beginPath();
        g.moveTo(bx - 3, y + 15);
        g.lineTo(bx, y + 16 + h);
        g.lineTo(bx + 3, y + 15);
        g.fill();
      } else {
        g.lineWidth = 0.9;
        const bx = x + 3 + r() * 10;
        g.beginPath();
        g.moveTo(bx, y + 15);
        g.quadraticCurveTo(
          bx + 3,
          y + 19,
          bx + (r() - 0.5) * 6,
          y + 21 + r() * 5
        );
        g.stroke();
      }
    }
  }

  private plants(g: Ctx, x: number, y: number, r: () => number): void {
    const p = this.pal;
    if (this.theme === 'tower' || this.theme === 'lantern') {
      g.fillStyle = p.rim;
      g.globalAlpha = 0.6;
      g.fillRect(x, y, 16, 1.5);
      g.globalAlpha = 1;
      return;
    }
    // Turf: an uneven cushion with blades
    g.fillStyle = p.plant;
    g.beginPath();
    g.moveTo(x - 1, y + 1);
    for (let i = 0; i <= 4; i++)
      g.quadraticCurveTo(
        x - 2 + i * 4.5,
        y + 5 + noise(x + i, y) * 1.8,
        x + i * 4.25,
        y + 2.5
      );
    g.lineTo(x + 17, y - 0.6);
    g.lineTo(x - 1, y - 0.6);
    g.fill();
    const blades = this.theme === 'cave' ? 3 : 8;
    for (let i = 0; i < blades; i++) {
      const bx = x + r() * 16;
      const h = 2 + r() * (this.theme === 'woods' ? 7 : 5);
      const lean = (r() - 0.4) * 4 + (this.theme === 'storm' ? -3 : 0);
      g.strokeStyle = r() > 0.6 ? p.plant2 : p.plant;
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(bx, y + 1);
      g.quadraticCurveTo(bx, y - h * 0.6, bx + lean, y - h);
      g.stroke();
    }
    const roll = r();
    if (this.theme === 'dusk' && roll > 0.78) {
      const bx = x + 4 + r() * 8;
      const h = 7 + r() * 4;
      g.strokeStyle = p.plant;
      g.beginPath();
      g.moveTo(bx, y);
      g.lineTo(bx + 1, y - h);
      g.stroke();
      g.fillStyle = r() > 0.5 ? '#ffb3c7' : '#ffe08a';
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        g.beginPath();
        g.arc(bx + 1 + Math.cos(a) * 1.5, y - h + Math.sin(a) * 1.5, 1.2, 0, 7);
        g.fill();
      }
      g.fillStyle = '#fff6d8';
      g.beginPath();
      g.arc(bx + 1, y - h, 0.9, 0, 7);
      g.fill();
    } else if (this.theme === 'woods' && roll > 0.72) {
      // Ferns and mushrooms
      const bx = x + 8;
      if (roll > 0.87) {
        g.fillStyle = '#e9dcc8';
        g.fillRect(bx - 1, y - 5, 2.2, 6);
        g.fillStyle = '#c8566a';
        g.beginPath();
        g.ellipse(bx, y - 5, 4.6, 3.2, 0, Math.PI, 0);
        g.fill();
        g.fillStyle = '#ffe6dc';
        g.fillRect(bx - 2.4, y - 7, 1.1, 1.1);
        g.fillRect(bx + 0.8, y - 6.6, 1.3, 1.1);
      } else {
        g.strokeStyle = p.plant2;
        g.lineWidth = 0.8;
        for (let i = -2; i <= 2; i++) {
          g.beginPath();
          g.moveTo(bx, y);
          g.quadraticCurveTo(bx + i * 3, y - 10, bx + i * 5.5, y - 6);
          g.stroke();
        }
      }
    } else if (this.theme === 'cave' && roll > 0.82) {
      const bx = x + 5 + r() * 6;
      for (let i = 0; i < 3; i++) {
        const h = 4 + r() * 6;
        const cx = bx + (i - 1) * 3;
        g.fillStyle = i === 1 ? '#9f8cff' : '#6f5fd0';
        g.beginPath();
        g.moveTo(cx - 1.6, y + 0.5);
        g.lineTo(cx - 1.2 + (i - 1), y - h + 2);
        g.lineTo(cx + (i - 1) * 1.6, y - h);
        g.lineTo(cx + 1.6 + (i - 1), y - h + 2.4);
        g.lineTo(cx + 1.6, y + 0.5);
        g.fill();
      }
    }
  }
}
