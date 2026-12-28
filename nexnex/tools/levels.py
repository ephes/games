#!/usr/bin/env python3
"""Turns the text maps in levels/ into the LDtk project the game loads, and back.

    python3 tools/levels.py build    levels/*.txt         -> assets/nexnex.ldtk
    python3 tools/levels.py dump     assets/nexnex.ldtk   -> levels/*.txt

Edit whichever you like better. After saving in LDtk run `dump`, after editing
text run `build`; both directions keep everything the game reads.

Map characters (a tile is 16 px):

    .  empty        #  wall          G  glass        -  one-way floor
    ^ v < >  spikes pointing up, down, left, right   ~  lava
    %  crumbling floor               X  lock, broken by orbs
    P  player       E  exit          C  checkpoint   *  glimmer   S  star
    L  lantern      B  crate         W  walker right w  walker left
    !  spring       K  boss
    a-u  something with settings, explained below the map
"""

import json
import random
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TEXT = ROOT / "levels"
LDTK = ROOT / "assets" / "nexnex.ldtk"
T = 16
COLS = 16  # Tiles per row in tiles.png.
BLOCK = 7  # Rows per biome in tiles.png.
BIOMES = ["Forest", "Ruins", "Ember"]

TILES = {".": 0, "#": 1, "G": 2, "-": 3, "^": 4, "v": 5, "<": 6, ">": 7, "~": 8, "%": 9, "X": 10}
CHARS = {v: k for k, v in TILES.items()}
NAMES = ["", "Wall", "Glass", "OneWay", "SpikeUp", "SpikeDown", "SpikeLeft", "SpikeRight", "Lava", "Crumble", "Lock"]
COLORS = ["", "#5A6A9A", "#A8D8F0", "#B89868", "#E05848", "#E05848", "#E05848", "#E05848", "#FF8A20", "#8A7A70", "#8F4F78"]

SIMPLE = {
    "P": ("Player", {}),
    "E": ("Exit", {}),
    "C": ("Checkpoint", {}),
    "*": ("Glimmer", {}),
    "S": ("Star", {}),
    "L": ("Lantern", {}),
    "B": ("Crate", {}),
    "W": ("Walker", {"dir": "Right"}),
    "w": ("Walker", {"dir": "Left"}),
    "!": ("Spring", {}),
    "K": ("Boss", {}),
}

DECOR = {
    "Forest": [("grass-a", 34), ("grass-b", 26), ("bush", 14), ("rock", 7), ("shrooms", 9), ("tree", 7)],
    "Ruins": [("plant", 24), ("plant-big", 14), ("palm", 8), ("rock", 10), ("pillar", 6)],
    "Ember": [("ash-plant", 22), ("ash-big", 14), ("rock", 14), ("ember-pillar", 6)],
}
WIDE = {"tree": 6, "pillar": 3, "ember-pillar": 3, "palm": 3, "bush": 3, "plant-big": 3}

# name: (width, height, pivot x, pivot y, colour, fields)
ENTITIES = {
    "Player": (16, 32, 0.5, 1, "#FFFFFF", []),
    "Exit": (32, 48, 0.5, 1, "#FFE08A", []),
    "Checkpoint": (16, 32, 0.5, 1, "#FFD070", []),
    "Glimmer": (16, 16, 0.5, 0.5, "#FFE08A", []),
    "Star": (16, 16, 0.5, 0.5, "#FFC040", []),
    "Lantern": (16, 16, 0.5, 0.5, "#78FFE8", []),
    "Crate": (16, 16, 0.5, 1, "#9A8FC0", []),
    "Walker": (16, 16, 0.5, 1, "#7A4AAA", ["dir"]),
    "Moth": (16, 16, 0.5, 0.5, "#8FB8E8", ["to"]),
    "Shooter": (16, 16, 0.5, 0.5, "#C8402C", ["dir", "period", "offset"]),
    "Plate": (16, 16, 0.5, 1, "#FFD070", ["link"]),
    "Door": (16, 48, 0, 0, "#A89A88", ["link"]),
    "Spring": (16, 16, 0.5, 1, "#D8589A", []),
    "Boss": (48, 40, 0.5, 1, "#3C2A68", []),
    "Sign": (16, 16, 0.5, 0.5, "#80C0FF", ["de", "en"]),
    "Deco": (16, 16, 0.5, 1, "#4A8A6A", ["sprite"]),
}
FIELD_TYPES = {
    "dir": ("LocalEnum.Dir", "F_Enum({})", "Right"),
    "to": ("Point", "F_Point", None),
    "period": ("Int", "F_Int", 120),
    "offset": ("Int", "F_Int", 0),
    "link": ("Int", "F_Int", 1),
    "de": ("Multilines", "F_Text", ""),
    "en": ("Multilines", "F_Text", ""),
    "sprite": ("String", "F_String", ""),
}
LEVEL_FIELDS = {
    "name_de": ("String", "F_String"),
    "name_en": ("String", "F_String"),
    "biome": ("LocalEnum.Biome", "F_Enum({})"),
    "dark_speed": ("Float", "F_Float"),
}


# --- Text maps ----------------------------------------------------------------


def read_text(path):
    head, body, *rest = path.read_text().split("\n---\n")
    meta = dict(line.split(": ", 1) for line in head.strip().splitlines())
    rows = body.strip("\n").splitlines()
    w = max(map(len, rows))
    if any(len(r) != w for r in rows):
        raise SystemExit(f"{path.name}: rows differ in width: {[(i, len(r)) for i, r in enumerate(rows) if len(r) != w]}")
    legend = {}
    for line in "\n".join(rest).splitlines():
        if not line.strip():
            continue
        char, kind, args = re.match(r"(\w) = (\w+)\s*(.*)", line).groups()
        legend[char] = (kind, parse_args(args))
    cells = [[0] * w for _ in rows]
    entities = []
    doors = set()
    for y, row in enumerate(rows):
        for x, c in enumerate(row):
            if c in TILES:
                cells[y][x] = TILES[c]
            elif c in SIMPLE:
                kind, fields = SIMPLE[c]
                entities.append((kind, x, y, 1, dict(fields)))
            elif c in legend:
                kind, args = legend[c]
                fields = {}
                for name in ENTITIES[kind][5]:
                    value = args.get(name, FIELD_TYPES[name][2])
                    if name in ("period", "offset", "link"):
                        value = int(value)
                    if name == "to":
                        dx, dy = (int(v) for v in value.split(","))
                        value = {"cx": x + dx, "cy": y + dy}
                    fields[name] = value
                height = 1
                if kind == "Door":
                    if (x, y) in doors:
                        continue
                    while y + height < len(rows) and rows[y + height][x] == c:
                        doors.add((x, y + height))
                        height += 1
                entities.append((kind, x, y, height, fields))
            else:
                raise SystemExit(f"{path.name}: unknown character {c!r} at {x},{y}")
    return meta, cells, entities


def parse_args(text):
    """name=value pairs; a value in quotes is a text, see `quote`."""
    out = {}
    for name, text_value, value in re.findall(r'(\w+)=(?:"((?:[^"\\]|\\.)*)"|(\S+))', text):
        if not value:
            value = re.sub(r"\\(.)|\|", lambda m: m[1] or "\n", text_value)
        out[name] = value
    return out


def quote(text):
    """A line break becomes |, and \\ goes before a real | or quote."""
    return '"' + re.sub(r'([\\"|])', r"\\\1", text or "").replace("\n", "|") + '"'


def scatter(meta, cells, entities):
    """Plants and stones on free floor, the same every time."""
    rng = random.Random(meta["id"])
    kinds, weights = zip(*DECOR[meta["biome"]])
    taken = {(x, y) for _, x, y, _, _ in entities}
    out = []
    for y in range(1, len(cells)):
        x = 0
        while x < len(cells[0]):
            def free(cx, cy=y):
                return (
                    0 <= cx < len(cells[0])
                    and cells[cy][cx] == 1
                    and cells[cy - 1][cx] == 0
                    and (cx, cy - 1) not in taken
                )

            if free(x) and rng.random() < 0.36:
                kind = rng.choices(kinds, weights)[0]
                half = WIDE.get(kind, 1) // 2
                tall = {"tree": 6, "pillar": 6, "ember-pillar": 6, "palm": 3}.get(kind, 1)
                roomy = all(y - 1 - k < 0 or cells[y - 1 - k][x] == 0 for k in range(tall))
                if all(free(x + d) for d in range(-half, half + 1)) and roomy:
                    out.append(("Deco", x, y - 1, 1, {"sprite": kind}))
                    x += half + 1
            x += 1
    return out


# --- Auto-layer rules -----------------------------------------------------------
#
# A pattern is a square of cells: 0 any, v must be v, -v must not be v.


def rules_for(biome):
    base = BIOMES.index(biome) * BLOCK

    def at(col, row):
        return (base + row) * COLS + col

    rules = []

    def add(size, pattern, tiles, outside=1):
        rules.append({"size": size, "pattern": pattern, "tiles": tiles, "outside": outside})

    def sides(v, m):
        """3x3 with the four neighbours open (-v) or closed (v) by bit."""
        n, e, s, w = (-v if m & b else v for b in (1, 2, 4, 8))
        return [0, n, 0, w, v, e, 0, s, 0]

    for m in range(1, 16):
        add(3, sides(1, m), [at(m, v) for v in range(3)])
    for i, corner in enumerate((0, 2, 6, 8)):
        p = sides(1, 0)
        p[corner] = -1
        add(3, p, [at(i, 3)])
    # The cell right below a floor.
    p = [0] * 25
    p[2], p[7], p[12] = -1, 1, 1
    add(5, p, [at(8 + v, 3) for v in range(4)])
    add(1, [1], [at(4 + v, 3) for v in range(4)])
    for m in range(16):
        add(3, sides(2, m), [at(m, 4)], None)
    for i, (l, r) in enumerate(((3, 3), (-3, 3), (3, -3), (-3, -3))):
        add(3, [0, 0, 0, l, 3, r, 0, 0, 0], [at(12 + i, 3)], None)
    for i in range(4):
        add(1, [4 + i], [at(i, 5)])
    add(3, [0, -8, 0, 0, 8, 0, 0, 0, 0], [at(4, 5)], None)
    add(1, [8], [at(8, 5)])
    add(1, [9], [at(9, 5)])
    add(1, [10], [at(10, 5)])
    return rules


def bake(biome, cells, seed):
    """Does what LDtk does with the rules: first match wins."""
    rng = random.Random(seed)
    rules = rules_for(biome)
    h, w = len(cells), len(cells[0])
    out = []
    for y in range(h):
        for x in range(w):
            if not cells[y][x]:
                continue
            for i, rule in enumerate(rules):
                n = rule["size"]
                half = n // 2

                def fits(k, want, x=x, y=y, n=n, half=half, rule=rule):
                    cx, cy = x + k % n - half, y + k // n - half
                    inside = 0 <= cx < w and 0 <= cy < h
                    value = cells[cy][cx] if inside else rule["outside"]
                    if value is None:
                        return want < 0
                    return value == want if want > 0 else value != -want

                if all(fits(k, v) for k, v in enumerate(rule["pattern"]) if v):
                    tile = rng.choice(rule["tiles"])
                    out.append((x, y, tile, i))
                    break
    return out


# --- LDtk -----------------------------------------------------------------------


class Ids:
    def __init__(self):
        self.uid = 0
        self.rng = random.Random(20261228)

    def next(self):
        self.uid += 1
        return self.uid

    def iid(self):
        h = f"{self.rng.getrandbits(128):032x}"
        return f"{h[:8]}-{h[8:12]}-11f0-{h[16:20]}-{h[20:]}"


def field_def(ids, name, shown, internal, enums):
    kind = shown.split(".")[-1]
    return {
        "identifier": name, "doc": None, "__type": shown, "uid": ids.next(),
        "type": internal.format(enums.get(kind, "")), "isArray": False, "canBeNull": shown in ("Point", "String", "Multilines"),
        "arrayMinLength": None, "arrayMaxLength": None,
        "editorDisplayMode": "PointPath" if shown == "Point" else "Hidden" if shown == "Multilines" else "NameAndValue",
        "editorDisplayScale": 1, "editorDisplayPos": "Above", "editorLinkStyle": "StraightArrow",
        "editorDisplayColor": None, "editorAlwaysShow": False, "editorShowInWorld": True, "editorCutLongValues": True,
        "editorTextSuffix": None, "editorTextPrefix": None, "useForSmartColor": False, "exportToToc": False,
        "searchable": False, "min": None, "max": None, "regex": None, "acceptFileTypes": None,
        "defaultOverride": None, "textLanguageMode": None, "symmetricalRef": False, "autoChainRef": True,
        "allowOutOfLevelRef": True, "allowedRefs": "OnlySame", "allowedRefsEntityUid": None, "allowedRefTags": [],
        "tilesetUid": None,
    }


def editor_value(shown, value):
    kind = shown.split(".")[0]
    if value is None:
        return []
    if kind == "Int":
        return [{"id": "V_Int", "params": [value]}]
    if kind == "Float":
        return [{"id": "V_Float", "params": [value]}]
    if kind == "Point":
        return [{"id": "V_String", "params": [f"{value['cx']},{value['cy']}"]}]
    return [{"id": "V_String", "params": [value]}]


def instance(name, shown, uid, value):
    return {"__identifier": name, "__type": shown, "__value": value, "__tile": None, "defUid": uid, "realEditorValues": editor_value(shown, value)}


def layer_def(ids, name, kind, **more):
    d = {
        "__type": kind, "identifier": name, "type": kind, "uid": ids.next(), "doc": None, "uiColor": None,
        "gridSize": T, "guideGridWid": 0, "guideGridHei": 0, "displayOpacity": 1, "inactiveOpacity": 0.6,
        "hideInList": False, "hideFieldsWhenInactive": True, "canSelectWhenInactive": True, "renderInWorldView": True,
        "pxOffsetX": 0, "pxOffsetY": 0, "parallaxFactorX": 0, "parallaxFactorY": 0, "parallaxScaling": True,
        "requiredTags": [], "excludedTags": [], "autoTilesKilledByOtherLayerUid": None, "uiFilterTags": [],
        "useAsyncRender": False, "intGridValues": [], "intGridValuesGroups": [], "autoRuleGroups": [],
        "autoSourceLayerDefUid": None, "tilesetDefUid": None, "tilePivotX": 0, "tilePivotY": 0, "biomeFieldUid": None,
    }
    return d | more


def build():
    paths = sorted(TEXT.glob("*.txt"))
    ids = Ids()
    enums = {"Biome": ids.next(), "Dir": ids.next()}
    enum_defs = [
        {
            "identifier": name, "uid": enums[name], "externalRelPath": None, "externalFileChecksum": None,
            "iconTilesetUid": None, "tags": [],
            "values": [{"id": v, "tileRect": None, "color": 0} for v in values],
        }
        for name, values in (("Biome", BIOMES), ("Dir", ["Right", "Left", "Up", "Down"]))
    ]
    tileset_uid = ids.next()
    height = BLOCK * T * len(BIOMES)
    tileset = {
        "__cWid": COLS, "__cHei": height // T, "identifier": "Tiles", "uid": tileset_uid, "relPath": "gfx/tiles.png",
        "embedAtlas": None, "pxWid": COLS * T, "pxHei": height, "tileGridSize": T, "spacing": 0, "padding": 0,
        "tags": [], "tagsSourceEnumUid": None, "enumTags": [], "customData": [], "savedSelections": [], "cachedPixelData": None,
    }
    level_fields = {n: field_def(ids, n, shown, internal, enums) for n, (shown, internal) in LEVEL_FIELDS.items()}

    entity_defs = {}
    for name, (w, h, px, py, color, fields) in ENTITIES.items():
        entity_defs[name] = {
            "identifier": name, "uid": ids.next(), "tags": [], "exportToToc": False, "allowOutOfBounds": False, "doc": None,
            "width": w, "height": h, "resizableX": False, "resizableY": name == "Door", "minWidth": None, "maxWidth": None,
            "minHeight": None, "maxHeight": None, "keepAspectRatio": False, "tileOpacity": 1, "fillOpacity": 0.4,
            "lineOpacity": 1, "hollow": False, "color": color, "renderMode": "Rectangle", "showName": True,
            "tilesetId": None, "tileRenderMode": "FitInside", "tileRect": None, "uiTileRect": None, "nineSliceBorders": [],
            "maxCount": 1 if name in ("Player", "Boss") else 0, "limitScope": "PerLevel", "limitBehavior": "MoveLastOne",
            "pivotX": px, "pivotY": py,
            "fieldDefs": [field_def(ids, f, *FIELD_TYPES[f][:2], enums) for f in fields],
        }

    groups, rule_uids = [], {}
    for biome in BIOMES:
        rules = []
        rule_uids[biome] = []
        for r in rules_for(biome):
            uid = ids.next()
            rule_uids[biome].append(uid)
            rules.append({
                "uid": uid, "active": True, "size": r["size"], "tileRectsIds": [[t] for t in r["tiles"]], "alpha": 1, "chance": 1,
                "breakOnMatch": True, "pattern": r["pattern"], "flipX": False, "flipY": False, "xModulo": 1, "yModulo": 1,
                "xOffset": 0, "yOffset": 0, "tileXOffset": 0, "tileYOffset": 0, "tileRandomXMin": 0, "tileRandomXMax": 0,
                "tileRandomYMin": 0, "tileRandomYMax": 0, "checker": "None", "tileMode": "Single", "pivotX": 0, "pivotY": 0,
                "outOfBoundsValue": r["outside"], "invalidated": False, "perlinActive": False, "perlinSeed": uid,
                "perlinScale": 0.2, "perlinOctaves": 2,
            })
        groups.append({
            "uid": ids.next(), "name": biome, "color": None, "icon": None, "active": True, "isOptional": False,
            "rules": rules, "usesWizard": False, "requiredBiomeValues": [biome], "biomeRequirementMode": 0, "collapsed": True,
        })
    world_def = layer_def(
        ids, "World", "IntGrid", tilesetDefUid=tileset_uid, autoRuleGroups=groups, biomeFieldUid=level_fields["biome"]["uid"],
        intGridValues=[
            {"value": v, "identifier": NAMES[v], "color": COLORS[v], "tile": None, "groupUid": 0} for v in range(1, len(NAMES))
        ],
    )
    entity_layer = layer_def(ids, "Entities", "Entities")

    levels = []
    world_x = 0
    for path in paths:
        meta, cells, entities = read_text(path)
        entities = entities + scatter(meta, cells, entities)
        w, h = len(cells[0]), len(cells)
        uid = ids.next()
        iid = ids.iid()
        baked = bake(meta["biome"], cells, meta["id"])
        common = {
            "__cWid": w, "__cHei": h, "__gridSize": T, "__opacity": 1, "__pxTotalOffsetX": 0, "__pxTotalOffsetY": 0,
            "levelId": uid, "pxOffsetX": 0, "pxOffsetY": 0, "visible": True, "optionalRules": [], "seed": uid * 7919,
            "overrideTilesetUid": None, "gridTiles": [], "intGridCsv": [], "autoLayerTiles": [], "entityInstances": [],
        }
        instances = []
        for kind, x, y, tall, fields in entities:
            ew, eh, px, py, color, names = ENTITIES[kind]
            if kind == "Door":
                eh = tall * T
            spot = [round((x + px) * T), round((y + py) * T)]
            defs = {f["identifier"]: f for f in entity_defs[kind]["fieldDefs"]}
            instances.append({
                "__identifier": kind, "__grid": [min(x, w - 1), min(y, h - 1)], "__pivot": [px, py], "__tags": [], "__tile": None,
                "__smartColor": color, "iid": ids.iid(), "width": ew, "height": eh, "defUid": entity_defs[kind]["uid"], "px": spot,
                "fieldInstances": [instance(n, defs[n]["__type"], defs[n]["uid"], fields[n]) for n in names],
                "__worldX": world_x + spot[0], "__worldY": spot[1],
            })
        values = {
            "name_de": meta["de"], "name_en": meta["en"], "biome": meta["biome"], "dark_speed": float(meta.get("dark", 0)),
        }
        levels.append({
            "identifier": meta["id"], "iid": iid, "uid": uid, "worldX": world_x, "worldY": 0, "worldDepth": 0,
            "pxWid": w * T, "pxHei": h * T, "__bgColor": "#10101C", "bgColor": None, "useAutoIdentifier": False,
            "bgRelPath": None, "bgPos": None, "bgPivotX": 0.5, "bgPivotY": 0.5, "__smartColor": "#7070A0", "__bgPos": None,
            "externalRelPath": None,
            "fieldInstances": [instance(n, LEVEL_FIELDS[n][0], level_fields[n]["uid"], v) for n, v in values.items()],
            "layerInstances": [
                common | {
                    "__identifier": "Entities", "__type": "Entities", "__tilesetDefUid": None, "__tilesetRelPath": None,
                    "iid": ids.iid(), "layerDefUid": entity_layer["uid"], "entityInstances": instances,
                },
                common | {
                    "__identifier": "World", "__type": "IntGrid", "__tilesetDefUid": tileset_uid, "__tilesetRelPath": "gfx/tiles.png",
                    "iid": ids.iid(), "layerDefUid": world_def["uid"], "intGridCsv": [v for row in cells for v in row],
                    "autoLayerTiles": [
                        {
                            "px": [x * T, y * T], "src": [t % COLS * T, t // COLS * T], "f": 0, "t": t,
                            "d": [rule_uids[meta["biome"]][i], y * w + x], "a": 1,
                        }
                        for x, y, t, i in baked
                    ],
                },
            ],
            "__neighbours": [],
        })
        world_x += w * T + 4 * T

    project = {
        "__header__": {
            "fileType": "LDtk Project JSON", "app": "LDtk", "doc": "https://ldtk.io/json",
            "schema": "https://ldtk.io/files/JSON_SCHEMA.json", "appAuthor": "Sebastien 'deepnight' Benard",
            "appVersion": "1.5.3", "url": "https://ldtk.io",
        },
        "iid": ids.iid(), "jsonVersion": "1.5.3", "appBuildId": 473703, "nextUid": 0, "identifierStyle": "Free", "toc": [],
        "worldLayout": "Free", "worldGridWidth": 256, "worldGridHeight": 256, "defaultLevelWidth": 640, "defaultLevelHeight": 288,
        "defaultPivotX": 0, "defaultPivotY": 0, "defaultGridSize": T, "defaultEntityWidth": T, "defaultEntityHeight": T,
        "bgColor": "#181824", "defaultLevelBgColor": "#10101C", "minifyJson": True, "externalLevels": False, "exportTiled": False,
        "simplifiedExport": False, "imageExportMode": "None", "exportLevelBg": True, "pngFilePattern": None, "backupOnSave": False,
        "backupLimit": 10, "backupRelPath": None, "levelNamePattern": "Level_%idx", "tutorialDesc": None, "customCommands": [],
        "flags": [],
        "defs": {
            "layers": [entity_layer, world_def], "entities": list(entity_defs.values()), "tilesets": [tileset],
            "enums": enum_defs, "externalEnums": [], "levelFields": list(level_fields.values()),
        },
        "levels": levels, "worlds": [], "dummyWorldIid": ids.iid(),
    }
    project["nextUid"] = ids.next()
    LDTK.write_text(json.dumps(project, separators=(",", ":")) + "\n")
    print(f"{LDTK.relative_to(ROOT)}: {len(levels)} levels, {LDTK.stat().st_size // 1024} kB")


# --- Back to text -----------------------------------------------------------------


def dump():
    project = json.loads(LDTK.read_text())
    files = {}
    for index, level in enumerate(project["levels"]):
        fields = {f["__identifier"]: f["__value"] for f in level["fieldInstances"]}
        layers = {l["__identifier"]: l for l in level["layerInstances"]}
        world = layers["World"]
        w, h = world["__cWid"], world["__cHei"]
        rows = [[CHARS[v] for v in world["intGridCsv"][y * w : y * w + w]] for y in range(h)]
        simple = {(k, json.dumps(f)): c for c, (k, f) in SIMPLE.items()}
        legend = {}
        for e in layers["Entities"]["entityInstances"]:
            kind = e["__identifier"]
            if kind == "Deco":
                continue  # Scattered again by build.
            px, py = e["__pivot"]
            x = round(e["px"][0] / T - px)
            y = round(e["px"][1] / T - py)
            values = {f["__identifier"]: f["__value"] for f in e["fieldInstances"]}
            char = simple.get((kind, json.dumps(values)))
            if char is None:
                args = []
                for name in ENTITIES[kind][5]:
                    v = values.get(name)
                    if name == "to":
                        v = f"{v['cx'] - x},{v['cy'] - y}"
                    elif name in ("de", "en"):
                        v = quote(v)
                    args.append(f"{name}={v}")
                key = f"{kind} {' '.join(args)}"
                free = (c for c in "abcdefghijklmnopqrstu" if c not in legend.values())
                char = legend.setdefault(key, next(free, None))
                if char is None:
                    raise SystemExit(f"{level['identifier']}: more than 21 different settings, please simplify")
            for k in range(e["height"] // T if kind == "Door" else 1):
                if rows[y + k][x] != ".":
                    raise SystemExit(
                        f"{level['identifier']}: {kind} at {x},{y + k} shares its cell with something else. "
                        "The text maps hold one thing per cell, please move one of them. Nothing was written."
                    )
                rows[y + k][x] = char
        text = [f"id: {level['identifier']}", f"de: {fields['name_de']}", f"en: {fields['name_en']}", f"biome: {fields['biome']}"]
        if fields.get("dark_speed"):
            text.append(f"dark: {fields['dark_speed']:g}")
        text += ["---", *("".join(r) for r in rows), "---"]
        text += [f"{c} = {k}" for k, c in legend.items()]
        files[TEXT / f"{index + 1:02}.txt"] = "\n".join(text) + "\n"
    for path, text in files.items():
        path.write_text(text)
        print(path.relative_to(ROOT))


if __name__ == "__main__":
    command = sys.argv[1] if len(sys.argv) == 2 else ""
    if command not in ("build", "dump"):
        raise SystemExit(__doc__)
    {"build": build, "dump": dump}[command]()
