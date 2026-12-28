import { FLAME, TILE } from '../src/sim/constants.ts';
import { Boss } from '../src/sim/boss.ts';
import { KEY, type LevelData, T } from '../src/sim/types.ts';
import { World } from '../src/sim/world.ts';

/**
 * Finds a way through a stage by playing the real simulation: weighted best
 * first search over short key presses. A distance map, flooded backwards from
 * the goal, tells it which way is forward. It plays from lamp to lamp.
 */

interface Node {
  w: World;
  parent: Node | null;
  keys: number;
  ticks: number;
  g: number;
  f: number;
}

class Heap {
  private a: Node[] = [];
  get size(): number {
    return this.a.length;
  }
  push(n: Node): void {
    const a = this.a;
    a.push(n);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p]!.f <= a[i]!.f) break;
      [a[p], a[i]] = [a[i]!, a[p]!];
      i = p;
    }
  }
  pop(): Node {
    const a = this.a;
    const top = a[0]!;
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        let m = i;
        const l = i * 2 + 1;
        if (l < a.length && a[l]!.f < a[m]!.f) m = l;
        if (l + 1 < a.length && a[l + 1]!.f < a[m]!.f) m = l + 1;
        if (m === i) break;
        [a[m], a[i]] = [a[i]!, a[m]!];
        i = m;
      }
    }
    return top;
  }
}

const { left: L, right: R, up: U, down: D, jump: J, flame: F } = KEY;
/** Nothing shorter than a fifth of a second, so that people can do it too. */
const MOVES: [number, number][] = [
  [R, 12],
  [R, 24],
  [R | J, 12],
  [R | J, 24],
  [L, 12],
  [L, 24],
  [L | J, 12],
  [L | J, 24],
  [0, 12],
  [0, 30],
  [J, 12],
  [J, 24],
  [F, 12],
  [F | R, 12],
  [F | L, 12],
  [F | U, 12],
  [F | U | R, 12],
  [F | U | L, 12],
  [F | D, 12],
  [F | D | R, 12],
  [F | D | L, 12]
];

/** Steps to the goal per tile through everything that can be passed. */
export function distances(
  l: LevelData,
  gx: number,
  gy: number,
  closed: (x: number, y: number) => boolean
): Float32Array {
  const d = new Float32Array(l.w * l.h).fill(1e6);
  const start = gy * l.w + gx;
  d[start] = 0;
  let front = [start];
  while (front.length) {
    const next: number[] = [];
    for (const p of front) {
      const x = p % l.w;
      const y = (p - x) / l.w;
      for (const [dx, dy, c] of [
        [1, 0, 1],
        [-1, 0, 1],
        [0, 1, 1],
        [0, -1, 1],
        [1, 1, 1.4],
        [-1, 1, 1.4],
        [1, -1, 1.4],
        [-1, -1, 1.4]
      ] as const) {
        const a = x + dx;
        const b = y + dy;
        if (a < 0 || b < 0 || a >= l.w || b >= l.h) continue;
        const pass = (qx: number, qy: number): boolean => {
          const t = l.tiles[qy * l.w + qx];
          return t !== T.ground && t !== T.brick && !closed(qx, qy);
        };
        if (!pass(a, b)) continue;
        if (dx && dy && (!pass(a, y) || !pass(x, b))) continue;
        const q = b * l.w + a;
        const n = d[p]! + c;
        if (n < d[q]! - 0.01) {
          d[q] = n;
          next.push(q);
        }
      }
    }
    front = next;
  }
  return d;
}

function key(w: World): string {
  const p = w.player;
  const f = w.flame;
  const thrown = f.state !== 'held';
  return [
    Math.round(p.x / 5),
    Math.round(p.y / 5),
    Math.round(p.vx),
    Math.round(p.vy / 1.4),
    p.grounded ? 1 : 0,
    p.wax,
    f.state,
    f.charged ? 1 : 0,
    thrown ? Math.round(f.x / 12) : 0,
    thrown ? Math.round(f.y / 12) : 0,
    p.coyote > 0 ? 1 : 0,
    // Moving parts: the same place at another time can matter.
    Math.floor(w.tick / 40) % 8
  ].join();
}

export interface Leg {
  world: World;
  keys: number[];
  explored: number;
}

/** Plays from `from` until `done` holds, steered by the distance map. */
export function search(
  from: World,
  dist: Float32Array,
  done: (w: World) => boolean,
  limit: number
): Leg | null {
  const l = from.level;
  const h = (w: World): number => {
    const p = w.player;
    const x = Math.max(0, Math.min(l.w - 1, Math.floor(p.cx / TILE)));
    const y = Math.max(0, Math.min(l.h - 1, Math.floor(p.cy / TILE)));
    const v = dist[y * l.w + x]!;
    return v > 1e5 ? 400 : v;
  };
  const start = from.clone();
  start.silent = true;
  const outs = start.outs;
  const seen = new Set<string>();
  const heap = new Heap();
  heap.push({ w: start, parent: null, keys: 0, ticks: 0, g: 0, f: h(start) });
  let explored = 0;
  let near: Node | null = null;
  let nearest = Infinity;
  while (heap.size && explored < limit) {
    const n = heap.pop();
    explored++;
    const s = n.w.flame.state;
    for (const [k, ticks] of MOVES) {
      if (k & F && s !== 'held' && s !== 'hover' && s !== 'fly') continue;
      if (k & F && s !== 'held' && k !== F && k !== (F | D)) continue;
      if (k & F && s === 'held' && !n.w.flame.charged) continue;
      const w = n.w.clone();
      let t = 0;
      let ok = false;
      // Release first, so that a repeated button counts as a new press.
      if (k & (F | J) && n.keys & k & (F | J) && !(k & J && k === n.keys)) {
        w.step(k & ~(F | J));
        t++;
      }
      const lead = t;
      for (let i = 0; i < ticks; i++) {
        w.step(k);
        t++;
        if (done(w)) {
          ok = true;
          break;
        }
        if (w.outTimer > 0) break;
      }
      const child: Node = {
        w,
        parent: n,
        keys: k,
        ticks: t - lead,
        g: n.g + t,
        f: 0
      };
      (child as Node & { lead?: number }).lead = lead;
      if (ok) {
        const keys: number[] = [];
        for (let c: Node | null = child; c?.parent; c = c.parent) {
          const pre = (c as Node & { lead?: number }).lead ?? 0;
          keys.unshift(
            ...Array<number>(pre).fill(c.keys & ~(F | J)),
            ...Array<number>(c.ticks).fill(c.keys)
          );
        }
        return { world: w, keys, explored };
      }
      if (w.outs > outs || w.outTimer > 0) continue;
      const id = key(w);
      if (seen.has(id)) continue;
      seen.add(id);
      const far = h(w);
      if (far < nearest) {
        nearest = far;
        near = child;
      }
      child.f =
        far * 9 + child.g * 0.55 + (from.player.wax - w.player.wax) * 40;
      heap.push(child);
    }
  }
  stuckAt = near
    ? `${((near as Node).w.player.x / TILE).toFixed(1)},${((near as Node).w.player.y / TILE).toFixed(1)}`
    : 'start';
  return null;
}
/** Where the last failed search came closest to its goal. */
export let stuckAt = '';

interface Goal {
  name: string;
  x: number;
  y: number;
  done: (w: World) => boolean;
  safe: boolean;
}

/** Lamps, gates and the beacon in the order the route passes them. */
export function goals(l: LevelData): Goal[] {
  const find = (t: string) =>
    l.entities.map((e, i) => ({ e, i })).filter(({ e }) => e.type === t);
  const b = find('Beacon')[0]!.e;
  const none = (): boolean => false;
  const all = distances(
    l,
    Math.floor((b.x + 16) / TILE),
    Math.floor((b.y + 40) / TILE),
    none
  );
  const at = (e: {
    x: number;
    y: number;
    w: number;
    h: number;
  }): [number, number] => [
    Math.floor((e.x + e.w / 2) / TILE),
    Math.floor((e.y + e.h - 4) / TILE)
  ];
  const list: (Goal & { far: number })[] = [];
  for (const type of ['Lamp', 'Brazier'])
    for (const { e, i } of find(type)) {
      const [x, y] = at(e);
      list.push({
        name: type,
        x,
        y,
        far: all[y * l.w + x]!,
        done: w =>
          w.entities.some(
            q => q.id === i && (q as unknown as { lit: boolean }).lit
          ),
        // Lighting something while falling into thorns does not count.
        safe: true
      });
    }
  list.sort((p, q) => q.far - p.far);
  const [x, y] = at(b);
  return [...list, { name: 'Beacon', x, y, done: w => w.won, safe: false }];
}

export function closedGates(w: World): (x: number, y: number) => boolean {
  const gates = w.entities.filter(
    e => e.type === 'Gate' && !(e as unknown as { open: boolean }).open
  );
  return (x, y) =>
    gates.some(
      g =>
        x * TILE + 8 > g.x &&
        x * TILE + 8 < g.x + g.w &&
        y * TILE + 8 > g.y &&
        y * TILE + 8 < g.y + g.h
    );
}

/** Scripted play against the boss: dodge, wait until it sticks, leap. */
export function fight(from: World, maxTicks: number): Leg | null {
  const w = from.clone();
  w.silent = true;
  const keys: number[] = [];
  let last = 0;
  let steps = 0;
  const act = (k: number): void => {
    w.step(k);
    keys.push(k);
    last = k;
  };
  // Short look ahead with random plans; keep the plan that ends best.
  let seed = 7;
  const rand = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const score = (s: World): number => {
    const b = s.entities.find((e): e is Boss => e instanceof Boss)!;
    if (s.outs > w.outs || s.outTimer > 0) return -1e6;
    const p = s.player;
    const dx = Math.abs(p.cx - b.cx);
    let v = -(b.hp * 4000) + p.wax * 1500 - s.tick;
    if (b.state === 'dead' || b.state === 'dying') v += 9000;
    if (s.flame.state === 'held' && s.flame.charged) v += 60;
    const want = b.state === 'stuck' && b.combo === 0 ? 60 : 95;
    v -= Math.abs(dx - want) * 1.2;
    v -= Math.max(0, b.floor - p.y - 40) * 0.5;
    v -= Math.max(0, 60 - (p.cx - b.left)) + Math.max(0, 60 - (b.right - p.cx));
    return v;
  };
  while (steps < maxTicks) {
    const b = w.entities.find((e): e is Boss => e instanceof Boss);
    if (!b || b.state === 'dead') return { world: w, keys, explored: steps };
    let best: [number, number][] = [[0, 6]];
    let top = -Infinity;
    for (let n = 0; n < 90; n++) {
      const s = w.clone();
      const plan: [number, number][] = [];
      let t = 0;
      while (t < 66) {
        const m = MOVES[Math.floor(rand() * MOVES.length)]!;
        plan.push(m);
        for (let i = 0; i < m[1]; i++) s.step(m[0]);
        t += m[1];
        if (m[0] & F) {
          s.step(0);
          plan.push([0, 1]);
          t++;
        }
        if (s.outTimer > 0) break;
      }
      const v = score(s);
      if (v > top) {
        top = v;
        best = plan;
      }
    }
    // Replan often: only the first moves are played.
    let t = 0;
    for (const [k, n] of best) {
      for (let i = 0; i < n; i++) act(k);
      t += n;
      if (t >= 12) break;
    }
    steps += t;
    if (w.outs > from.outs) return null;
  }
  void last;
  void FLAME;
  return null;
}
