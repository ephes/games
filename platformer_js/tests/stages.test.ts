import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { trMaybe } from '../src/core/i18n.ts';
import { packRoute, unpackRoute } from '../src/core/route.ts';
import { readProject } from '../src/levels/ldtk.ts';
import routes from '../src/levels/routes.json';
import { KEY } from '../src/sim/types.ts';
import { World } from '../src/sim/world.ts';

const json = readFileSync(
  new URL('../assets/levels/world.ldtk', import.meta.url),
  'utf8'
);
const stages = readProject(json);
const solved = routes as Record<string, { route: string; fireflies: string[] }>;

const play = (stage: (typeof stages)[number], route: string): World => {
  const w = new World(stage);
  w.silent = true;
  for (const k of unpackRoute(route)) w.step(k);
  return w;
};

describe.each(stages.map(s => [s.id, s] as const))('stage %s', (id, stage) => {
  it('can be finished without going out (run "npm run levels:solve" after edits)', () => {
    const w = play(stage, solved[id]!.route);
    expect(w.won).toBe(true);
    expect(w.outs).toBe(0);
  });

  it('lets every firefly be reached', () => {
    const count = stage.entities.filter(e => e.type === 'Firefly').length;
    const found = solved[id]!.fireflies.map(r => play(stage, r));
    expect(found.every(w => w.outs === 0)).toBe(true);
    expect(found.reduce((bits, w) => bits | w.fireflies, 0)).toBe(
      (1 << count) - 1
    );
  });

  it('has a name, an introduction and a text for every hint', () => {
    expect(trMaybe(`name.${id}`)).not.toBe('');
    expect(trMaybe(`intro.${id}`)).not.toBe('');
    for (const e of stage.entities)
      if (e.type === 'Hint')
        expect(trMaybe(`hint.${String(e.props['key'])}`)).not.toBe('');
  });
});

it('the boss locks its arena until it is beaten', () => {
  const w = new World(stages.at(-1)!);
  const b = w.boss!;
  for (let i = 0; i < 600 && !b.active; i++) w.step(KEY.right);
  expect(b.fighting).toBe(true);
  for (let i = 0; i < 120; i++) w.step(KEY.left);
  expect(w.player.x).toBe(b.left);
});

it('no flame stays behind when the arena closes', () => {
  // Thrown up just before the boss wakes, then leapt to from inside.
  for (const wait of [0, 5, 20, 40]) {
    const w = new World(stages.at(-1)!);
    const b = w.boss!;
    while (w.player.x < b.left - 60 + wait && w.tick < 600) w.step(KEY.right);
    w.step(KEY.up | KEY.left | KEY.flame);
    while (!b.active && w.tick < 900) w.step(KEY.right);
    expect(b.fighting).toBe(true);
    for (let i = 0; i < 40; i++) w.step(i % 9 ? 0 : KEY.flame);
    for (let i = 0; i < 120 && w.flame.state !== 'held'; i++) w.step(0);
    expect(w.player.leaping).toBe(false);
    expect(w.player.x).toBeGreaterThanOrEqual(b.left);
  }
});

it('in its last phase the boss slams twice and then rests longer', () => {
  const w = new World(stages.at(-1)!);
  const b = w.boss!;
  for (let i = 0; i < 600 && !b.active; i++) w.step(KEY.right);
  b.hp = 2;
  b.combo = 1;
  const rests: number[] = [];
  let before = b.state;
  for (let i = 0; i < 1500 && rests.length < 4; i++) {
    w.player.invulnerable = 60;
    w.step(0);
    if (b.state === 'stuck' && before !== 'stuck') rests.push(b.timer);
    before = b.state;
  }
  expect(rests).toEqual([26, 105, 26, 105]);
});

describe('the LDtk loader', () => {
  const broken = (change: (p: any) => void): (() => unknown) => {
    const p = JSON.parse(json);
    change(p);
    return () => readProject(JSON.stringify(p));
  };
  it('says which level is wrong and why', () => {
    expect(broken(p => (p.levels = []))).toThrow('no levels');
    expect(broken(p => (p.levels[1].layerInstances = null))).toThrow(
      'Level Woods: no layers'
    );
    expect(
      broken(p =>
        p.levels[0].layerInstances.forEach((l: any) => l.intGridCsv.pop())
      )
    ).toThrow('wrong number of cells');
    expect(
      broken(p => (p.levels[0].fieldInstances[0].__value = 'moon'))
    ).toThrow('unknown theme "moon"');
    expect(
      broken(p => {
        for (const l of p.levels[0].layerInstances)
          l.entityInstances = l.entityInstances.filter(
            (e: any) => e.__identifier !== 'Start'
          );
      })
    ).toThrow('exactly one Start');
  });
});

it('recordings survive packing', () => {
  const keys = [0, 0, 2, 2, 2, 34, 18, 18, 0];
  expect(unpackRoute(packRoute(keys))).toEqual(keys);
});
