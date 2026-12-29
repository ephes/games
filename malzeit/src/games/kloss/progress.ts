import type { Mode } from './sim.ts';
import { type Skin, SKINS } from './skins.ts';

export interface Progress {
  peas: number;
  owned: string[];
  skin: string;
  best: Record<Mode, number>;
  mode: Mode;
}
const num = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;

/** The save may be damaged or from another version, so check everything. */
export function readProgress(d: Record<string, unknown>): Progress {
  const best = (d.best ?? {}) as Record<string, unknown>;
  const owned = Array.isArray(d.owned)
    ? SKINS.map(s => s.id).filter(id => (d.owned as unknown[]).includes(id))
    : [];
  if (!owned.includes(SKINS[0]!.id)) owned.unshift(SKINS[0]!.id);
  return {
    peas: num(d.peas),
    owned,
    skin: owned.includes(d.skin as string) ? (d.skin as string) : owned[0]!,
    best: { gemuetlich: num(best.gemuetlich), flott: num(best.flott) },
    mode: d.mode === 'flott' ? 'flott' : 'gemuetlich'
  };
}

/** Pays for a dumpling and puts it on; does nothing if that is not possible. */
export function buy(p: Progress, s: Skin): void {
  if (p.peas < s.price || p.owned.includes(s.id)) return;
  p.peas -= s.price;
  p.owned.push(s.id);
  p.skin = s.id;
}
