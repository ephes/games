import type { Theme } from '../sim/types.ts';
import { PALETTES } from './themes.ts';
import { type Ctx, drawGlow, makeCanvas, rng } from './util.ts';

const W = 960;
const H = 320;

interface Layer {
  c: HTMLCanvasElement;
  /** 0 is fixed to the screen, 1 moves with the ground. */
  fx: number;
  fy: number;
  y: number;
}

type Paint = (g: Ctx, r: () => number) => void;

/** Draws so that the right edge continues on the left one. */
function wrap(
  g: Ctx,
  x: number,
  reach: number,
  draw: (x: number) => void
): void {
  draw(x);
  if (x - reach < 0) draw(x + W);
  if (x + reach > W) draw(x - W);
  void g;
}

function hills(base: number, amp: number, color: string, k = 1): Paint {
  return (g, r) => {
    const p1 = r() * 7;
    const p2 = r() * 7;
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, H);
    for (let x = 0; x <= W; x += 6) {
      const a = (x / W) * Math.PI * 2;
      g.lineTo(
        x,
        base -
          Math.sin(a * 2 * k + p1) * amp -
          Math.sin(a * 5 * k + p2) * amp * 0.4 -
          Math.sin(a * 11 * k + p1) * amp * 0.12
      );
    }
    g.lineTo(W, H);
    g.fill();
  };
}

function houses(base: number, color: string, windows: string): Paint {
  return (g, r) => {
    for (let i = 0; i < 9; i++) {
      const w = 15 + r() * 11;
      const h = 13 + r() * 15;
      const x0 = i * 104 + r() * 50;
      const lit = r();
      wrap(g, x0, 40, x => {
        g.fillStyle = color;
        g.fillRect(x - w / 2, base - h, w, h + 60);
        g.beginPath();
        g.moveTo(x - w / 2 - 4, base - h);
        g.lineTo(x, base - h - w * 0.62);
        g.lineTo(x + w / 2 + 4, base - h);
        g.fill();
        g.fillRect(x + w * 0.2, base - h - w * 0.55, 4, 12);
        g.fillStyle = windows;
        g.globalAlpha = lit > 0.8 ? 0.8 : 0.16;
        g.fillRect(x - 5, base - h + 5, 3, 5);
        g.fillRect(x + 2, base - h + 5, 3, 5);
        g.globalAlpha = 1;
      });
    }
  };
}

function lighthouse(x: number, base: number, k: number, color: string): Paint {
  return g => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(x - 9 * k, base);
    g.lineTo(x - 5.5 * k, base - 62 * k);
    g.lineTo(x + 5.5 * k, base - 62 * k);
    g.lineTo(x + 9 * k, base);
    g.fill();
    g.fillRect(x - 8 * k, base - 65 * k, 16 * k, 3 * k);
    g.fillRect(x - 4.5 * k, base - 75 * k, 9 * k, 10 * k);
    g.beginPath();
    g.moveTo(x - 7 * k, base - 75 * k);
    g.quadraticCurveTo(x, base - 86 * k, x + 7 * k, base - 75 * k);
    g.fill();
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(x - 3 * k, base - 73 * k, 6 * k, 6 * k);
    g.fillStyle = 'rgba(255,255,255,0.10)';
    for (let i = 0; i < 3; i++)
      g.fillRect(
        x - (8 - i) * k,
        base - (16 + i * 18) * k,
        (16 - i * 2) * k,
        8 * k
      );
  };
}

function trees(
  base: number,
  n: number,
  size: number,
  color: string,
  trunks = false
): Paint {
  return (g, r) => {
    for (let i = 0; i < n; i++) {
      const x0 = ((i + r() * 0.8) / n) * W;
      const s = size * (0.7 + r() * 0.6);
      const lean = (r() - 0.5) * 14;
      const seed = r() * 1e6;
      wrap(g, x0, s * 0.7, x => {
        const q = rng(seed);
        g.fillStyle = color;
        g.strokeStyle = color;
        if (trunks) {
          const tw = Math.min(17, s * 0.08);
          g.beginPath();
          g.moveTo(x - tw * 1.6, base + 20);
          g.quadraticCurveTo(x - tw * 0.4, base - 30, x - tw * 0.6 + lean, -10);
          g.lineTo(x + tw * 0.6 + lean, -10);
          g.quadraticCurveTo(x + tw * 0.5, base - 30, x + tw * 1.8, base + 20);
          g.fill();
          for (let k = 0; k < 4; k++) {
            const by = base - 60 - q() * 140;
            const side = q() > 0.5 ? 1 : -1;
            g.lineWidth = Math.min(3.5, tw * 0.3);
            g.beginPath();
            g.moveTo(x + lean * 0.5, by);
            g.quadraticCurveTo(
              x + side * Math.min(s, 130) * 0.25,
              by - 14,
              x + side * Math.min(s, 130) * 0.45,
              by - 26 - q() * 14
            );
            g.stroke();
            for (let m = 0; m < 5; m++) {
              g.beginPath();
              g.ellipse(
                x + side * Math.min(s, 130) * (0.25 + q() * 0.35),
                by - 22 - q() * 18,
                9 + q() * 9,
                5 + q() * 5,
                0,
                0,
                7
              );
              g.fill();
            }
          }
        } else {
          for (let k = 0; k < 5; k++) {
            const y = base - s * (0.12 + k * 0.17);
            const hw = s * 0.24 * (1 - k * 0.17);
            g.beginPath();
            g.moveTo(x - hw, y);
            g.quadraticCurveTo(x - hw * 0.2, y - s * 0.12, x, y - s * 0.32);
            g.quadraticCurveTo(x + hw * 0.2, y - s * 0.12, x + hw, y);
            g.quadraticCurveTo(x, y + s * 0.05, x - hw, y);
            g.fill();
          }
          g.fillRect(x - s * 0.02, base - s * 0.15, s * 0.04, s * 0.3);
        }
      });
    }
  };
}

function rocks(color: string, depth: number, glowing: string | null): Paint {
  return (g, r) => {
    g.fillStyle = color;
    for (const top of [true, false]) {
      g.beginPath();
      g.moveTo(0, top ? 0 : H);
      const n = 26;
      const start = depth * (0.4 + r() * 0.6);
      for (let i = 0; i <= n; i++) {
        const x = (i / n) * W;
        const d = i === 0 || i === n ? start : depth * (0.3 + r() * 0.9);
        const spike =
          i > 0 && i < n && r() > 0.6 ? depth * (0.4 + r() * 0.7) : 0;
        const y = top ? d : H - d;
        g.lineTo(x - 12, y);
        g.lineTo(x, top ? y + spike : y - spike);
        g.lineTo(x + 9, y);
      }
      g.lineTo(W, top ? 0 : H);
      g.fill();
    }
    if (!glowing) return;
    for (let i = 0; i < 14; i++) {
      const x = 30 + r() * (W - 60);
      const y = H - depth * (0.2 + r() * 0.5);
      drawGlow(g, glowing, x, y, 26, 0.3);
      g.fillStyle = `rgba(${glowing},0.55)`;
      for (let k = -1; k < 2; k++) {
        const h = 8 + r() * 12;
        g.beginPath();
        g.moveTo(x + k * 4 - 2, y + 4);
        g.lineTo(x + k * 7, y - h);
        g.lineTo(x + k * 4 + 2.5, y + 4);
        g.fill();
      }
    }
  };
}

function wall(p: { brick: string; mortar: string }, night: boolean): Paint {
  return (g, r) => {
    g.fillStyle = p.mortar;
    g.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 10)
      for (let x = -20; x < W; x += 24) {
        g.fillStyle = p.brick;
        g.globalAlpha = 0.24 + r() * 0.16;
        g.fillRect(x + ((y / 10) % 2) * 12, y, 23, 9);
      }
    g.globalAlpha = 1;
    // Arched windows with the night behind
    for (let i = 0; i < 4; i++) {
      const x = 120 + i * 240;
      const y = i % 2 ? 70 : 150;
      const arch = (grow: number): void => {
        g.beginPath();
        g.moveTo(x - 20 - grow, y + 62 + grow);
        g.lineTo(x - 20 - grow, y);
        g.arc(x, y, 20 + grow, Math.PI, 0);
        g.lineTo(x + 20 + grow, y + 62 + grow);
        g.fill();
      };
      g.fillStyle = 'rgba(0,0,0,0.35)';
      arch(5);
      const s = g.createLinearGradient(0, y - 20, 0, y + 62);
      s.addColorStop(0, '#141c46');
      s.addColorStop(1, night ? '#51609f' : '#33407a');
      g.fillStyle = s;
      arch(0);
      g.fillStyle = '#fff';
      for (let k = 0; k < 9; k++) {
        g.globalAlpha = 0.3 + r() * 0.6;
        g.fillRect(x - 17 + r() * 34, y - 8 + r() * 60, 1, 1);
      }
      g.globalAlpha = 1;
      g.fillStyle = 'rgba(20,14,36,0.9)';
      g.fillRect(x - 1, y - 20, 2, 82);
      g.fillRect(x - 20, y + 18, 40, 2);
    }
  };
}

function gears(color: string, n: number, size: number): Paint {
  return (g, r) => {
    for (let i = 0; i < n; i++) {
      const x0 = ((i + 0.5) / n) * W + (r() - 0.5) * 60;
      const y = 40 + r() * (H - 80);
      const rad = size * (0.6 + r() * 0.8);
      wrap(g, x0, rad * 1.3, x => {
        g.fillStyle = color;
        g.beginPath();
        const teeth = Math.round(rad / 4);
        for (let k = 0; k < teeth * 2; k++) {
          const a = (k / (teeth * 2)) * Math.PI * 2;
          const q = k % 2 ? rad : rad * 1.16;
          g.lineTo(x + Math.cos(a - 0.05) * q, y + Math.sin(a - 0.05) * q);
          g.lineTo(x + Math.cos(a + 0.1) * q, y + Math.sin(a + 0.1) * q);
        }
        g.closePath();
        g.moveTo(x + rad * 0.72, y);
        g.arc(x, y, rad * 0.72, 0, Math.PI * 2, true);
        g.fill('evenodd');
        g.lineWidth = rad * 0.13;
        g.strokeStyle = color;
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI;
          g.beginPath();
          g.moveTo(x - Math.cos(a) * rad * 0.75, y - Math.sin(a) * rad * 0.75);
          g.lineTo(x + Math.cos(a) * rad * 0.75, y + Math.sin(a) * rad * 0.75);
          g.stroke();
        }
      });
    }
  };
}

function panes(color: string): Paint {
  return g => {
    g.strokeStyle = color;
    g.lineWidth = 5;
    for (let x = 0; x <= W; x += 80) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, H);
      g.stroke();
    }
    g.lineWidth = 2;
    for (let x = 0; x < W; x += 80)
      for (let y = -40; y < H; y += 80) {
        g.beginPath();
        g.moveTo(x, y + 40);
        g.lineTo(x + 40, y);
        g.lineTo(x + 80, y + 40);
        g.lineTo(x + 40, y + 80);
        g.closePath();
        g.stroke();
      }
  };
}

interface Star {
  x: number;
  y: number;
  s: number;
  p: number;
}

export class Background {
  private theme: Theme;
  private layers: Layer[] = [];
  private stars: Star[] = [];
  private flash = 0;
  private nextFlash = 200;

  constructor(theme: Theme, seed: number, scale: number) {
    this.theme = theme;
    const p = PALETTES[theme];
    const [c0, c1, c2, c3] = p.layers as [string, string, string, string];
    let k = 0;
    const add = (
      fx: number,
      fy: number,
      y: number,
      ...paints: Paint[]
    ): void => {
      // Far layers are soft anyway; half resolution saves a lot of memory.
      const s = Math.min(scale, 2);
      const [c, g] = makeCanvas(W * s, H * s);
      g.scale(s, s);
      for (const paint of paints) paint(g, rng(seed * 31 + ++k * 977));
      // Haze at the foot separates the layers
      const h = g.createLinearGradient(0, H * 0.45, 0, H);
      h.addColorStop(0, 'rgba(0,0,0,0)');
      h.addColorStop(1, p.haze);
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = h;
      g.fillRect(0, 0, W, H);
      this.layers.push({ c, fx, fy, y });
    };
    switch (theme) {
      case 'dusk':
        add(
          0.08,
          0.04,
          6,
          hills(232, 14, c0),
          lighthouse(318, 226, 1.25, '#6d4684')
        );
        add(0.18, 0.08, 14, hills(238, 20, c1), houses(236, c1, '#ffd27a'));
        add(0.32, 0.14, 30, trees(252, 22, 60, c2), hills(250, 14, c2));
        add(0.5, 0.22, 58, trees(262, 13, 92, c3), hills(258, 12, c3));
        break;
      case 'woods':
        add(0.08, 0.03, 0, trees(270, 26, 110, c0, true), hills(270, 10, c0));
        add(0.2, 0.08, 6, trees(270, 17, 150, c1, true), hills(272, 10, c1));
        add(0.36, 0.14, 14, trees(280, 9, 190, c2, true), hills(280, 12, c2));
        add(0.56, 0.24, 34, trees(290, 4, 230, c3, true));
        break;
      case 'cave':
        add(0.1, 0.05, 0, rocks(c0, 74, null));
        add(0.22, 0.1, 0, rocks(c1, 60, '120,110,255'));
        add(0.38, 0.18, 0, rocks(c2, 46, '90,220,230'));
        add(0.6, 0.3, 0, rocks(c3, 28, null));
        break;
      case 'storm':
        add(0.08, 0.03, 0, lighthouse(620, 236, 1.7, c0), hills(236, 26, c0));
        add(0.2, 0.08, 14, hills(250, 28, c1, 2));
        add(0.36, 0.14, 34, hills(262, 20, c2, 3), trees(268, 9, 50, c2));
        add(0.56, 0.22, 62, hills(272, 14, c3, 4));
        break;
      case 'tower':
        add(0.2, 0.2, 0, wall({ brick: '#8a6aa4', mortar: '#2b2145' }, false));
        add(0.34, 0.34, 0, gears('#33264d', 5, 40));
        add(0.55, 0.55, 0, gears('#2a1f41', 3, 56));
        break;
      case 'lantern':
        add(0.05, 0.03, 34, hills(250, 16, c0));
        add(0.12, 0.05, 48, hills(256, 12, c2));
        add(0.4, 0.3, 0, panes('#0e1330'));
        break;
    }
    const r = rng(seed + 5);
    const count = {
      dusk: 50,
      woods: 60,
      cave: 0,
      storm: 0,
      tower: 0,
      lantern: 130
    }[theme];
    for (let i = 0; i < count; i++)
      this.stars.push({
        x: r(),
        y: r() * (theme === 'dusk' ? 0.45 : 0.8),
        s: 0.4 + r() * 0.9,
        p: r() * 7
      });
  }

  /** One simulation step: lightning keeps its pace on any display. */
  update(calm: boolean): void {
    if (this.theme !== 'storm') return;
    if (this.flash > 0) this.flash--;
    if (--this.nextFlash <= 0) {
      this.flash = 14;
      this.nextFlash = 260 + Math.random() * 420;
    }
    if (calm) this.flash = 0;
  }

  draw(
    g: Ctx,
    cx: number,
    cy: number,
    vw: number,
    vh: number,
    floor: number,
    t: number
  ): void {
    const p = PALETTES[this.theme];
    const sky = g.createLinearGradient(0, 0, 0, vh);
    for (const [at, c] of p.sky) sky.addColorStop(at, c);
    g.fillStyle = sky;
    g.fillRect(0, 0, vw, vh);

    g.fillStyle = '#fff';
    for (const s of this.stars) {
      g.globalAlpha = 0.35 + 0.35 * Math.sin(t / 40 + s.p);
      g.fillRect(s.x * vw, s.y * vh, s.s, s.s);
    }
    g.globalAlpha = 1;
    if (this.theme === 'dusk') {
      drawGlow(g, '255,214,150', vw * 0.68, vh * 0.5, 150, 0.75);
      g.fillStyle = '#fff0c8';
      g.beginPath();
      g.arc(vw * 0.68, vh * 0.5, 17, 0, 7);
      g.fill();
    } else if (this.theme === 'woods' || this.theme === 'lantern') {
      const mx = vw * 0.74;
      const my = vh * 0.24;
      drawGlow(g, '190,225,255', mx, my, 110, 0.55);
      g.fillStyle = '#eaf4ff';
      g.beginPath();
      g.arc(mx, my, 17, 0, 7);
      g.fill();
      g.fillStyle = 'rgba(150,180,215,0.45)';
      for (const [dx, dy, q] of [
        [-5, -3, 4],
        [5, 5, 3],
        [4, -7, 2]
      ] as const) {
        g.beginPath();
        g.arc(mx + dx, my + dy, q, 0, 7);
        g.fill();
      }
    } else if (this.theme === 'storm') {
      this.clouds(g, vw, vh, t, cx);
      if (this.flash > 0) {
        g.fillStyle = `rgba(210,230,255,${this.flash % 5 > 2 ? 0.34 : 0.1})`;
        g.fillRect(0, 0, vw, vh);
      }
    }

    g.imageSmoothingEnabled = true;
    // Layers stand on the bottom of the stage, not on the bottom of the view.
    const below = floor - (cy + vh);
    const k = Math.max(1, (vh + 40) / H);
    for (const l of this.layers) {
      const w = W * k;
      let x = -((cx * l.fx) % w);
      if (x > 0) x -= w;
      const inside = this.theme === 'tower';
      let y = vh - H * k + l.y + below * l.fy;
      if (inside) {
        const h = H * k;
        y = -((cy * l.fy) % h);
        if (y > 0) y -= h;
        for (; y < vh; y += h)
          for (let q = x; q < vw; q += w)
            g.drawImage(l.c, q, y, w + 0.5, h + 0.5);
        continue;
      }
      y = Math.min(y, vh - H * k + 90);
      for (; x < vw; x += w) g.drawImage(l.c, x, y, w + 0.5, H * k);
    }
    if (this.theme === 'woods') this.rays(g, vw, vh, t);
  }

  private clouds(g: Ctx, vw: number, vh: number, t: number, cx: number): void {
    for (let i = 0; i < 9; i++) {
      const span = vw + 260;
      const x =
        ((((i * 173 - t * (0.16 + (i % 3) * 0.08) - cx * 0.03) % span) + span) %
          span) -
        130;
      const y = vh * 0.05 + ((i * 37) % 60);
      drawGlow(g, i % 2 ? '40,58,82' : '130,155,175', x, y, 95, 0.75);
      drawGlow(g, '34,50,72', x + 50, y - 12, 80, 0.7);
    }
  }

  private rays(g: Ctx, vw: number, vh: number, t: number): void {
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const x = vw * (0.2 + i * 0.22) + Math.sin(t / 300 + i) * 14;
      const a = 0.05 + 0.03 * Math.sin(t / 130 + i * 2);
      const s = g.createLinearGradient(0, 0, 0, vh);
      s.addColorStop(0, `rgba(190,240,230,${a})`);
      s.addColorStop(1, 'rgba(190,240,230,0)');
      g.fillStyle = s;
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + 26, 0);
      g.lineTo(x - 50, vh);
      g.lineTo(x - 105, vh);
      g.fill();
    }
    g.restore();
  }
}
