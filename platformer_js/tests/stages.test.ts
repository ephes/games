import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { trMaybe } from '../src/core/i18n.ts';
import { packRoute, unpackRoute } from '../src/core/route.ts';
import { readProject } from '../src/levels/ldtk.ts';
import routes from '../src/levels/routes.json';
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
