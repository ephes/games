import {
  type EntityData,
  type EntityType,
  type LevelData,
  THEMES,
  type Theme
} from '../sim/types.ts';

/** The part of the LDtk JSON format (1.5.3) this game reads. */
export interface LdtkField {
  __identifier: string;
  __value: unknown;
}
export interface LdtkEntity {
  __identifier: string;
  __pivot: number[];
  px: number[];
  width: number;
  height: number;
  fieldInstances: LdtkField[];
}
export interface LdtkLayer {
  __identifier: string;
  __cWid: number;
  __cHei: number;
  __gridSize: number;
  intGridCsv: number[];
  entityInstances: LdtkEntity[];
}
export interface LdtkLevel {
  identifier: string;
  worldX: number;
  worldY: number;
  fieldInstances: LdtkField[];
  layerInstances: LdtkLayer[] | null;
}
export interface LdtkProject {
  levels: LdtkLevel[];
}

const TYPES = new Set<string>([
  'Start',
  'Lamp',
  'Beacon',
  'Brazier',
  'Gate',
  'Spark',
  'Firefly',
  'Lily',
  'Wax',
  'Snuffler',
  'Moth',
  'Shade',
  'Dripper',
  'Mover',
  'Wind',
  'Hint',
  'Boss'
] satisfies EntityType[]);

function fields(list: LdtkField[]): EntityData['props'] {
  const out: EntityData['props'] = {};
  for (const f of list) {
    const v = f.__value;
    if (
      typeof v === 'number' ||
      typeof v === 'string' ||
      typeof v === 'boolean'
    )
      out[f.__identifier] = v;
  }
  return out;
}

function readLevel(l: LdtkLevel): LevelData {
  const fail = (why: string): never => {
    throw new Error(`Level ${l.identifier}: ${why}`);
  };
  if (!l.layerInstances)
    return fail('no layers. Turn off "Save levels separately" in LDtk.');
  const terrain = l.layerInstances.find(i => i.__identifier === 'Terrain');
  const things = l.layerInstances.find(i => i.__identifier === 'Entities');
  if (!terrain || !things)
    return fail('needs the layers Terrain and Entities.');
  const w = terrain.__cWid;
  const h = terrain.__cHei;
  if (terrain.__gridSize !== 16) return fail('Terrain grid must be 16 px.');
  if (terrain.intGridCsv.length !== w * h)
    return fail('Terrain has the wrong number of cells.');
  const theme = fields(l.fieldInstances)['theme'];
  if (!THEMES.includes(theme as Theme))
    return fail(`unknown theme "${String(theme)}".`);
  const entities = things.entityInstances.map((e): EntityData => {
    if (!TYPES.has(e.__identifier))
      return fail(`unknown entity "${e.__identifier}".`);
    return {
      type: e.__identifier as EntityType,
      x: e.px[0]! - e.__pivot[0]! * e.width,
      y: e.px[1]! - e.__pivot[1]! * e.height,
      w: e.width,
      h: e.height,
      props: fields(e.fieldInstances)
    };
  });
  // Fireflies are numbered from left to right, so saves survive small edits.
  entities
    .filter(e => e.type === 'Firefly')
    .sort((a, b) => a.x - b.x || a.y - b.y)
    .forEach((e, i) => (e.props['index'] = i));
  for (const need of ['Start', 'Beacon'])
    if (entities.filter(e => e.type === need).length !== 1)
      return fail(`needs exactly one ${need}.`);
  return {
    id: l.identifier,
    theme: theme as Theme,
    w,
    h,
    tiles: Uint8Array.from(terrain.intGridCsv),
    entities
  };
}

/** All stages of a project, in the order they are listed in LDtk. */
export function readProject(json: string): LevelData[] {
  const project = JSON.parse(json) as LdtkProject;
  if (!Array.isArray(project.levels) || !project.levels.length)
    throw new Error('The LDtk project has no levels.');
  return project.levels.map(readLevel);
}
