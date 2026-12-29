import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readProject } from '../src/levels/ldtk.ts';
import { BOSS_HP } from '../src/sim/boss.ts';
import { type Light, Wave } from '../src/sim/entities.ts';
import { KEY } from '../src/sim/types.ts';
import { World } from '../src/sim/world.ts';

const stages = readProject(
  readFileSync(new URL('../assets/levels/world.ldtk', import.meta.url), 'utf8')
);

const run = (w: World, keys: number, done: () => boolean, max = 900): void => {
  for (let i = 0; i < max; i++) {
    if (done()) return;
    w.step(keys);
  }
  throw new Error('never happened');
};
/** The last stage with the boss awake. */
const fight = (): World => {
  const w = new World(stages.at(-1)!);
  run(w, KEY.right, () => w.boss!.fighting);
  return w;
};
/** Leaps through the stuck bell, the way a player does. */
const hit = (w: World): void => {
  const b = w.boss!;
  const p = w.player;
  const hp = b.hp;
  b.state = 'stuck';
  b.timer = 100;
  b.y = b.floor - b.h;
  p.x = b.x - 30;
  p.y = b.floor - p.h;
  p.vx = p.vy = p.stunned = 0;
  p.face = 1;
  w.flame.state = 'held';
  w.flame.charged = true;
  w.step(0);
  w.step(KEY.right | KEY.flame);
  for (let i = 0; i < 12; i++) w.step(0);
  w.step(KEY.flame);
  run(w, 0, () => b.hp < hp, 40);
};
const waves = (w: World) => w.entities.filter(e => e.type === 'Wave');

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

describe('after the last hit', () => {
  const beaten = (): World => {
    const w = fight();
    w.boss!.hp = 1;
    // Waves of the last slam, on their way to where Docht will land.
    for (const [x, v] of [
      [-90, 1],
      [90, -1]
    ] as const)
      w.entities.push(new Wave(w.boss!.cx + x, w.boss!.floor, v));
    w.player.wax = 1;
    hit(w);
    return w;
  };

  it('nothing is left that could still hurt', () => {
    const w = beaten();
    expect(w.boss!.state).toBe('dying');
    expect(waves(w)).toHaveLength(0);
    for (let i = 0; i < 600; i++) w.step(0);
    expect(w.player.wax).toBe(1);
    expect(w.outs).toBe(0);
    expect(w.boss!.state).toBe('dead');
  });

  it('the beacon can be lit, but not before', () => {
    const w = fight();
    const beacon = w.entities.find(e => e.type === 'Beacon') as Light;
    const touch = (): void => {
      w.player.x = beacon.cx;
      w.player.y = beacon.y + beacon.h - w.player.h;
      w.player.invulnerable = 9;
      w.flame.state = 'held';
      w.step(0);
    };
    touch();
    expect(beacon.lit).toBe(false);
    const v = beaten();
    run(v, 0, () => !v.locked);
    const goal = v.entities.find(e => e.type === 'Beacon')!;
    run(v, v.player.cx < goal.cx ? KEY.right : KEY.left, () => v.won);
  });
});

it('hurts with its mouth and with its waves', () => {
  const w = fight();
  const b = w.boss!;
  b.state = 'slam';
  b.vy = 8;
  b.y = b.floor - b.h - 30;
  b.x = w.player.cx - b.w / 2;
  run(w, 0, () => w.hits === 1, 10);
  expect(w.player.wax).toBe(2);

  const v = fight();
  v.boss!.hp = 4;
  v.boss!.state = 'slam';
  v.boss!.y = v.boss!.floor - v.boss!.h - 10;
  v.boss!.x = v.player.x + 60;
  run(v, 0, () => waves(v).length === 2, 20);
  run(v, 0, () => v.hits === 1, 60);
  expect(v.player.wax).toBe(2);
});

it('starts the fight over when Docht goes out', () => {
  const w = fight();
  hit(w);
  expect(w.boss!.hp).toBe(BOSS_HP - 1);
  w.player.wax = 1;
  w.player.invulnerable = 0;
  w.player.leaping = false;
  w.hurt(0, 1);
  expect(w.outTimer).toBeGreaterThan(0);
  run(w, 0, () => w.outTimer === 0);
  expect(w.boss!.state).toBe('sleep');
  expect(w.boss!.hp).toBe(BOSS_HP);
  expect(w.locked).toBe(true);
  expect(w.player.wax).toBe(3);
});
