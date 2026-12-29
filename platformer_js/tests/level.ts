import type { EntityData, EntityType, LevelData } from '../src/sim/types.ts';

const TILES = '.#%=^*&~';
const THINGS: Record<string, [EntityType, number, number]> = {
  P: ['Start', 16, 32],
  L: ['Lamp', 16, 32],
  B: ['Beacon', 32, 64],
  b: ['Brazier', 16, 16],
  G: ['Gate', 16, 48],
  s: ['Spark', 6, 6],
  w: ['Lily', 14, 14],
  E: ['Snuffler', 14, 14],
  m: ['Moth', 12, 10],
  S: ['Shade', 16, 18],
  M: ['Mover', 48, 8],
  D: ['Dripper', 16, 8],
  x: ['Wax', 10, 10]
};

/** Small test stages: one character per tile, things stand on its floor. */
export function level(
  rows: string[],
  props: Record<string, EntityData['props']> = {}
): LevelData {
  const w = rows[0]!.length;
  const tiles = new Uint8Array(w * rows.length);
  const entities: EntityData[] = [];
  rows.forEach((row, y) => {
    if (row.length !== w) throw new Error(`Row ${y} has another length`);
    [...row].forEach((c, x) => {
      const t = TILES.indexOf(c);
      if (t >= 0) {
        tiles[y * w + x] = t;
        return;
      }
      const [type, ew, eh] = THINGS[c]!;
      entities.push({
        type,
        x: x * 16 + 8 - ew / 2,
        y: (y + 1) * 16 - eh,
        w: ew,
        h: eh,
        props: props[c] ?? {}
      });
    });
  });
  return { id: 'Test', theme: 'dusk', w, h: rows.length, tiles, entities };
}
