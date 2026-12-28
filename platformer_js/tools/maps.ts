import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { unpackRoute } from '../src/core/route.ts';
import { readProject } from '../src/levels/ldtk.ts';
import { T } from '../src/sim/types.ts';
import { World } from '../src/sim/world.ts';

/** Draws docs/levels.svg: every stage with the route that proves it. */
const root = join(import.meta.dirname, '..');
const read = (p: string): string => readFileSync(join(root, p), 'utf8');
const stages = readProject(read('assets/levels/world.ldtk'));
const routes = JSON.parse(read('src/levels/routes.json')) as Record<
  string,
  { route: string }
>;

const TILE: Record<number, string> = {
  [T.ground]: '#4a5a8c',
  [T.brick]: '#8c6a5a',
  [T.ledge]: '#b08a4a',
  [T.thorns]: '#d0416b',
  [T.glimmer]: '#5ad6ff',
  [T.shadow]: '#000',
  [T.ink]: '#5b2a86'
};
const THING: Record<string, string> = {
  Lamp: '#ffc65c',
  Beacon: '#ffe9a8',
  Brazier: '#ff8a3c',
  Gate: '#a0a8c8',
  Spark: '#ffd94a',
  Firefly: '#b8ff6a',
  Lily: '#ff6a4a',
  Wax: '#fff3d6',
  Snuffler: '#e08a2c',
  Moth: '#a58ad8',
  Shade: '#8a4ad8',
  Dripper: '#7a3ac0',
  Mover: '#c8a878',
  Boss: '#e8b04a'
};

const out: string[] = [];
let y = 10;
for (const s of stages) {
  out.push(
    `<g transform="translate(10 ${y + 24})"><text y="-8">${s.id}</text>`,
    `<rect width="${s.w * 4}" height="${s.h * 4}" fill="#15132e"/>`
  );
  for (let ty = 0; ty < s.h; ty++)
    for (let tx = 0; tx < s.w; ) {
      const t = s.tiles[ty * s.w + tx]!;
      let n = 1;
      while (tx + n < s.w && s.tiles[ty * s.w + tx + n] === t) n++;
      if (t)
        out.push(
          `<rect x="${tx * 4}" y="${ty * 4}" width="${n * 4}" height="4" fill="${TILE[t]}"/>`
        );
      tx += n;
    }
  for (const e of s.entities)
    if (THING[e.type])
      out.push(
        `<rect x="${e.x / 4}" y="${e.y / 4}" width="${e.w / 4}" height="${e.h / 4}" fill="${THING[e.type]}"/>`
      );
  const w = new World(s);
  w.silent = true;
  const path: string[] = [];
  unpackRoute(routes[s.id]!.route).forEach((k, i) => {
    w.step(k);
    if (i % 5 === 0)
      path.push(
        `${(w.player.cx / 4).toFixed(1)},${(w.player.cy / 4).toFixed(1)}`
      );
  });
  out.push(
    `<polyline points="${path.join(' ')}" fill="none" stroke="#fff" stroke-opacity=".7"/></g>`
  );
  y += s.h * 4 + 40;
}
const width = Math.max(...stages.map(s => s.w)) * 4 + 20;
writeFileSync(
  join(root, 'docs/levels.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${y}" font-family="sans-serif" font-size="14" fill="#fff"><rect width="100%" height="100%" fill="#0b0a1c"/>\n${out.join('\n')}\n</svg>\n`
);
console.log('docs/levels.svg');
