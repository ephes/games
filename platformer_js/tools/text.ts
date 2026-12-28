import type { EntityData, LevelData, Theme } from '../src/sim/types.ts';
import { ENTITIES, TERRAIN } from './schema.ts';

/**
 * Text form of a stage: blocks of characters joined left to right (or top to
 * bottom with `stack: v`). A block starts with `--- title`. Lines starting with `@` set fields of the next
 * entity with that character, in reading order within the block. Size and
 * offsets: `cw` and `ch` in tiles, `ox` and `oy` in pixels.
 */
export function parseText(text: string): LevelData {
  const [head, ...blocks] = text.split(/^(?=---)/m);
  const meta: Record<string, string> = {};
  for (const line of head!.split('\n')) {
    const m = /^(\w+):\s*(.*)$/.exec(line);
    if (m) meta[m[1]!] = m[2]!;
  }
  const vertical = meta['stack'] === 'v';
  const fill = meta['fill'] ?? '.';
  const parsed = blocks.map(b => {
    const [title = '', ...rest] = b.split('\n');
    const lines = rest.filter(l => l.trim().length);
    // `lift=3` repeats the last row, which raises the block.
    const lift = Number(/lift=(\d+)/.exec(title)?.[1] ?? 0);
    const rows = lines.filter(l => !l.startsWith('@'));
    const params = lines
      .filter(l => l.startsWith('@'))
      .map(l => l.slice(1).trim().split(/\s+/));
    rows.push(...Array<string>(lift).fill(rows.at(-1)!));
    const w = Math.max(...rows.map(r => r.length));
    return { rows: rows.map(r => r.padEnd(w, '.')), params, w };
  });
  const H = vertical
    ? parsed.reduce((n, b) => n + b.rows.length, 0)
    : Number(meta['height'] ?? Math.max(...parsed.map(b => b.rows.length)));
  const W = vertical
    ? Math.max(...parsed.map(b => b.w))
    : parsed.reduce((n, b) => n + b.w, 0);
  const tiles = new Uint8Array(W * H);
  const fillValue = TERRAIN.find(t => t.char === fill)?.value ?? 0;
  tiles.fill(fillValue);
  const entities: EntityData[] = [];
  let ox = 0;
  let oy = 0;
  for (const b of parsed) {
    if (b.rows.length > H)
      throw new Error(`${meta['id']}: block higher than ${H}`);
    const y0 = vertical ? oy : H - b.rows.length;
    const used = new Map<string, number>();
    b.rows.forEach((row, ry) => {
      [...row].forEach((c, rx) => {
        const tx = ox + rx;
        const ty = y0 + ry;
        const t = TERRAIN.find(i => i.char === c);
        tiles[ty * W + tx] = t?.value ?? 0;
        if (t || c === '.' || c === ' ') return;
        const spec = ENTITIES.find(e => e.char === c);
        if (!spec) throw new Error(`${meta['id']}: unknown character "${c}"`);
        const n = used.get(c) ?? 0;
        used.set(c, n + 1);
        const own = b.params.filter(p => p[0] === c)[n]?.slice(1) ?? [];
        const e: EntityData = {
          type: spec.type as EntityData['type'],
          x: tx * 16 + spec.dx,
          y: ty * 16 + spec.dy,
          w: spec.w,
          h: spec.h,
          props: Object.fromEntries(spec.fields.map(f => [f.name, f.value]))
        };
        for (const p of own) {
          const [k, v] = p.split('=') as [string, string];
          if (k === 'cw') e.w = Number(v) * 16;
          else if (k === 'ch') e.h = Number(v) * 16;
          else if (k === 'ox') e.x += Number(v);
          else if (k === 'oy') e.y += Number(v);
          else if (k in e.props)
            e.props[k] = typeof e.props[k] === 'number' ? Number(v) : v;
          else throw new Error(`${meta['id']}: ${spec.type} has no field ${k}`);
        }
        entities.push(e);
      });
    });
    for (const [c, n] of used)
      if (b.params.filter(p => p[0] === c).length > n)
        throw new Error(`${meta['id']}: too many @ lines for ${c}`);
    if (vertical) oy += b.rows.length;
    else ox += b.w;
  }
  return {
    id: meta['id']!,
    theme: meta['theme'] as Theme,
    w: W,
    h: H,
    tiles,
    entities
  };
}

/** Readable dump of a stage, `width` columns per block. */
export function dump(l: LevelData, width = 80): string {
  const rows: string[][] = [];
  for (let y = 0; y < l.h; y++) {
    rows.push(
      Array.from(
        { length: l.w },
        (_, x) =>
          TERRAIN.find(t => t.value === l.tiles[y * l.w + x])?.char ?? '.'
      )
    );
  }
  for (const e of l.entities) {
    const spec = ENTITIES.find(s => s.type === e.type)!;
    const tx = Math.floor((e.x - spec.dx) / 16);
    const ty = Math.floor((e.y - spec.dy) / 16);
    if (rows[ty]?.[tx] !== undefined) rows[ty]![tx] = spec.char;
  }
  let out = '';
  for (let x = 0; x < l.w; x += width) {
    out += `--- column ${x}\n`;
    rows.forEach(
      (r, y) =>
        (out += `${String(y).padStart(3)} ${r.slice(x, x + width).join('')}\n`)
    );
  }
  return out;
}
