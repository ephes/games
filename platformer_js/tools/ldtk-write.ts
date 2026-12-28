import { createHash } from 'node:crypto';
import type { LevelData } from '../src/sim/types.ts';
import { THEMES } from '../src/sim/types.ts';
import { ENTITIES, type FieldSpec, TERRAIN } from './schema.ts';

/** Stable ids, so that writing the same project twice gives the same file. */
function iid(name: string): string {
  const h = createHash('sha1').update(`lampenfieber:${name}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

const TERRAIN_UID = 1;
const ENTITIES_UID = 2;
const THEME_ENUM_UID = 3;
const THEME_FIELD_UID = 4;
const entityUid = (i: number): number => 100 + i * 10;

function fieldDef(f: FieldSpec, uid: number): object {
  return {
    identifier: f.name,
    doc: null,
    __type: f.type,
    uid,
    type: `F_${f.type}`,
    isArray: false,
    canBeNull: false,
    arrayMinLength: null,
    arrayMaxLength: null,
    editorDisplayMode: 'NameAndValue',
    editorDisplayScale: 1,
    editorDisplayPos: 'Above',
    editorLinkStyle: 'StraightArrow',
    editorDisplayColor: null,
    editorAlwaysShow: false,
    editorShowInWorld: false,
    editorCutLongValues: true,
    editorTextSuffix: null,
    editorTextPrefix: null,
    useForSmartColor: false,
    exportToToc: false,
    searchable: false,
    min: null,
    max: null,
    regex: null,
    acceptFileTypes: null,
    defaultOverride: { id: `V_${f.type}`, params: [f.value] },
    textLanguageMode: null,
    symmetricalRef: false,
    autoChainRef: true,
    allowOutOfLevelRef: true,
    allowedRefs: 'OnlySame',
    allowedRefsEntityUid: null,
    allowedRefTags: [],
    tilesetUid: null
  };
}

function layerDef(
  type: 'IntGrid' | 'Entities',
  identifier: string,
  uid: number
): object {
  return {
    __type: type,
    identifier,
    type,
    uid,
    doc: null,
    uiColor: null,
    gridSize: 16,
    guideGridWid: 0,
    guideGridHei: 0,
    displayOpacity: 1,
    inactiveOpacity: 0.7,
    hideInList: false,
    hideFieldsWhenInactive: true,
    canSelectWhenInactive: true,
    renderInWorldView: true,
    pxOffsetX: 0,
    pxOffsetY: 0,
    parallaxFactorX: 0,
    parallaxFactorY: 0,
    parallaxScaling: true,
    requiredTags: [],
    excludedTags: [],
    autoTilesKilledByOtherLayerUid: null,
    uiFilterTags: [],
    useAsyncRender: false,
    intGridValues:
      type === 'IntGrid'
        ? TERRAIN.map(t => ({
            value: t.value,
            identifier: t.name,
            color: t.color,
            tile: null,
            groupUid: 0
          }))
        : [],
    intGridValuesGroups: [],
    autoRuleGroups: [],
    autoSourceLayerDefUid: null,
    tilesetDefUid: null,
    tilePivotX: 0,
    tilePivotY: 0,
    biomeFieldUid: null
  };
}

/** Complete LDtk 1.5.3 project for the given stages. */
export function writeProject(levels: LevelData[]): string {
  const project = {
    __header__: {
      fileType: 'LDtk Project JSON',
      app: 'LDtk',
      doc: 'https://ldtk.io/json',
      schema: 'https://ldtk.io/files/JSON_SCHEMA.json',
      appAuthor: 'Sebastien "deepnight" Benard',
      appVersion: '1.5.3',
      url: 'https://ldtk.io'
    },
    iid: iid('project'),
    jsonVersion: '1.5.3',
    appBuildId: 473703,
    nextUid: 1000,
    identifierStyle: 'Capitalize',
    toc: [],
    worldLayout: 'LinearVertical',
    worldGridWidth: 256,
    worldGridHeight: 256,
    defaultLevelWidth: 1280,
    defaultLevelHeight: 320,
    defaultPivotX: 0,
    defaultPivotY: 0,
    defaultGridSize: 16,
    defaultEntityWidth: 16,
    defaultEntityHeight: 16,
    bgColor: '#40465B',
    defaultLevelBgColor: '#232A4A',
    minifyJson: false,
    externalLevels: false,
    exportTiled: false,
    simplifiedExport: false,
    imageExportMode: 'None',
    exportLevelBg: true,
    pngFilePattern: null,
    backupOnSave: false,
    backupLimit: 10,
    backupRelPath: null,
    levelNamePattern: 'Stage_%idx',
    tutorialDesc: null,
    customCommands: [],
    flags: [],
    defs: {
      layers: [
        layerDef('Entities', 'Entities', ENTITIES_UID),
        layerDef('IntGrid', 'Terrain', TERRAIN_UID)
      ],
      entities: ENTITIES.map((e, i) => ({
        identifier: e.type,
        uid: entityUid(i),
        tags: [],
        exportToToc: false,
        allowOutOfBounds: false,
        doc: null,
        width: e.w,
        height: e.h,
        resizableX: !!e.resizable,
        resizableY: !!e.resizable,
        minWidth: null,
        maxWidth: null,
        minHeight: null,
        maxHeight: null,
        keepAspectRatio: false,
        tileOpacity: 1,
        fillOpacity: e.type === 'Wind' || e.type === 'Hint' ? 0.15 : 0.6,
        lineOpacity: 1,
        hollow: e.type === 'Wind' || e.type === 'Hint',
        color: e.color,
        renderMode: 'Rectangle',
        showName: true,
        tilesetId: null,
        tileRenderMode: 'FitInside',
        tileRect: null,
        uiTileRect: null,
        nineSliceBorders: [],
        maxCount: e.type === 'Start' || e.type === 'Beacon' ? 1 : 0,
        limitScope: 'PerLevel',
        limitBehavior: 'MoveLastOne',
        pivotX: 0,
        pivotY: 0,
        fieldDefs: e.fields.map((f, k) => fieldDef(f, entityUid(i) + 1 + k))
      })),
      tilesets: [],
      enums: [
        {
          identifier: 'Theme',
          uid: THEME_ENUM_UID,
          values: THEMES.map(id => ({ id, tileRect: null, color: 0x5a6a9a })),
          iconTilesetUid: null,
          externalRelPath: null,
          externalFileChecksum: null,
          tags: []
        }
      ],
      externalEnums: [],
      levelFields: [
        {
          ...fieldDef(
            { name: 'theme', type: 'String', value: 'dusk' },
            THEME_FIELD_UID
          ),
          __type: 'LocalEnum.Theme',
          type: `F_Enum(${THEME_ENUM_UID})`,
          defaultOverride: { id: 'V_String', params: ['dusk'] }
        }
      ]
    },
    levels: [] as object[],
    worlds: [],
    dummyWorldIid: iid('world')
  };

  let worldY = 0;
  levels.forEach((l, li) => {
    const uid = 500 + li;
    const px = { w: l.w * 16, h: l.h * 16 };
    const layer = (type: string, id: string, defUid: number): object => ({
      __identifier: id,
      __type: type,
      __cWid: l.w,
      __cHei: l.h,
      __gridSize: 16,
      __opacity: 1,
      __pxTotalOffsetX: 0,
      __pxTotalOffsetY: 0,
      __tilesetDefUid: null,
      __tilesetRelPath: null,
      iid: iid(`${l.id}/${id}`),
      levelId: uid,
      layerDefUid: defUid,
      pxOffsetX: 0,
      pxOffsetY: 0,
      visible: true,
      optionalRules: [],
      intGridCsv: type === 'IntGrid' ? [...l.tiles] : [],
      autoLayerTiles: [],
      seed: 1000 + li,
      overrideTilesetUid: null,
      gridTiles: [],
      entityInstances:
        type !== 'Entities'
          ? []
          : l.entities.map((e, k) => {
              const di = ENTITIES.findIndex(s => s.type === e.type);
              const spec = ENTITIES[di]!;
              return {
                __identifier: e.type,
                __grid: [Math.floor(e.x / 16), Math.floor(e.y / 16)],
                __pivot: [0, 0],
                __tags: [],
                __tile: null,
                __smartColor: spec.color,
                iid: iid(`${l.id}/${k}`),
                width: e.w,
                height: e.h,
                defUid: entityUid(di),
                px: [e.x, e.y],
                fieldInstances: spec.fields.map((f, fi) => {
                  const v = e.props[f.name] ?? f.value;
                  return {
                    __identifier: f.name,
                    __type: f.type,
                    __value: v,
                    __tile: null,
                    defUid: entityUid(di) + 1 + fi,
                    realEditorValues:
                      v === f.value ? [] : [{ id: `V_${f.type}`, params: [v] }]
                  };
                }),
                __worldX: e.x,
                __worldY: worldY + e.y
              };
            })
    });
    project.levels.push({
      identifier: l.id,
      iid: iid(l.id),
      uid,
      worldX: 0,
      worldY,
      worldDepth: 0,
      pxWid: px.w,
      pxHei: px.h,
      __bgColor: '#232A4A',
      bgColor: null,
      useAutoIdentifier: false,
      bgRelPath: null,
      bgPos: null,
      bgPivotX: 0.5,
      bgPivotY: 0.5,
      __smartColor: '#ADADB5',
      __bgPos: null,
      externalRelPath: null,
      fieldInstances: [
        {
          __identifier: 'theme',
          __type: 'LocalEnum.Theme',
          __value: l.theme,
          __tile: null,
          defUid: THEME_FIELD_UID,
          realEditorValues: [{ id: 'V_String', params: [l.theme] }]
        }
      ],
      layerInstances: [
        layer('Entities', 'Entities', ENTITIES_UID),
        layer('IntGrid', 'Terrain', TERRAIN_UID)
      ],
      __neighbours: []
    });
    worldY += px.h + 64;
  });

  // Number lists on one line keep the file readable and small.
  return (
    JSON.stringify(project, null, 1).replace(
      /\[\s+(-?[\d.]+(?:,\s+-?[\d.]+)*)\s+\]/g,
      (_, inner: string) => `[${inner.replace(/\s+/g, '')}]`
    ) + '\n'
  );
}
