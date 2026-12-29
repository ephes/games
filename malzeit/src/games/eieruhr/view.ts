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
import { animal, bigEgg, chick, crown, eggPath, half, INK } from './animals.ts';
import {
  cracksOf,
  dozens,
  friendsOf,
  KINDS,
  nameOf,
  sizeOf,
  startOf
} from './brood.ts';

/** Steps, 60 a second. */
const FLIGHT = 26;
const SHOW = 100;
const HOP = 34;
const ROLL = 40;
/** The chicks of an opened egg climb into their basket. */
const CLIMB = 30;

export interface Look {
  /** Seconds left, or null in an exam. */
  left: number | null;
  /** What stands on the timer in an exam. */
  sign: string;
  /** The slate on the wall: a big number and a word below. */
  count: number;
  below: string;
  /** The number beats the record. */
  record: boolean;
}

/** Where things are, in units of the picture, 0 at the front of the table. */
const TIMER = { x: -2.35, y: -2.5, r: 1.42 };
const EGG = { x: 2.35, y: -2.5, r: 1.32 };
const BACK = -3.3;
/** Upper and lower half of the timer, in the order of `PAINTS`. */
const COLORS = [
  ['#d8402f', '#b22c22'],
  ['#5a9e3e', '#437c2c'],
  ['#4585c4', '#3167a0'],
  ['#f2b632', '#cf8f17']
] as const;

export class View {
  /** Told when a chick or somebody from a big egg arrives. */
  heard: (who: 'chick' | 'friend') => void = () => {};
  private w = 1;
  private h = 1;
  /** Part of the picture the task card leaves free, and where it moves to. */
  private room = { x: 0, y: 0, w: 1, h: 1 };
  private goal = { x: 0, y: 0, w: 1, h: 1 };
  private time = 0;
  /** Beats since the song began; everybody hops to it. */
  private beat = 0;
  private bpm = 0;
  private mood: { face: Face; until: number } = { face: 'froh', until: 0 };
  /** The first chick shown and how many there are, those in the air too. */
  private base = 0;
  private chicks = 0;
  private flying: { t: number; n: number }[] = [];
  private shells: { t: number; n: number }[] = [];
  /** The big egg that opens now. */
  private open: { t: number; n: number } | null = null;
  /** Steps since the present big egg rolled in. */
  private fresh = ROLL;
  private wobble = 0;
  /** Baskets on the table, growing smoothly. */
  private baskets = 1;
  private crown = 0;
  /** Steps since the bell, or -1. */
  private bell = -1;

  /** `glide` moves the picture over instead of jumping. */
  size(w: number, h: number, room: View['room'], glide = false): void {
    this.w = w;
    this.h = h;
    this.goal = room;
    if (!glide) this.room = room;
  }
  feel(face: Face, secs: number): void {
    this.mood = { face, until: this.time + secs };
  }
  /** Starts with the chicks of the last unfinished ten. */
  begin(chicks: number): void {
    this.base = startOf(friendsOf(chicks));
    this.chicks = chicks;
    this.flying = [];
    this.shells = [];
    this.open = null;
    this.fresh = ROLL;
    this.baskets = 1;
    this.crown = 0;
    this.bell = -1;
    this.bpm = 0;
    this.beat = 0;
  }
  dance(bpm: number): void {
    this.bpm = bpm;
  }
  /** One more egg flies and hatches. */
  lay(): void {
    this.flying.push({ t: 0, n: this.chicks++ });
    this.feel('jubelt', 0.7);
  }
  crowned(): void {
    this.crown = 1;
  }
  ring(): void {
    this.bell = 0;
  }

  /** 60 times a second, not while the game pauses. */
  step(): void {
    this.time += 1 / 60;
    this.beat += this.bpm / 3600;
    const near = (a: number, b: number): number => a + (b - a) * 0.13;
    this.room = {
      x: near(this.room.x, this.goal.x),
      y: near(this.room.y, this.goal.y),
      w: near(this.room.w, this.goal.w),
      h: near(this.room.h, this.goal.h)
    };
    this.baskets = near(
      this.baskets,
      Math.max(1, friendsOf(this.landed) - friendsOf(this.base))
    );
    if (this.crown) this.crown++;
    if (this.bell >= 0) this.bell++;
    this.wobble = Math.max(0, this.wobble - 1 / 24);
    this.fresh++;
    for (const f of this.flying)
      if (++f.t === FLIGHT) {
        this.shells.push({ t: 0, n: f.n });
        this.wobble = 1;
        this.heard('chick');
        const n = friendsOf(f.n);
        if (friendsOf(f.n + 1) > n) {
          this.open = { t: 0, n };
          this.heard('friend');
        }
      }
    this.flying = this.flying.filter(f => f.t < FLIGHT);
    for (const s of this.shells) s.t++;
    this.shells = this.shells.filter(s => s.t < 40);
    if (this.open && ++this.open.t === SHOW) this.fresh = 0;
    if (this.open && this.open.t > SHOW + HOP) this.open = null;
  }

  /** Chicks that have arrived; the others are still in the air. */
  private get landed(): number {
    return this.chicks - this.flying.length;
  }

  draw(c: Ctx, look: Look, dpr: number): void {
    const { room } = this;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const u = Math.min(room.w / 9.4, room.h / 6.6);
    const spare = room.h - u * 6.6;
    const front = room.y + room.h - spare * 0.42;
    const wide = Math.min(room.w / u, 15);
    this.kitchen(c, front + BACK * u, u);
    c.save();
    c.translate(room.x + room.w / 2, front);
    c.scale(u, u);
    if (this.open) this.rays(c, this.open.t);
    this.slate(c, look);
    // Without the keys there may be room for the guests in front.
    const roomy = ((this.goal.h - u * 6.6) * 0.42) / u > 2.6;
    if (this.party && !roomy) this.guests(c, wide, false);
    this.timer(c, look);
    this.egg(c);
    this.choir(c, wide);
    for (const f of this.flying) this.flight(c, f, wide);
    if (this.open) this.hatch(c, this.open, wide);
    if (this.party) {
      if (roomy) this.guests(c, wide, true);
      this.confetti(c, wide, front / u);
    }
    if (this.open) this.sign(c, this.open, wide);
    c.restore();
  }

  /** How high somebody hops, 0 to 1, each a little late in their own way. */
  private hop(n: number): number {
    const late = hash(n) * 0.16;
    const b = this.bpm ? this.beat : this.time * 0.9;
    return Math.abs(Math.sin((b - late) * Math.PI)) * (this.bpm ? 1 : 0.35);
  }

  /** Place of chick `n` in the front row. */
  private place(n: number, wide: number): [number, number, number] {
    const gap = Math.min(1, (wide - 0.4) / 10);
    const i = n - startOf(friendsOf(n));
    return [(i - 4.5) * gap, -0.22, Math.min(0.5, gap * 0.53)];
  }
  /** Place and size of the basket for egg `n`, all side by side. */
  private basketAt(n: number, wide: number): [number, number, number] {
    const k = n - friendsOf(this.base);
    const size = Math.min(1, (wide - 0.3) / (this.baskets * 1.7));
    return [(k - (this.baskets - 1) / 2) * 1.7 * size, -1.3, size];
  }

  /** Who is done sits in a basket; the present chicks stand in front. */
  private choir(c: Ctx, wide: number): void {
    const now = friendsOf(this.landed);
    const { open } = this;
    for (let n = friendsOf(this.base); n < now; n++) {
      const [x, y, size] = this.basketAt(n, wide);
      const here = open?.n !== n;
      this.basket(c, x, y, size, n, here, here || open.t >= CLIMB);
    }
    if (open && open.t < CLIMB) {
      const [bx, by, size] = this.basketAt(open.n, wide);
      const t = open.t / CLIMB;
      for (let n = startOf(open.n); n < startOf(open.n + 1); n++) {
        const [x, y, r] = this.place(n, wide);
        c.save();
        c.translate(
          x + (bx - x) * t,
          y + (by - 0.4 - y) * t - Math.sin(t * Math.PI) * 0.8
        );
        chick(c, r + (0.27 * size - r) * t, n, 0.8);
        c.restore();
      }
    }
    for (let n = startOf(now); n < this.landed; n++) {
      const [x, y, r] = this.place(n, wide);
      this.shadow(c, x, y, r * 0.8);
      const s = this.shells.find(s => s.n === n);
      const pop = s ? Math.min(1, 0.4 + s.t / 12) : 1;
      const up = this.hop(n) * (this.party ? 0.6 : 0.2);
      c.save();
      c.translate(x, y - up);
      c.scale(pop, pop);
      chick(c, r, n, s || this.party ? up * 2 + 0.3 : 0);
      c.restore();
      if (s) this.crumbs(c, x, y - r, r, s.t);
    }
  }

  /** The chicks of one big egg and whoever came out of it. */
  private basket(
    c: Ctx,
    x: number,
    y: number,
    size: number,
    n: number,
    friend: boolean,
    chicks: boolean
  ): void {
    c.save();
    c.translate(x, y);
    c.scale(size, size);
    this.shadow(c, 0, 0, 0.85);
    if (friend) this.friendAt(c, 0, -0.3, 0.64, n);
    if (chicks)
      for (let i = 0; i < 4; i++) {
        const up = this.hop(n * 7 + i) * (this.party ? 0.3 : 0.08);
        c.save();
        c.translate([-0.58, 0.58, -0.3, 0.3][i]!, (i < 2 ? -0.32 : -0.2) - up);
        chick(c, 0.27, i, this.party ? 0.5 : 0);
        c.restore();
      }
    c.fillStyle = '#c98a45';
    poly(c, -0.8, -0.52, 0.8, -0.52, 0.64, 0.04, -0.64, 0.04);
    c.fill();
    c.strokeStyle = '#a86c2f';
    c.lineWidth = 0.05;
    c.beginPath();
    for (let i = -3; i <= 3; i++) {
      c.moveTo(i * 0.22, -0.5);
      c.lineTo(i * 0.18, 0.02);
    }
    c.moveTo(-0.73, -0.24);
    c.lineTo(0.73, -0.24);
    c.stroke();
    c.fillStyle = '#e2a75f';
    box(c, -0.86, -0.6, 1.72, 0.17, 0.08);
    c.fill();
    c.fillStyle = '#fffaf0';
    box(c, -0.27, -0.4, 0.54, 0.38, 0.1);
    c.fill();
    label(c, String(sizeOf(n)), 0, -0.21, 0.34, INK);
    c.restore();
  }
  private get party(): boolean {
    return this.bell >= 0;
  }
  private shadow(c: Ctx, x: number, y: number, r: number): void {
    c.fillStyle = 'rgba(90, 45, 25, 0.2)';
    oval(c, x, y, r, r * 0.26);
    c.fill();
  }
  private friendAt(c: Ctx, x: number, y: number, r: number, n: number): void {
    const up = this.hop(n + 500) * r * (this.party ? 0.6 : 0.2);
    c.save();
    c.translate(x, y - up);
    if (this.party) c.rotate(Math.sin(this.beat * Math.PI + n) * 0.12);
    animal(c, r, n, this.party || up > r * 0.13 ? 'jubelt' : 'froh', this.time);
    c.restore();
  }

  /** Two halves of a small shell. */
  private crumbs(c: Ctx, x: number, y: number, r: number, t: number): void {
    const p = t / 40;
    c.globalAlpha = Math.min(1, 2 - p * 2);
    c.fillStyle = '#fff4e0';
    for (const s of [-1, 1]) {
      c.save();
      c.translate(x + s * p * 0.7, y - Math.sin(p * 2.6) * 0.75 + p * 0.5);
      c.rotate(s * p * 4);
      c.beginPath();
      c.arc(0, 0, r * 0.75, 0, Math.PI);
      c.lineTo(-r * 0.35, -r * 0.25);
      c.lineTo(0, 0);
      c.lineTo(r * 0.35, -r * 0.25);
      c.closePath();
      c.fill();
      c.restore();
    }
    c.globalAlpha = 1;
  }

  private flight(c: Ctx, f: { t: number; n: number }, wide: number): void {
    const [x, y, r] = this.place(f.n, wide);
    const t = f.t / FLIGHT;
    const x0 = TIMER.x;
    const y0 = TIMER.y - 2.6;
    c.save();
    c.translate(
      x0 + (x - x0) * t,
      y0 + (y - 0.4 - y0) * t * t - Math.sin(t * Math.PI) * 0.7
    );
    c.rotate((1 - t) * 6);
    eggPath(c, r * 0.92);
    c.fillStyle = '#fff4e0';
    c.fill();
    c.lineWidth = 0.05;
    c.strokeStyle = 'rgba(120, 70, 40, 0.35)';
    c.stroke();
    c.restore();
  }

  /** The big egg waits beside the timer and gets a crack for every chick. */
  private egg(c: Ctx): void {
    if (this.open && this.open.t < SHOW) return;
    const n = friendsOf(this.landed);
    const cracks = cracksOf(this.landed);
    const { x, y, r } = EGG;
    const p = Math.min(1, this.fresh / ROLL);
    const away = (1 - p) ** 2 * 5;
    this.shadow(c, x + away, y, r * 0.9);
    c.save();
    c.translate(x + away, y);
    // The closer to hatching, the more restless.
    const nervous =
      cracks > 6 ? Math.sin(this.time * 34) * 0.012 * (cracks - 6) : 0;
    c.rotate(
      away * 1.3 + nervous + Math.sin(this.wobble * 13) * 0.11 * this.wobble
    );
    c.translate(0, -r);
    const grow = 1 + this.wobble * 0.07;
    c.scale(grow, grow);
    bigEgg(c, r, n, cracks);
    c.restore();
  }

  /** Light behind somebody new, and behind all that has to stay readable. */
  private rays(c: Ctx, t: number): void {
    if (t >= SHOW) return;
    c.save();
    c.translate(EGG.x, EGG.y - 1.4);
    c.globalAlpha = Math.min(1, t / 8, (SHOW - t) / 14) * 0.9;
    c.fillStyle = '#ffd36b';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + t * 0.012;
      const b = a + 0.26;
      poly(
        c,
        0,
        0,
        Math.cos(a) * 3.4,
        Math.sin(a) * 3.4,
        Math.cos(b) * 3.4,
        Math.sin(b) * 3.4
      );
      c.fill();
    }
    c.restore();
  }

  /** Somebody comes out of the big egg, says hello and joins the row. */
  private hatch(c: Ctx, o: { t: number; n: number }, wide: number): void {
    const { x, y, r } = EGG;
    const t = o.t / 60;
    const [tx, ty, basket] = this.basketAt(o.n, wide);
    const go = Math.min(1, Math.max(0, (o.t - SHOW) / HOP));
    const pop = Math.min(1, o.t / 11);
    const big =
      1.15 * (pop < 1 ? pop * (2.1 - pop * 1.1) : 1 + Math.sin(t * 9) * 0.02);
    const size = big + (0.64 * basket - big) * go;
    const up =
      go > 0
        ? Math.sin(go * Math.PI) * 1.5
        : Math.abs(Math.sin(t * 6)) * 0.28 * Math.max(0, 1 - t * 0.5);
    c.save();
    c.translate(x + (tx - x) * go, y + (ty - 0.3 * basket - y) * go - up);
    animal(c, size, o.n, 'jubelt', this.time);
    c.restore();
    // The shell flies to both sides.
    if (t < 0.9)
      for (const top of [true, false]) {
        const s = top ? 1 : -1;
        c.save();
        c.globalAlpha = Math.min(1, (0.9 - t) * 4);
        c.translate(
          x + s * t * 3,
          y - r + (top ? -t * 5 + t * t * 7 : t * t * 3)
        );
        c.rotate(s * t * 3);
        half(c, r, o.n, top);
        c.restore();
      }
  }

  /** The name of who hatched, close to the task and in front of everybody. */
  private sign(c: Ctx, o: { t: number; n: number }, wide: number): void {
    if (o.t <= 5 || o.t >= SHOW) return;
    const text = `${nameOf(o.n)}!`;
    const high = Math.min(0.6, (wide - 1.2) / (text.length * 0.6));
    const w = text.length * high * 0.62 + 0.8;
    const s = Math.min(1, (o.t - 5) / 9);
    c.save();
    c.translate(Math.min(EGG.x, wide / 2 - w / 2 - 0.1), -0.5);
    c.scale(s, s);
    c.fillStyle = INK;
    box(c, -w / 2, -0.45, w, 0.9, 0.45);
    c.fill();
    label(c, text, 0, 0, high, '#fffaf0');
    c.restore();
  }

  /**
   * Everybody who hatched in earlier rounds comes to the party as well: to the
   * front if the table is empty there, otherwise to the back.
   */
  private guests(c: Ctx, wide: number, roomy: boolean): void {
    const before = friendsOf(this.base);
    const n = Math.min(before, KINDS.length);
    const cols = roomy ? Math.min(n, n > 10 ? 6 : 5) : n;
    for (let i = 0; i < n; i++) {
      const p = Math.min(1, Math.max(0, (this.bell - 4 - i * 3) / 26));
      if (!p) continue;
      const row = Math.floor(i / cols);
      const inRow = Math.min(cols, n - row * cols);
      const at = (i % cols) - (inRow - 1) / 2;
      const x = roomy
        ? at * Math.min(2, (wide - 0.4) / cols)
        : (at / Math.max(1, n - 1)) * (wide - 1.5);
      const y = roomy ? 1.9 + row * 1.35 : BACK + 0.35 + (i % 2) * 0.2;
      const r = roomy ? 0.88 : 0.45;
      const away = (1 - p) ** 2 * (x < 0 ? -6 : 6);
      this.shadow(c, x + away, y, r * 0.7);
      this.friendAt(c, x + away, y, r, before - n + i);
    }
  }
  private confetti(c: Ctx, wide: number, high: number): void {
    const t = this.bell / 60;
    for (let i = 0; i < 90; i++) {
      const s = t - hash(i + 70) * 1.5;
      if (s < 0) continue;
      const y = -high - 0.3 + s * (3.4 + hash(i + 9) * 2.2);
      c.save();
      c.translate((hash(i) - 0.5) * wide + Math.sin(s * 3 + i) * 0.25, y);
      c.rotate(s * 4 + i);
      c.fillStyle = ['#d8402f', '#ffd36b', '#fffaf0', '#93c83e', '#f07aa8'][
        i % 5
      ]!;
      c.fillRect(-0.12, -0.08, 0.24, 0.16);
      c.restore();
    }
  }

  private slate(c: Ctx, look: Look): void {
    c.save();
    c.translate(0, -5.15);
    const glad = this.crown ? Math.max(0, 1 - this.crown / 30) : 0;
    c.scale(1 + glad * 0.3, 1 + glad * 0.3);
    c.fillStyle = '#b98148';
    box(c, -1.02, -0.92, 2.04, 1.84, 0.2);
    c.fill();
    c.fillStyle = look.record ? '#ffd36b' : '#3d4f4a';
    box(c, -0.88, -0.78, 1.76, 1.56, 0.12);
    c.fill();
    const ink = look.record ? INK : '#fffaf0';
    const n = String(look.count);
    label(c, n, 0, look.below ? -0.16 : 0, n.length > 2 ? 0.8 : 1.05, ink);
    if (look.below) label(c, look.below, 0, 0.54, 0.33, ink);
    c.restore();
  }

  private timer(c: Ctx, look: Look): void {
    const { r } = TIMER;
    const { time } = this;
    c.save();
    c.translate(TIMER.x, TIMER.y - r);
    this.shadow(c, 0, r, r * 0.9);
    const hurry = look.left !== null && look.left < 10 && look.left > 0;
    if (this.party) {
      const calm = Math.max(0.15, 1 - this.bell / 130);
      c.translate(Math.sin(time * 60) * 0.12 * calm, -this.hop(0) * 0.35);
      c.rotate(Math.sin(time * 47) * 0.09 * calm);
      // The bell can be seen as well as heard.
      c.strokeStyle = INK;
      c.lineWidth = 0.1;
      c.lineCap = 'round';
      for (const s of [-1, 1])
        for (const q of [1.9, 2.25]) {
          c.globalAlpha = (0.5 + 0.5 * Math.sin(time * 30 - q * 6)) * calm;
          c.beginPath();
          c.arc(
            0,
            -0.5,
            q,
            s > 0 ? -0.75 : Math.PI + 0.35,
            s > 0 ? -0.35 : Math.PI + 0.75
          );
          c.stroke();
        }
      c.globalAlpha = 1;
    } else if (hurry) c.rotate(Math.sin(time * 26) * 0.03);
    c.save();
    eggPath(c, r);
    const [upper, lower] = COLORS[dozens(friendsOf(this.landed))]!;
    c.fillStyle = upper;
    c.fill();
    c.clip();
    c.fillStyle = 'rgba(255, 255, 255, 0.2)';
    oval(c, -r * 0.43, -r * 0.7, r * 0.24, r * 0.43, 0.5);
    c.fill();
    c.fillStyle = lower;
    c.fillRect(-r, r * 0.24, r * 2, 2);
    // The dial between the halves; it turns with the time.
    c.fillStyle = '#fffaf0';
    c.fillRect(-r, r * 0.23, r * 2, 0.66);
    if (look.left === null) label(c, look.sign, 0, r * 0.23 + 0.34, 0.5, INK);
    else {
      const top = r * 0.23;
      for (let s = 0; s <= 100; s += 5) {
        const a = (s - look.left) / 17;
        if (Math.abs(a) > 1.45) continue;
        const x = Math.sin(a) * r * 0.98;
        c.fillStyle = INK;
        c.globalAlpha = Math.max(0, Math.cos(a));
        c.fillRect(
          x - 0.025,
          top,
          0.05 * Math.cos(a) + 0.01,
          s % 10 ? 0.11 : 0.18
        );
        if (s % 10 === 0) {
          c.save();
          c.translate(x, top + 0.42);
          c.scale(Math.max(0.1, Math.cos(a)), 1);
          label(c, String(s), 0, 0, 0.35, INK);
          c.restore();
        }
      }
      c.globalAlpha = 1;
      c.fillStyle = '#ffd36b';
      poly(c, -0.13, top - 0.18, 0.13, top - 0.18, 0, top + 0.06);
      c.fill();
    }
    c.restore();
    const face: Face = this.party
      ? 'jubelt'
      : this.mood.until > time
        ? this.mood.face
        : hurry
          ? 'staunt'
          : 'froh';
    c.save();
    c.translate(0, -r * 0.26);
    faceOf(c, r * 0.76, face, time);
    c.restore();
    if (this.crown) {
      const drop = Math.max(0, 1 - this.crown / 18);
      crown(c, 0, 0.12 - r * 1.16 - drop * drop * 3, 0.6);
    }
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
    c.fillRect(0, table, w, h);
    c.fillStyle = 'rgba(255, 255, 255, 0.35)';
    c.fillRect(0, table, w, 4);
    c.strokeStyle = 'rgba(120, 70, 30, 0.2)';
    c.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      const y = table + (i + 0.6) * u * 0.8;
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
  for (const s of [-1, 1]) {
    poly(
      c,
      s * r * 0.62,
      r * 0.4,
      s * r * 0.8,
      r * 1.55,
      s * r * 0.4,
      r * 1.3,
      s * r * 0.1,
      r * 1.6,
      0,
      r * 0.5
    );
    c.fill();
  }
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
