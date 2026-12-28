import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  Worker,
  isMainThread,
  parentPort,
  workerData
} from 'node:worker_threads';
import { packRoute } from '../src/core/route.ts';
import { readProject } from '../src/levels/ldtk.ts';
import type { LevelData } from '../src/sim/types.ts';
import { World } from '../src/sim/world.ts';
import {
  closedGates,
  distances,
  fight,
  goals,
  search,
  stuckAt
} from './solver.ts';

/**
 * node tools/solve.ts [stage ...]
 * Solves the given stages (default: all) and stores the routes that the tests
 * replay. Every stage runs in its own thread.
 */
const root = join(import.meta.dirname, '..');
const stages = readProject(
  readFileSync(join(root, 'assets/levels/world.ldtk'), 'utf8')
);
const file = join(root, 'src/levels/routes.json');

/** The way through, and for every firefly a way that collects it. */
interface Solution {
  route: string;
  fireflies: string[];
}

function solve(l: LevelData, log: (s: string) => void): Solution | null {
  let w = new World(l);
  w.silent = true;
  const keys: number[] = [];
  /** States at which the player stands safely, for the detours. */
  const stops = [{ w, at: 0 }];
  const left = goals(l);
  while (left.length) {
    // A brazier behind the next lamp may already burn.
    const g = left.shift()!;
    if (g.done(w)) continue;
    const boss = w.boss;
    if (g.name === 'Beacon' && boss && !boss.gone) {
      const near = distances(
        l,
        Math.floor((boss.x + 24) / 16),
        Math.floor(boss.floor / 16) - 1,
        closedGates(w)
      );
      const go = search(w, near, s => !!s.boss?.active, 60000);
      if (!go) return log('boss not reached'), null;
      keys.push(...go.keys);
      const f = fight(go.world, 60 * 240);
      if (!f) return log('boss not beaten'), null;
      log(`boss beaten after ${f.explored} ticks, wax ${f.world.player.wax}`);
      keys.push(...f.keys);
      w = f.world;
    }
    const t = Date.now();
    const leg = search(
      w,
      distances(l, g.x, g.y, closedGates(w)),
      v => g.done(v) && (!g.safe || v.player.grounded),
      60000
    );
    if (!leg) {
      log(
        `FAILED (closest ${stuckAt}): ${g.name} at ${g.x},${g.y} from ${(w.player.x / 16).toFixed(1)},${(w.player.y / 16).toFixed(1)}`
      );
      return null;
    }
    keys.push(...leg.keys);
    log(
      `${g.name} ${g.x},${g.y}: ${leg.keys.length} ticks, ${leg.explored} nodes, ${Date.now() - t} ms, wax ${leg.world.player.wax}`
    );
    w = leg.world;
    stops.push({ w, at: keys.length });
  }
  // Prove it on a fresh world.
  const check = new World(l);
  for (const k of keys) check.step(k);
  if (!check.won) return log('replay does not match'), null;
  log(
    `SOLVED in ${(keys.length / 60).toFixed(1)} s, went out ${check.outs} times`
  );
  const fireflies: string[] = [];
  for (const e of l.entities.filter(e => e.type === 'Firefly')) {
    const bit = 1 << Number(e.props['index']);
    const x = Math.floor((e.x + e.w / 2) / 16);
    const y = Math.floor((e.y + e.h / 2) / 16);
    const from = stops
      .filter(s => !s.w.won)
      .map(s => {
        const d = distances(l, x, y, closedGates(s.w));
        const p = s.w.player;
        return {
          ...s,
          d,
          far: d[Math.floor(p.cy / 16) * l.w + Math.floor(p.cx / 16)]!
        };
      })
      .sort((a, b) => a.far - b.far);
    let found = false;
    for (const s of from.slice(0, 3)) {
      const leg = search(
        s.w,
        s.d,
        v => !!(v.fireflies & bit) && v.player.grounded,
        20000
      );
      if (!leg) continue;
      log(
        `firefly at ${x},${y}: ${leg.keys.length} ticks, ${leg.explored} nodes, wax ${leg.world.player.wax}`
      );
      fireflies.push(packRoute([...keys.slice(0, s.at), ...leg.keys]));
      found = true;
      break;
    }
    if (!found)
      return log(`FAILED (closest ${stuckAt}): firefly ${x},${y}`), null;
  }
  return { route: packRoute(keys), fireflies };
}

if (isMainThread) {
  const only = process.argv.slice(2);
  const routes: Record<string, Solution> = existsSync(file)
    ? JSON.parse(readFileSync(file, 'utf8'))
    : {};
  for (const id of Object.keys(routes))
    if (!stages.some(s => s.id === id)) delete routes[id];
  const jobs = stages
    .filter(s => !only.length || only.includes(s.id))
    .map(
      s =>
        new Promise<void>(done => {
          const worker = new Worker(new URL(import.meta.url), {
            workerData: s.id
          });
          worker.on(
            'message',
            (m: { log?: string; route?: Solution | null }) => {
              if (m.log) console.log(`${s.id}: ${m.log}`);
              if (m.route) routes[s.id] = m.route;
              if (m.route === null) {
                delete routes[s.id];
                process.exitCode = 1;
              }
            }
          );
          worker.on('error', e => {
            console.error(s.id, e);
            process.exitCode = 1;
          });
          worker.on('exit', () => done());
        })
    );
  await Promise.all(jobs);
  const sorted = Object.fromEntries(
    stages.filter(s => routes[s.id]).map(s => [s.id, routes[s.id]])
  );
  writeFileSync(file, `${JSON.stringify(sorted, null, 2)}\n`);
} else {
  const l = stages.find(s => s.id === workerData)!;
  parentPort!.postMessage({
    route: solve(l, log => parentPort!.postMessage({ log }))
  });
}
