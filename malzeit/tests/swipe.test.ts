import { describe, expect, it } from 'vitest';
import { stroke } from '../src/core/ui.ts';

/** Slides a finger from point to point in steps of `step` pixels. */
function slide(points: [number, number][], step = 7): (string | undefined)[] {
  const path = stroke(...points[0]!);
  const moves: (string | undefined)[] = [];
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1]!;
    const [bx, by] = points[i]!;
    const n = Math.ceil(Math.hypot(bx - ax, by - ay) / step);
    for (let k = 1; k <= n; k++)
      moves.push(path(ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n));
  }
  return moves.filter(Boolean);
}

describe('a swipe', () => {
  it('is one move, however long it is and however fast', () => {
    for (const length of [30, 60, 100, 160, 300])
      for (const step of [3, 20, 90])
        expect(
          slide(
            [
              [200, 300],
              [200 + length, 300]
            ],
            step
          ),
          `${length} px in steps of ${step}`
        ).toEqual(['right']);
  });

  it('needs a certain length', () => {
    expect(
      slide([
        [0, 0],
        [20, 5]
      ])
    ).toEqual([]);
  });

  it('can turn without lifting the finger', () => {
    expect(
      slide([
        [100, 100],
        [220, 100],
        [220, 20],
        [150, 20],
        [220, 20]
      ])
    ).toEqual(['right', 'up', 'left', 'right']);
  });

  it('forgives a shaky line', () => {
    expect(
      slide([
        [100, 100],
        [150, 112],
        [200, 96],
        [260, 110]
      ])
    ).toEqual(['right']);
  });
});
