import { box, type Ctx, down, hash, oval, TAU } from '../../core/paint.ts';
import { animal } from './animals.ts';
import { fruit } from './draw.ts';
import { PULLS } from './garden.ts';
import { mole, smooth, spring } from './joy.ts';

/**
 * Pulling out a giant: Moritz has the rope, each right answer brings a friend
 * and a tug, and the last one makes it shoot out of the ground.
 */

export type Sound = 'tug' | 'pop' | 'thump' | 'fall';

/** Seconds from a right answer: running up, then three tugs. */
const RUN = 0.55;
const TUG = 1.05;
/** Seconds from the start of the end: up, away, down. */
const GONE = 0.7;
const LAND = 1.65;

export class Pull {
  /** Friends at the rope. */
  joined = 0;
  private time = 0;
  private joinedAt = -9;
  private fellAt = -9;
  private raised = 0;
  private wonAt = Infinity;
  private crop: string;
  private team: string[];
  private sound: (s: Sound) => void;

  /** `joined` friends have been at the rope before. */
  constructor(
    crop: string,
    team: string[],
    joined: number,
    sound: (s: Sound) => void
  ) {
    this.joined = joined;
    this.raised = joined;
    this.crop = crop;
    this.team = team;
    this.sound = sound;
  }

  join(): void {
    this.joined++;
    this.joinedAt = this.time;
    if (this.joined >= PULLS) this.wonAt = this.time + RUN + TUG - 0.2;
  }
  miss(): void {
    this.fellAt = this.time;
    this.sound('fall');
  }
  /** Everything has landed and may be looked at. */
  get landed(): boolean {
    return this.time > this.wonAt + LAND + 0.25;
  }
  /** Seconds until the next task may be answered. */
  get busy(): boolean {
    return this.time < this.joinedAt + RUN + TUG * 0.6;
  }
  /** Straight to the end, for whoever wants less movement. */
  skip(): void {
    this.time += RUN + TUG + LAND + 2;
  }

  draw(c: Ctx, w: number, h: number, dt: number): void {
    const before = this.time;
    this.time += dt;
    const t = this.time;
    const passed = (at: number): boolean => before < at && t >= at;
    for (let i = 0; i < 3; i++)
      if (passed(this.joinedAt + RUN + (i * TUG) / 3)) this.sound('tug');
    const end = t - this.wonAt;
    if (passed(this.wonAt)) this.sound('pop');
    if (passed(this.wonAt + LAND)) this.sound('thump');

    const ground = h * 0.87;
    const u = Math.min(h * 0.42, w * 0.27);
    const since = t - this.joinedAt - RUN;
    const tugging = since > 0 && since < TUG && this.joined > 0;
    // Three jerks, each with a hold.
    // Alone, Moritz tries again and again, but it hardly moves.
    const alone =
      this.joined === 0 && t - this.fellAt > 1.2
        ? Math.max(0, Math.sin(t * 3.4)) ** 3 * 0.7
        : 0;
    const jerk = tugging
      ? Math.sin(((since % (TUG / 3)) / TUG) * 3 * Math.PI)
      : alone;
    const goal = since > 0 ? this.joined : Math.max(0, this.joined - 1);
    this.raised += (goal - this.raised) * Math.min(1, dt * 5);

    c.save();
    box(c, 0, 0, w, h, 16);
    c.clip();
    if (end > LAND && end < LAND + 0.5) {
      const k = (LAND + 0.5 - end) * 14;
      c.translate(Math.sin(t * 60) * k, Math.cos(t * 71) * k);
    }
    this.backdrop(c, w, h, ground, end);

    // --- The giant in the ground --------------------------------------------
    const s = Math.min(h * 0.92, w * 0.56);
    const fx = w * 0.77;
    const wobble = jerk
      ? jerk * 0.09
      : Math.sin(t * 2.4) * 0.015 * (this.joined + 1);
    const fy = ground + s * (0.3 - this.raised * 0.115) - jerk * s * 0.03;
    const top = { x: fx - s * 0.05 - wobble * s * 0.4, y: fy - s * 0.4 };
    if (end < GONE) {
      const up = end > 0 ? (end / GONE) ** 1.4 * (h + s) : 0;
      c.save();
      if (end <= 0) {
        c.beginPath();
        c.rect(0, 0, w, ground + 2);
        c.clip();
      }
      c.translate(fx, fy - up);
      c.rotate(end > 0 ? end * 5 : -wobble);
      c.scale(s, s);
      fruit(c, this.crop);
      c.restore();
    }
    this.mound(c, fx, ground, s, end);

    // --- Who pulls ------------------------------------------------------------
    const crew = ['moritz', ...this.team];
    const gap = Math.min(w * 0.108, u * 0.62);
    const slot = (k: number): number => w * 0.47 - k * gap;
    const fallen = t - this.fellAt;
    const lies =
      fallen < 1
        ? Math.min(1, fallen / 0.16) * (1 - smooth((fallen - 0.7) / 0.3))
        : 0;
    const hands: [number, number][] = [];
    for (let k = 0; k <= Math.min(this.joined, crew.length - 1); k++)
      hands.push([
        slot(k) + u * 0.2 - jerk * u * 0.12,
        ground - u * (k ? 0.27 : 0.42)
      ]);
    if (end < 0 && lies < 0.5) {
      c.strokeStyle = '#b98a4e';
      c.lineWidth = Math.max(4, u * 0.055);
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.beginPath();
      c.moveTo(top.x, top.y);
      for (const [x, y] of hands) c.lineTo(x, y);
      const last = hands[hands.length - 1]!;
      c.lineTo(last[0] - u * 0.5, ground - 4);
      c.stroke();
    }
    for (let k = Math.min(this.joined, crew.length - 1); k >= 0; k--) {
      let x = slot(k) - jerk * u * 0.12;
      let hop = 0;
      let lean = -0.12 - jerk * 0.28 - (tugging ? 0.1 : 0);
      const fresh = k === this.joined && k > 0;
      const run = (t - this.joinedAt) / RUN;
      if (fresh && run < 1) {
        x = -u + (x + u) * smooth(run);
        hop = Math.abs(Math.sin(run * Math.PI * 3)) * 0.5;
        lean = 0;
      }
      if (lies > 0) lean = -1.35 * lies;
      if (end > 0) {
        // Everybody sits down, looks up and then runs to the giant.
        const sat = Math.min(1, end / 0.15) * (1 - smooth((end - 0.8) / 0.4));
        lean = -1.1 * sat;
        const go = smooth((end - 0.9) / 0.6);
        const last = k === crew.length - 1;
        const place = last ? 0.5 : [0.1, 0.92, 0.25, 0.78][k]!;
        x += (w * place - x) * go;
        if (end > LAND) hop = Math.abs(Math.sin((t + k * 0.37) * 6.5)) * 0.42;
      }
      if (k === crew.length - 1 && end > 0) continue;
      this.one(c, crew[k]!, x, ground, u, lean, hop, end, lies > 0.3);
    }

    // --- It comes down again ---------------------------------------------------
    if (end > GONE) this.landing(c, w, h, ground, u, crew, end);
    c.restore();
  }

  private one(
    c: Ctx,
    who: string,
    x: number,
    ground: number,
    u: number,
    lean: number,
    hop: number,
    end: number,
    dizzy: boolean
  ): void {
    c.save();
    c.translate(x, ground + u * 0.04);
    c.rotate(lean);
    c.scale(u, u);
    if (who === 'moritz') {
      c.translate(0, -hop * 0.4);
      mole(c, this.time, end > LAND);
    } else
      animal(c, who, {
        time: this.time,
        hop,
        pulls: end < 0 && hop === 0,
        face: dizzy
          ? 'taumelt'
          : end > LAND
            ? 'jubelt'
            : end > 0
              ? 'staunt'
              : 'froh'
      });
    c.restore();
  }

  private backdrop(
    c: Ctx,
    w: number,
    h: number,
    ground: number,
    end: number
  ): void {
    const won = smooth((end - LAND) / 0.2);
    c.fillStyle = down(c, 0, ground, '#9fd8ea', '#e6f5dc');
    c.fillRect(-20, -20, w + 40, h + 40);
    if (won > 0) {
      c.save();
      c.globalAlpha = won;
      c.fillStyle = '#ffe08a';
      c.fillRect(-20, -20, w + 40, h + 40);
      c.translate(w / 2, ground - h * 0.3);
      c.rotate(end * 0.35);
      c.fillStyle = '#ffd05a';
      for (let i = 0; i < 12; i++) {
        c.beginPath();
        c.moveTo(0, 0);
        c.arc(0, 0, w + h, (i / 12) * TAU, ((i + 0.5) / 12) * TAU);
        c.fill();
      }
      c.restore();
    }
    c.fillStyle = '#a9d48f';
    for (let i = 0; i < 4; i++) {
      oval(c, (i / 3) * w, ground, w * 0.24, h * (0.16 + hash(i) * 0.1));
      c.fill();
    }
    c.fillStyle = down(c, ground - 6, h, '#8cc468', '#5f9c48');
    c.fillRect(-20, ground - 6, w + 40, h);
  }

  private mound(
    c: Ctx,
    x: number,
    ground: number,
    s: number,
    end: number
  ): void {
    c.fillStyle = '#7d5030';
    oval(c, x, ground + 2, s * 0.56, s * 0.12);
    c.fill();
    c.fillStyle = end > 0 ? '#3f2512' : '#6f4526';
    oval(c, x, ground, s * 0.42, s * 0.065);
    c.fill();
    // Crumbs fly at every tug and burst out at the end.
    const at = end > 0 ? end : this.time - this.joinedAt - RUN;
    if (at < 0 || at > 1.2 || (end <= 0 && !this.joined)) return;
    const n = end > 0 ? 34 : 14;
    const force = end > 0 ? 1.5 : 0.7;
    c.fillStyle = '#6f4526';
    for (let i = 0; i < n; i++) {
      const v = 0.4 + hash(i) * 0.6;
      const dx = (hash(i + 7) - 0.5) * s * 2.2 * at * force;
      const dy = -s * force * v * at * 1.9 + s * 2.3 * at * at;
      if (dy > 6) continue;
      oval(c, x + dx, ground + dy, 3 + hash(i + 3) * 4, 3);
      c.fill();
    }
  }

  private landing(
    c: Ctx,
    w: number,
    h: number,
    ground: number,
    u: number,
    crew: string[],
    end: number
  ): void {
    const big = Math.min(h * 0.82, w * 0.62);
    const fall = Math.min(1, (end - GONE) / (LAND - GONE));
    c.fillStyle = `rgba(40, 30, 20, ${0.1 + fall * 0.22})`;
    oval(c, w / 2, ground + 3, big * 0.45 * fall, big * 0.08 * fall);
    c.fill();
    const y = ground - big * 0.5;
    const flat = end - LAND;
    const squash =
      flat > 0 ? Math.exp(-flat * 6) * Math.cos(flat * 22) * 0.22 : 0;
    c.save();
    c.translate(w / 2, ground);
    c.scale(1 + squash, 1 - squash);
    c.translate(0, y - ground - (1 - fall ** 3) * (h + big));
    c.scale(big, big);
    fruit(c, this.crop);
    c.restore();
    if (flat > 0 && flat < 0.7) {
      c.fillStyle = `rgba(255, 250, 240, ${0.8 * (1 - flat / 0.7)})`;
      for (const s of [-1, 1])
        for (let i = 0; i < 4; i++) {
          oval(
            c,
            w / 2 + s * big * (0.4 + spring(flat * 2) * (0.1 + i * 0.12)),
            ground - 4 - i * 5 * flat,
            16 + i * 3,
            12
          );
          c.fill();
        }
    }
    // The last one, who made the difference, stands in front.
    const k = crew.length - 1;
    const come = smooth((end - 0.9) / 0.5);
    this.one(
      c,
      crew[k]!,
      w * (0.1 + 0.29 * come),
      ground + h * 0.06,
      u,
      0,
      flat > 0 ? Math.abs(Math.sin(this.time * 7)) * 0.6 : 0,
      end,
      false
    );
    if (flat <= 0) return;
    for (let i = 0; i < 46; i++) {
      const s = flat - hash(i + 60) * 0.35;
      if (s < 0) continue;
      const x = w / 2 + (hash(i) - 0.5) * w * 1.2 * Math.min(1, s * 2.2);
      const fy =
        h * (0.55 - Math.sin(Math.min(1, s * 1.6) * 1.57) * 0.6) +
        s * s * h * 0.3 * (0.6 + hash(i + 9));
      c.save();
      c.translate(x, fy);
      c.rotate(s * 6 + i);
      c.fillStyle = ['#d8402f', '#5d8a3a', '#fffaf0', '#8b5fa3', '#3b8ea5'][
        i % 5
      ]!;
      c.fillRect(-4, -2.5, 8, 5);
      c.restore();
    }
  }
}
