import { describe, expect, it } from 'vitest';
import { Light } from '../src/sim/entities.ts';
import { KEY } from '../src/sim/types.ts';
import { World } from '../src/sim/world.ts';
import { level } from './level.ts';

const { left, right, up, down, jump, flame } = KEY;
const run = (w: World, keys: number, ticks = 1): World => {
  for (let i = 0; i < ticks; i++) w.step(keys);
  return w;
};
const until = (w: World, keys: number, done: () => boolean): number => {
  for (let i = 0; i < 600; i++) {
    if (done()) return i;
    w.step(keys);
  }
  throw new Error('never happened');
};
const flat = (floor = '####################'): World =>
  run(
    new World(
      level([
        '....................',
        '....................',
        '....................',
        '....................',
        '....................',
        '..P.................',
        floor
      ])
    ),
    0,
    10
  );

describe('running and jumping', () => {
  it('jumps higher the longer the button is held', () => {
    const top = (held: number): number => {
      const w = flat();
      let y = w.player.y;
      const from = y;
      for (let i = 0; i < 80; i++) {
        w.step(i < held ? jump : 0);
        y = Math.min(y, w.player.y);
      }
      return from - y;
    };
    expect(top(3)).toBeLessThan(28);
    expect(top(30)).toBeGreaterThan(48);
  });

  it('still jumps just after running off an edge', () => {
    const w = flat('######..............');
    until(w, right, () => !w.player.grounded);
    run(w, right, 3);
    w.step(right | jump);
    expect(w.player.vy).toBeLessThan(-4);
  });

  it('remembers a jump pressed just before landing', () => {
    const w = flat();
    run(w, jump, 2);
    until(w, 0, () => w.player.vy > 2.5 && w.player.y > 5 * 16 - 8);
    w.step(jump);
    expect(w.player.grounded).toBe(false);
    run(w, jump, 6);
    expect(w.player.vy).toBeLessThan(-2);
  });

  it('goes up through ledges and down again on request', () => {
    const w = run(
      new World(
        level([
          '......',
          '......',
          '......',
          '......',
          '.===..',
          '......',
          '..P...',
          '######'
        ])
      ),
      0,
      5
    );
    run(w, jump, 20);
    run(w, 0, 40);
    expect(w.player.grounded).toBe(true);
    expect(w.player.y + w.player.h).toBe(4 * 16);
    run(w, down | jump, 4);
    until(w, 0, () => w.player.grounded);
    expect(w.player.y + w.player.h).toBe(7 * 16);
  });
});

describe('the flame', () => {
  it('flies ahead and pulls the player along on the second press', () => {
    const w = flat();
    const x = w.player.x;
    w.step(flame);
    expect(w.flame.state).toBe('fly');
    until(w, 0, () => w.flame.state === 'hover');
    w.step(flame);
    until(w, 0, () => w.flame.state === 'held');
    expect(w.player.x - x).toBeGreaterThan(90);
  });

  it('comes back without a leap on down and flame', () => {
    const w = flat();
    const x = w.player.x;
    w.step(flame);
    run(w, 0, 20);
    w.step(down | flame);
    until(w, 0, () => w.flame.state === 'held');
    expect(w.player.x).toBe(x);
  });

  it('can be thrown once in the air, then needs ground again', () => {
    const w = flat();
    run(w, jump, 8);
    w.step(jump | up | flame);
    run(w, jump, 6);
    w.step(jump | flame);
    until(w, 0, () => w.flame.state === 'held');
    w.step(up | flame);
    expect(w.flame.state).toBe('held');
    until(w, 0, () => w.player.grounded);
    run(w, 0, 2);
    w.step(up | flame);
    expect(w.flame.state).toBe('fly');
  });

  it('leaps the right way even when the flame hangs close by', () => {
    const w = flat();
    w.step(right | flame);
    until(w, 0, () => w.flame.state === 'hover');
    w.step(flame);
    until(w, 0, () => w.flame.state === 'held');
    until(w, 0, () => w.player.grounded);
    // So close on the left that the leap is over at once.
    Object.assign(w.flame, {
      state: 'hover',
      x: w.player.cx - 6,
      y: w.player.cy
    });
    w.step(flame);
    expect(w.player.leaping).toBe(false);
    expect(w.player.vx).toBeLessThan(-2);
  });

  it('stops at walls, however thin', () => {
    const w = run(
      new World(level(['....#.....', '.P..#.....', '##########'])),
      0,
      5
    );
    w.step(right | flame);
    until(w, 0, () => w.flame.state === 'hover');
    expect(w.flame.x).toBeGreaterThan(4 * 16 - 8);
    expect(w.flame.x).toBeLessThanOrEqual(4 * 16);
    run(w, 0, 60);
    expect(w.flame.x).toBeLessThanOrEqual(4 * 16);
  });

  it('comes back by itself after a while', () => {
    const w = flat();
    w.step(right | flame);
    until(w, 0, () => w.flame.state === 'hover');
    const waited = until(w, 0, () => w.flame.state === 'return');
    expect(waited).toBe(250);
    until(w, 0, () => w.flame.state === 'held');
    expect(w.player.leaping).toBe(false);
  });
});

describe('light and dark', () => {
  const crossing = (tile: string): World =>
    run(
      new World(
        level([
          '................',
          '................',
          '.P..............',
          `###${tile.repeat(10)}###`,
          '................',
          '................'
        ])
      ),
      0,
      5
    );

  it('glimmer carries only in the light', () => {
    const w = crossing('*');
    run(w, right, 45);
    expect(w.player.grounded).toBe(true);
    run(w, 0, 20);
    w.step(left | flame);
    run(w, 0, 40);
    expect(w.player.y).toBeGreaterThan(3 * 16);
  });

  it('ink stones carry only in the dark', () => {
    const w = crossing('&');
    run(w, right, 45);
    expect(w.player.y).toBeGreaterThan(3 * 16);
  });
});

describe('creatures', () => {
  const meet = (c: string): World =>
    new World(
      level([
        '............',
        '............',
        '............',
        '............',
        `..P......${c}..`,
        '############'
      ])
    );

  it('a snuffler costs wax on touch and disappears when jumped on', () => {
    const w = meet('E');
    until(w, 0, () => w.hits > 0);
    expect(w.player.wax).toBe(2);

    const v = meet('E');
    const e = v.entities.find(q => q.type === 'Snuffler')!;
    v.player.x = e.x;
    v.player.y = e.y - 40;
    until(v, 0, () => e.gone);
    expect(v.player.wax).toBe(3);
    expect(v.player.vy).toBeLessThan(0);
  });

  it('a snuffler hides from the thrown flame and its cap is a spring', () => {
    const w = meet('E');
    w.step(right | flame);
    run(w, 0, 20);
    const e = w.entities.find(q => q.type === 'Snuffler')!;
    expect((e as unknown as { hidden: number }).hidden).toBeGreaterThan(0);
    w.player.x = e.x;
    w.player.y = e.y - 40;
    until(w, 0, () => w.player.vy < -6);
    expect(e.gone).toBe(false);
  });

  it('a shade stays outside the light', () => {
    const w = meet('S');
    run(w, 0, 300);
    expect(w.player.wax).toBe(3);
    w.step(up | flame);
    until(w, 0, () => w.hits > 0);
  });
});

describe('damage and healing', () => {
  const wet = (): World =>
    new World(
      level(
        ['...D......', '..........', '..........', '...P......', '##########'],
        {
          D: { period: 1 }
        }
      )
    );

  it('drops cost wax, and a moment of safety follows every hit', () => {
    const w = wet();
    until(w, 0, () => w.hits === 1);
    expect(w.player.wax).toBe(2);
    expect(w.player.invulnerable).toBe(90);
    w.player.x = 3 * 16 + 3;
    w.hurt(0, 1);
    expect(w.player.wax).toBe(2);
    until(w, 0, () => w.player.invulnerable === 0);
    w.hurt(0, 1);
    expect(w.player.wax).toBe(1);
  });

  it('wax heals one piece and stays when nothing is missing', () => {
    const w = new World(level(['..........', '.P..x.....', '##########']));
    run(w, right, 60);
    expect(w.entities.some(e => e.type === 'Wax' && !e.gone)).toBe(true);
    w.player.wax = 1;
    run(w, left, 60);
    expect(w.player.wax).toBe(2);
    expect(w.entities.some(e => e.type === 'Wax' && !e.gone)).toBe(false);
  });

  it('switching the easier rules on and off heals nothing', () => {
    for (const wax of [1, 2, 3]) {
      const w = flat();
      w.player.wax = wax;
      w.setAssist(true);
      expect(w.player.wax).toBe(wax + 2);
      w.setAssist(false);
      expect(w.player.wax).toBe(wax);
    }
    const w = new World(flat().level, true);
    w.player.wax = 1;
    w.setAssist(false);
    expect(w.player.wax).toBe(1);
    w.setAssist(true);
    expect(w.player.wax).toBe(1);
  });

  it('a lift carries Docht along', () => {
    const w = new World(
      level(
        [
          '..........',
          '..........',
          '..........',
          '...P......',
          '...M......',
          '..........',
          '##########'
        ],
        { M: { dx: 3, dy: -2, period: 4 } }
      )
    );
    const m = w.entities.find(e => e.type === 'Mover')!;
    until(w, 0, () => w.player.ride >= 0);
    const [x, y] = [w.player.x - m.x, w.player.y - m.y];
    const from = m.x;
    run(w, 0, 100);
    expect(m.x - from).toBeGreaterThan(30);
    expect(w.player.x - m.x).toBeCloseTo(x);
    expect(w.player.y - m.y).toBeCloseTo(y);
  });
});

describe('lamps, gates and going out', () => {
  it('restarts at the last lamp and keeps lamps lit', () => {
    const w = new World(
      level([
        '..............',
        '..............',
        'P...L.........',
        '##########^^##',
        '##############'
      ])
    );
    const lamp = w.entities.find(e => e.type === 'Lamp') as Light;
    until(w, right, () => lamp.lit);
    w.player.wax = 1;
    until(w, right, () => w.outs === 1);
    until(w, 0, () => w.outTimer === 0);
    expect(Math.abs(w.player.cx - lamp.cx)).toBeLessThan(2);
    expect(w.player.wax).toBe(3);
    expect((w.entities.find(e => e.type === 'Lamp') as Light).lit).toBe(true);
  });

  it('puts Docht back beside thorns, never into them', () => {
    const w = new World(
      level([
        '..............',
        'P.............',
        '######^^######',
        '%%%%%%%%%%%%%%'
      ])
    );
    until(w, right, () => w.hits === 1);
    run(w, 0, 200);
    expect(w.hits).toBe(1);
  });

  it('opens a gate once all its braziers burn', () => {
    const w = new World(
      level(
        [
          '..............',
          '..............',
          '.P..b..b..G...',
          '##############'
        ],
        { b: { group: 1 }, G: { group: 1 } }
      )
    );
    const gate = w.entities.find(e => e.type === 'Gate') as unknown as {
      open: boolean;
    };
    run(w, right, 25);
    expect(gate.open).toBe(false);
    until(w, right, () => gate.open);
    until(w, right, () => w.player.x > 11 * 16);
  });
});

describe('the simulation', () => {
  it('gives the same result for the same input', () => {
    const w = flat();
    const c = w.clone();
    const keys = [right, right | jump, right | flame, 0, flame, left, 0];
    for (const k of keys) {
      run(w, k, 9);
      run(c, k, 9);
    }
    expect([c.player, c.flame]).toEqual([w.player, w.flame]);
  });

  it('easier rules give more wax and free throws in the air', () => {
    const w = new World(flat().level, true);
    expect(w.player.wax).toBe(5);
    w.flame.charged = false;
    w.step(up | flame);
    expect(w.flame.state).toBe('fly');
  });
});
