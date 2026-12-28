#!/usr/bin/env python3
"""Builds assets/gfx from the CC0 packs in tools/art_src plus hand-drawn parts.

Needs Pillow: python3 tools/make_art.py
Colour code: mint-cyan means "can trade places", warm yellow means "collect",
red and orange mean "danger".
"""

import colorsys
import random
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "tools" / "art_src"
OUT = ROOT / "assets" / "gfx"
T = 16

CYAN = (120, 255, 232, 255)
CLEAR = (0, 0, 0, 0)


def hexc(text):
    return tuple(int(text[i : i + 2], 16) for i in (0, 2, 4))


def load(name):
    return Image.open(SRC / f"{name}.png").convert("RGBA")


def swap(im, table):
    """Exact palette swap; colours not in the table stay."""
    table = {hexc(k): hexc(v) for k, v in table.items()}
    out = im.copy()
    px = out.load()
    for y in range(out.height):
        for x in range(out.width):
            r, g, b, a = px[x, y]
            if a:
                px[x, y] = (*table.get((r, g, b), (r, g, b)), a)
    return out


def lum(p):
    return p[0] * 3 + p[1] * 6 + p[2]


def new(w, h):
    return Image.new("RGBA", (w, h), CLEAR)


def from_text(rows, colors):
    im = new(max(map(len, rows)), len(rows))
    for y, row in enumerate(rows):
        for x, c in enumerate(row):
            if c in colors:
                im.putpixel((x, y), (*hexc(colors[c]), 255))
    return im


def outline(im, color=CYAN):
    """Only the one pixel wide outline, on a canvas of the same size."""
    out = new(*im.size)
    for y in range(im.height):
        for x in range(im.width):
            if im.getpixel((x, y))[3] > 0:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < im.width and 0 <= ny < im.height and im.getpixel((nx, ny))[3] > 0:
                    out.putpixel((x, y), color)
                    break
    return out


# --- Tiles ------------------------------------------------------------------

FOREST = {
    "693f55": "241f3a", "964b4c": "3f3050", "b36950": "5c4762", "de9a60": "8a6f80",
    "fadf9b": "b8a19a", "e8af5f": "a08088", "322c43": "14142a", "3f315a": "222346",
    "543c7b": "34356a", "b4de5b": "8fd694", "b4de5c": "8fd694", "53b339": "3f9a76",
    "3a8f40": "2f7a66", "277b58": "265f58", "307047": "28564f", "214950": "1b3a46",
}
RUINS = {
    "21b6fb": "7f9be0", "19bbfb": "7f9be0", "0083b7": "4e66ae", "056592": "364a86",
    "233d6d": "2a3266", "003f5e": "20294f", "002a3e": "161c3a", "151123": "0f0f20",
}
EMBER = {
    "21b6fb": "f0a070", "19bbfb": "f0a070", "0083b7": "a8524e", "056592": "743848",
    "233d6d": "4c2644", "003f5e": "3e1c38", "002a3e": "26122c", "151123": "150b1c",
    "246c5e": "6a4636", "3a896c": "8a6440",
}


def grotto_nine(table):
    """A 3x3 block set built from the grotto wall strip, one per variant."""
    sheet = swap(load("grotto_tileset"), table)
    strip = sheet.crop((16, 70, 80, 102))
    dark = (*hexc(table["151123"]), 255)
    sets = []
    for v in range(4):
        top = strip.crop((v * T, 0, v * T + T, T))
        sides = {"n": top, "s": top.transpose(Image.Transpose.FLIP_TOP_BOTTOM)}
        # Dim the ceiling a little so floors read as the lit side.
        sides["s"] = Image.blend(sides["s"], Image.new("RGBA", (T, T), dark), 0.35)
        sides["w"] = top.transpose(Image.Transpose.ROTATE_90)
        sides["e"] = top.transpose(Image.Transpose.ROTATE_270)

        def tile(edges, sides=sides):
            out = Image.new("RGBA", (T, T), dark)
            if not edges:
                return out
            for y in range(T):
                for x in range(T):
                    # Corners are cut along the diagonal.
                    depth = {"n": y, "s": T - 1 - y, "w": x, "e": T - 1 - x}
                    nearest = min(edges, key=lambda e: depth[e])
                    out.putpixel((x, y), sides[nearest].getpixel((x, y)))
            return out

        grid = {
            (gx, gy): tile(
                [e for e, on in (("w", gx == 0), ("e", gx == 2), ("n", gy == 0), ("s", gy == 2)) if on]
            )
            for gx in range(3)
            for gy in range(3)
        }
        under = strip.crop((v * T, T, v * T + T, 2 * T))
        sets.append((grid, under))
    return sets


def sunny_nine(table):
    sheet = swap(load("sunny_tileset"), table)
    xs, ys = (16, 48, 80), (16, 48, 80)
    grid = {(gx, gy): sheet.crop((xs[gx], ys[gy], xs[gx] + T, ys[gy] + T)) for gx in range(3) for gy in range(3)}
    fill = grid[1, 1]
    pebbles = [sheet.crop((80, 112, 96, 128)), sheet.crop((112, 112, 128, 128))]
    sets = []
    for v in range(4):
        g = dict(grid)
        if v % 2:
            for key in ((1, 0), (1, 2)):
                g[key] = grid[key].transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        sets.append((g, pebbles[v % 2] if v > 1 else fill))
    return sets


def wall_tile(grid, n, e, s, w):
    """Composes a wall tile from quarters; arguments say which sides are open."""
    out = new(T, T)
    h = T // 2
    for qx in range(2):
        for qy in range(2):
            gx = (0 if w else 1) if qx == 0 else (2 if e else 1)
            gy = (0 if n else 1) if qy == 0 else (2 if s else 1)
            box = (qx * h, qy * h, qx * h + h, qy * h + h)
            out.paste(grid[gx, gy].crop(box), box[:2])
    return out


def inner_corner(grid, right, bottom):
    """All four sides are walls, one diagonal is open."""
    out = grid[1, 1].copy()
    probe = grid[2 if right else 0, 2 if bottom else 0]
    q = probe.crop((8, 0, 16, 8) if right else (0, 0, 8, 8))
    if bottom:
        q = probe.crop((8, 8, 16, 16) if right else (0, 8, 8, 16))
    # Only a small nub, so it does not look like a second wall.
    for y in range(5):
        for x in range(5):
            sx, sy = (7 - x if right else x), (7 - y if bottom else y)
            if x + y < 5:
                out.putpixel(((8 if right else 0) + sx, (8 if bottom else 0) + sy), q.getpixel((sx, sy)))
    return out


SPIKE = from_text(
    [
        "...w.......w....",
        "...w.......w....",
        "..wgd..w..wgd...",
        "..wgd..w..wgd..w",
        "..wgd.wgd.wgd..w",
        ".wggd.wgd.wggdwg",
        ".wggdwggdwgggdwg",
        "wgggdwggdwgggdgg",
    ],
    {"w": "ffe0c0", "g": "d86a5a", "d": "7a2a44"},
)


def spikes(kind):
    im = new(T, T)
    im.paste(SPIKE, (0, 8))
    turn = {
        "up": None,
        "down": Image.Transpose.ROTATE_180,
        "left": Image.Transpose.ROTATE_90,
        "right": Image.Transpose.ROTATE_270,
    }[kind]
    return im.transpose(turn) if turn is not None else im


def glass(n, e, s, w):
    im = Image.new("RGBA", (T, T), (110, 170, 220, 60))
    for i in range(T):
        for k in (i - 5, i - 4, i + 6):
            if 0 <= k < T:
                im.putpixel((k, T - 1 - i), (190, 230, 255, 95))
    edge = (200, 235, 255, 210)
    for i in range(T):
        if n:
            im.putpixel((i, 0), edge)
        if s:
            im.putpixel((i, T - 1), edge)
        if w:
            im.putpixel((0, i), edge)
        if e:
            im.putpixel((T - 1, i), edge)
    return im


def one_way(table, left, right):
    c = {k: v for k, v in zip("abcd", (table["hi"], table["mid"], table["lo"], table["dark"]))}
    rows = [
        "aaaaaaaaaaaaaaaa",
        "bbbbbbbabbbbbbab",
        "bbcbbbbcbbbcbbbc",
        "cccccccccccccccc",
        "dddddddddddddddd",
    ]
    im = new(T, T)
    im.paste(from_text(rows, c), (0, 0))
    for on, x0 in ((left, 1), (right, 11)):
        if on:
            for y in range(5, 11):
                for x in range(x0, x0 + 4):
                    if (x - x0) + (y - 5) < 7 and y - 5 < 6 - abs(x - x0 - 1):
                        im.putpixel((x, y), (*hexc(c["d" if x == x0 + 3 else "c"]), 255))
    return im


def crumble(table):
    c = {"a": table["hi"], "b": table["mid"], "c": table["lo"], "d": table["dark"]}
    return from_text(
        [
            "aaaaaaadaaaaaaaa", "abbbbbdabbbbbbbc", "abbbcbdabbbdbbbc", "abbbbdabbbbbdbbc",
            "dbbbbdabbcbbbdbc", "adbbdabbbbbbbbdc", "abdddbdddbbbbbcd", "abbcbbbbbdddddbc",
            "abbbbbbcbbdabbbc", "accccccccccdcccc", ".cc.dccc..cc.cc.", ".d...cc...d...c.",
            "......c.........",
        ],
        c,
    ), table


LOCK = from_text(
    [
        ".kkkkkkkkkkkkkk.", "kpppqqppppqqpppk", "kpwppqqppwppqqpk", "kppppqppppppqppk",
        "kqppqyyyyyyppqqk", "kqqpyyoooyyyppqk", "kpqqyooooooypppk", "kppqyoowwooyqppk",
        "kpppyoowwooyqqpk", "kqppyooooooyppqk", "kqqpyyoooyyyppqk", "kpqqpyyyyyypqqpk",
        "kppqqppppppqqppk", "kpwppqqppwppqppk", "kppppqqppppqqppk", ".kkkkkkkkkkkkkk.",
    ],
    {"k": "2a1430", "p": "6b3a66", "q": "8f4f78", "w": "e8a0b0", "y": "c8603a", "o": "ff9a3c"},
)


def lava(frame, top):
    sheet = load("grotto_tileset").crop((96, 70, 112, 102))
    if not top:
        return Image.new("RGBA", (T, T), (*hexc("7a1f2c"), 255))
    im = new(T, T)
    band = sheet.crop((0, 2, 16, 18))
    for x in range(T):
        sx = (x + frame * 4) % T
        im.paste(band.crop((sx, 0, sx + 1, T)), (x, 2))
    under = hexc("7a1f2c")
    for y in range(T):
        for x in range(T):
            p = im.getpixel((x, y))
            if p[3] and lum(p) < 420:
                im.putpixel((x, y), (*under, 255))
    return im


BIOMES = ("Forest", "Ruins", "Ember")
TONES = {
    "Forest": {"hi": "b99a86", "mid": "7c5f68", "lo": "4f3f58", "dark": "28223e"},
    "Ruins": {"hi": "a8b8ee", "mid": "6076b8", "lo": "3a4a84", "dark": "1c2348"},
    "Ember": {"hi": "f0b080", "mid": "b0605a", "lo": "743848", "dark": "34182f"},
}
BLOCK_ROWS = 7  # Rows of the atlas per biome; tools/levels.py knows the layout.


def atlas():
    out = new(16 * T, BLOCK_ROWS * T * len(BIOMES))
    for b, biome in enumerate(BIOMES):
        sets = {"Forest": lambda: sunny_nine(FOREST), "Ruins": lambda: grotto_nine(RUINS), "Ember": lambda: grotto_nine(EMBER)}[biome]()

        def put(col, row, im, b=b):
            out.paste(im, (col * T, (b * BLOCK_ROWS + row) * T))

        # Rows 0-2: walls by open sides (1 up, 2 right, 4 down, 8 left).
        for v in range(3):
            for m in range(16):
                put(m, v, wall_tile(sets[v][0], m & 1, m & 2, m & 4, m & 8))
        # Row 3: inner corners, plain fill, the tile below a floor, one-ways.
        for i, (right, bottom) in enumerate(((0, 0), (1, 0), (0, 1), (1, 1))):
            put(i, 3, inner_corner(sets[0][0], right, bottom))
        for v in range(4):
            put(4 + v, 3, sets[0][0][1, 1] if v < 2 else sets[v][0][1, 1])
            below = sets[0][0][1, 1].copy()  # The source has gaps here.
            below.alpha_composite(sets[v][1])
            put(8 + v, 3, below)
        for i, (l, r) in enumerate(((0, 0), (1, 0), (0, 1), (1, 1))):
            put(12 + i, 3, one_way(TONES[biome], l, r))
        # Row 4: glass by open sides.
        for m in range(16):
            put(m, 4, glass(m & 1, m & 2, m & 4, m & 8))
        # Row 5: spikes, lava, crumbling floor, lock.
        for i, kind in enumerate(("up", "down", "left", "right")):
            put(i, 5, spikes(kind))
        for f in range(4):
            put(4 + f, 5, lava(f, True))
        put(8, 5, lava(0, False))
        put(9, 5, crumble(TONES[biome])[0])
        put(10, 5, LOCK)
    out.save(OUT / "tiles.png")


# --- Characters -------------------------------------------------------------

FOX = {"322c43": "231f45", "b5422d": "b9c6ea", "a36f4e": "8490c8", "e87838": "f4f8ff", "f0b989": "fff3d6"}


def sheet(frames, name, pad=1):
    w = max(f.width for f in frames) + 2 * pad
    h = max(f.height for f in frames) + 2 * pad
    out = new(w * len(frames), h)
    for i, f in enumerate(frames):
        out.paste(f, (i * w + (w - f.width) // 2, h - pad - f.height))
    out.save(OUT / f"{name}.png")
    return out, w, h


def cut(im, n):
    w = im.width // n
    return [im.crop((i * w, 0, i * w + w, im.height)) for i in range(n)]


def player():
    frames = []
    for name, n in (("player-idle", 4), ("player-run", 6), ("player-jump", 2), ("player-hurt", 2)):
        frames += cut(swap(load(f"sunny_{name}"), FOX), n)
    # The tip of the tail carries the light.
    for f in frames:
        box = f.getbbox()
        for y in range(box[1], box[3]):
            for x in range(box[0], min(box[0] + 5, f.width)):
                p = f.getpixel((x, y))
                if p[3] and p[:3] in (hexc("fff3d6"), hexc("f4f8ff")):
                    f.putpixel((x, y), CYAN)
    sheet(frames, "player", pad=1)


def glowing(frames, name):
    """Saves the sprite sheet and next to it the outline shown while lit."""
    frames = [f.crop(f.getbbox()) for f in frames]
    w = max(f.width for f in frames)
    h = max(f.height for f in frames)
    even = []
    for f in frames:
        c = new(w + 2, h + 2)
        c.paste(f, ((w - f.width) // 2 + 1, h - f.height + 1))
        even.append(c)
    sheet(even, name, pad=0)
    sheet([outline(f) for f in even], f"{name}_lit", pad=0)


def walker():
    table = {"322c43": "1a1230", "345487": "4a3a72", "693f55": "2e2450", "98cad6": "7a68a8", "b05692": "8a4a9a", "ffffff": "ffd08a"}
    frames = [f.crop((0, 0, f.width, f.height)) for f in cut(swap(load("sunny_oposum"), table), 6)]
    glowing(frames, "walker")


MOTH = [
    [
        "..aa........aa..", ".abba......abba.", ".abcba....abcba.", ".abccba..abccba.", "..abccbddbccba..",
        "...abbdwwdbba...", "....aadwwdaa....", "...abbdddbba....", "..abcb.dd.bcba..", "...ab..dd..ba...",
    ],
    [
        "................", "................", "...aa......aa...", "..abba....abba..", "..abccbddbccba..",
        "..abbbdwwdbbba..", "...aaadwwdaaa...", "...abbdddbba....", "...ab..dd..ba...", ".......dd.......",
    ],
    [
        "................", "................", "................", ".....a.dd.a.....", "....abdwwdba....",
        "...abcdwwdcba...", "...abcbddbcba...", "...abcbddbcba...", "....abaddaba....", ".....a....a.....",
    ],
]


def moth():
    colors = {"a": "4f6fb0", "b": "8fb8e8", "c": "d8f4ff", "d": "2a2c58", "w": "ffffff"}
    a, b, c = (from_text(m, colors) for m in MOTH)
    frames = []
    for f in (a, b, c, b):
        g = new(18, 12)
        g.paste(f, (1, 1))
        frames.append(g)
    sheet(frames, "moth", pad=0)
    sheet([outline(f) for f in frames], "moth_lit", pad=0)


LANTERN = [
    ".....kk.....", "....k..k....", "....k..k....", "..kkkkkkkk..", "..kddddddk..", ".kddwwwwddk.",
    ".kdwwcwwwdk.", ".kdwcccwwdk.", ".kdwcccwwdk.", ".kdwwcwwwdk.", ".kddwwwwddk.", "..kddddddk..",
    "..kkkkkkkk..", "....kddk....", ".....kk.....",
]
CRATE = [
    ".kkkkkkkkkkkk.", "khhhhhhhhhhhhk", "khmmmmmmmmmmdk", "khmkkkkkkkkmdk", "khmk.cccc.kmdk", "khmkc....ckmdk",
    "khmkc.cc.ckmdk", "khmkc.cc.ckmdk", "khmkc....ckmdk", "khmk.cccc.kmdk", "khmkkkkkkkkmdk", "khmmmmmmmmmmdk",
    "kddddddddddddk", ".kkkkkkkkkkkk.",
]
ORB = ["..oooo..", ".orrrro.", "orryyrro", "oryywyro", "oryyyyro", "orryyrro", ".orrrro.", "..oooo.."]


def props():
    glowing([from_text(LANTERN, {"k": "2b2550", "d": "3f7f98", "w": "aef7ee", "c": "ffffff"})], "lantern")
    crate = from_text(CRATE, {"k": "1f1a3c", "h": "9a8fc0", "m": "6a5f98", "d": "443a70", "c": "78ffe8", ".": "2a2450"})
    # The dots outside the box are transparent, those inside are the recess.
    for x, y in ((0, 0), (13, 0), (0, 13), (13, 13)):
        crate.putpixel((x, y), CLEAR)
    glowing([crate], "crate")
    glowing([from_text(ORB, {"o": "a8323c", "r": "ff7a3c", "y": "ffd070", "w": "ffffff"})], "orb")

    # Glimmer: a small warm light. Star: the big one.
    frames = []
    for size in (3, 4, 5, 4):
        g = new(12, 12)
        for y in range(12):
            for x in range(12):
                d = abs(x - 5.5) + abs(y - 5.5)
                if d <= size:
                    g.putpixel((x, y), (*hexc("ffffff" if d < size - 2.5 else "ffe08a" if d < size - 1 else "e8a040"), 255))
        frames.append(g)
    sheet(frames, "glimmer", pad=0)
    frames = []
    for w in (9, 7, 3, 7):
        g = new(20, 20)
        for y in range(20):
            for x in range(20):
                dx, dy = abs(x - 9.5) * 9 / w, abs(y - 9.5)
                v = (dx**0.62 + dy**0.62) / (9**0.62)
                if v <= 1.12:
                    g.putpixel((x, y), (*hexc("ffffff" if v < 0.72 else "ffe08a" if v < 0.94 else "d88a38"), 255))
        frames.append(g)
    sheet(frames, "star", pad=0)

    # Spring: a springy mushroom, at rest and stretched.
    shroom = lambda squash: from_text(
        (["................"] * squash)
        + [
            "....pppppppp....", "..pphhhhppppqq..", ".phhwhhpppwppqq.", ".ppppppwppppqqq.", ".qqqqqqqqqqqqqq.",
            "...qqssssssqq...",
        ]
        + ["......ssst......"] * (7 - squash)
        + [".....ssssst....."],
        {"p": "d8589a", "h": "ff9ac8", "q": "8a3478", "w": "ffe8f4", "s": "d8c8e0", "t": "9080a8"},
    )
    sheet([shroom(4), shroom(0)], "spring", pad=0)

    # Plate: up and down.
    up = new(16, 6)
    down = new(16, 6)
    for im, y0 in ((up, 1), (down, 4)):
        for x in range(1, 15):
            for y in range(y0, 6):
                im.putpixel((x, y), (*hexc("ffd070" if y == y0 else "a07848" if x not in (1, 14) else "5a4048"), 255))
    sheet([up, down], "plate", pad=0)

    # Door piece: tiled vertically by the game.
    rows = [
        "kkkkkkkkkkkk", "khmmmmmmmmdk", "khmmddddmmdk", "khmdooooomdk"[:12], "khmdoyyodmdk", "khmdoyyodmdk",
        "khmddoodmmdk", "khmmmddmmmdk", "khmmmmmmmmdk", "khmkmmmmkmdk", "khmmmmmmmmdk", "khmddddddmdk",
        "khmmmmmmmmdk", "khmkmmmmkmdk", "khmmmmmmmmdk", "kddddddddddk",
    ]
    from_text(rows, {"k": "201a34", "h": "a89a88", "m": "746878", "d": "4a4058", "o": "c88a40", "y": "ffd070"}).save(OUT / "door.png")

    # Shooter: a stone face looking right, mouth closed and open.
    face = [
        ".kkkkkkkkkkkkk..", "khhhhhhhhhhhhkk.", "khmmmmmmmmmmmmdk", "khmmmmmkkkkmmmdk", "khmmmmkrryykmmdk", "khmmmmkryyykmmdk",
        "khmmmmmkkkkmmmdk", "khmmmmmmmmmmmmmd", "khmmmmmmkkkkkkkk", "khmmmmmkrrrrrryk", "khmmmmmkrrrrryyk", "khmmmmmmkkkkkkkk",
        "khmmmmmmmmmmmmdk", "khddddddddddddkk", "kkkkkkkkkkkkkkk.", "................",
    ]
    shut = list(face)
    shut[8] = "khmmmmmmmmmmmmdk"
    shut[9] = shut[10] = "khmmmmmkkkkkkkkk"
    shut[11] = "khmmmmmmmmmmmmdk"
    colors = {"k": "1c1430", "h": "a08898", "m": "6c5870", "d": "46385a", "r": "c8402c", "y": "ffb050"}
    sheet([from_text(shut, colors), from_text(face, colors)], "shooter", pad=0)

    # Checkpoint lamp: dark and lit.
    lamp = [
        "....kkkk....", "...kggggk...", "..kgwwggdk..", "..kgwgggdk..", "..kggggddk..", "...kgddkk...",
        "....kkkk....", ".....mk.....", ".....mk.....", ".....mk.....", ".....mk.....", ".....mk.....",
        ".....mk.....", ".....mk.....", ".....mk.....", ".....mk.....", ".....mk.....", ".....mk.....",
        "....mmkk....", "...mmmmkk...",
    ]
    base = {"k": "201a34", "m": "8a7a90"}
    sheet(
        [
            from_text(lamp, base | {"g": "3a3454", "w": "5a5478", "d": "2c2644"}),
            from_text(lamp, base | {"g": "ffd070", "w": "ffffff", "d": "e89a40"}),
        ],
        "lamp",
        pad=0,
    )


def boss():
    """The Snuffer, drawn as a wobbling blob with eyes and teeth."""
    W, H = 56, 48
    frames = []
    # eye shape, mouth opening, squash, wobble phase
    poses = [("open", 0, 0, 0), ("open", 0, 1, 1), ("open", 0, 2, 2), ("open", 0, 1, 3), ("mad", 0, 8, 0), ("mad", 0, -6, 1), ("open", 10, 0, 0), ("shut", 5, 4, 2), ("sleep", 0, 5, 0)]
    for eye, mouth, squash, phase in poses:
        im = new(W, H)
        rx, ry = 21 + squash * 0.5, 19 - squash
        cx, cy = W / 2, H - 2 - ry
        for y in range(H):
            for x in range(W):
                dx, dy = (x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry
                tuft = 0.10 * ((x * 5 + phase * 9) % 13) / 13 if dy < 0.2 else 0.0
                r = (abs(dx) ** 2.3 + abs(dy) ** (2.3 if dy < 0 else 3.4)) + tuft
                if r < 1.0:
                    edge = r > 0.80
                    shade = "3c2a68" if edge and dy < 0.1 else "2a1c4c" if r > 0.62 or (x + y) % 9 == 0 and r > 0.4 else "171030"
                    im.putpixel((x, y), (*hexc(shade), 255))
        ey = int(cy - ry * 0.28)
        for side in (-1, 1):
            ex = int(cx + side * 9)
            for y in range(-5, 6):
                for x in range(-4, 5):
                    inside = (x / 4.4) ** 2 + (y / 5.2) ** 2 <= 1
                    if eye == "mad" and y < -2 + side * x * -0.5 * -1:
                        inside = False
                    if eye == "shut":
                        inside = abs(abs(y) - abs(x) * 0.8) < 1.1 and abs(x) < 4
                    if eye == "sleep":
                        inside = y == 2 and abs(x) < 4
                    if inside:
                        pupil = eye in ("open", "mad") and -2 <= x <= 1 and -1 <= y <= 3
                        im.putpixel((ex + x, ey + y), (*hexc("1a1030" if pupil else "ffe9c8" if eye != "mad" else "ff9a5a"), 255))
        my = int(cy + ry * 0.34)
        half = 13 if mouth < 8 else 9
        for x in range(-half, half + 1):
            tooth = (x + half) % 5 < 3
            for y in range(0, 3 + mouth):
                c = "0a0618"
                if y < 2 and tooth or mouth and y > mouth and tooth:
                    c = "e8dcf0"
                elif mouth >= 8 and abs(x) < 6 and 3 < y < mouth:
                    c = "ff7a3c"
                if ((x / (half + 1)) ** 2) < 0.95:
                    im.putpixel((int(cx) + x, my + y), (*hexc(c), 255))
        frames.append(im)
    sheet(frames, "boss", pad=0)


# --- Backdrops and decoration -------------------------------------------------


def grade(im, hue=0.0, sat=1.0, val=1.0, toward=None, amount=0.0):
    out = im.copy()
    px = out.load()
    for y in range(out.height):
        for x in range(out.width):
            r, g, b, a = px[x, y]
            if not a:
                continue
            h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            r, g, b = colorsys.hsv_to_rgb((h + hue) % 1, min(1, s * sat), min(1, v * val))
            c = [r * 255, g * 255, b * 255]
            if toward:
                c = [p + (q - p) * amount for p, q in zip(c, toward)]
            px[x, y] = (*map(round, c), a)
    return out


def backdrops():
    # Forest at night.
    back = swap(
        load("illusion_back"),
        {"224422": "10142c", "226644": "1a2a48", "eeeeaa": "5a78a8", "88aa66": "33507e", "448844": "223a5c", "aaaa66": "3c5a88", "666622": "1c2848", "444422": "161e3a"},
    )
    back.save(OUT / "bg_forest_far.png")
    middle = load("illusion_middle")
    px = middle.load()
    for y in range(middle.height):
        for x in range(middle.width):
            if px[x, y][:3] == (0x22, 0x22, 0x00):
                px[x, y] = CLEAR
    grade(middle, sat=0.6, val=0.62, toward=(18, 26, 62), amount=0.55).save(OUT / "bg_forest_near.png")

    for name, args, far in (
        ("ruins", {}, {}),
        ("ember", {"hue": 0.02, "val": 1.0}, {"hue": 0.16, "sat": 0.9, "val": 0.85}),
    ):
        back = load("grotto_back")
        grade(back, **args).save(OUT / f"bg_{name}_back.png")
        grade(load("grotto_far"), **far).save(OUT / f"bg_{name}_far.png")
        mid = load("grotto_middle")
        if name == "ember":
            # Red rock, but the crystals keep their colour.
            red = grade(mid, hue=0.42, sat=0.9, val=0.7)
            for y in range(mid.height):
                for x in range(mid.width):
                    p = mid.getpixel((x, y))
                    if p[0] > p[2] + 20:
                        red.putpixel((x, y), p)
            mid = red
        else:
            mid = grade(mid, hue=0.06, sat=0.9, val=0.8)
        mid.save(OUT / f"bg_{name}_near.png")


def decor():
    """One strip of decorations; the table of rectangles lives in the game."""
    g = load("grotto_tileset")
    items = {}
    for name in ("palm", "plant", "plant-big"):
        im = load(f"grotto_{name}")
        items[name] = grade(im, hue=0.07, sat=0.75, val=0.72)
    items["pillar"] = swap(g.crop((129, 70, 176, 166)), RUINS)
    items["gate"] = swap(g.crop((201, 38, 352, 182)), RUINS)
    items["ember-pillar"] = swap(g.crop((129, 70, 176, 166)), EMBER)
    for name in ("bush", "rock", "shrooms", "tree", "sign"):
        im = load(f"sunny_{name}")
        items[name] = grade(im, hue=0.08 if name in ("bush", "tree") else 0.0, sat=0.65, val=0.62, toward=(40, 50, 100), amount=0.25)
    sunny = swap(load("sunny_tileset"), FOREST)
    items["grass-a"] = sunny.crop((16, 112, 32, 128))
    items["grass-b"] = sunny.crop((48, 112, 64, 128))
    ember = {k: grade(items[k], hue=0.55, sat=0.8, val=0.8) for k in ("plant", "plant-big")}
    items["ash-plant"] = ember["plant"]
    items["ash-big"] = ember["plant-big"]
    x = 0
    H = max(i.height for i in items.values())
    W = sum(i.width + 2 for i in items.values())
    out = new(W, H)
    table = []
    for name, im in items.items():
        out.paste(im, (x, 0))
        table.append(f'    ("{name}", {x}, {im.width}, {im.height}),')
        x += im.width + 2
    out.save(OUT / "decor.png")
    lines = "\n".join(table)
    (ROOT / "src" / "decor.rs").write_text(
        "// Written by tools/make_art.py: name, x, width and height in decor.png.\n"
        f"pub const DECOR: &[(&str, u32, u32, u32)] = &[\n{lines}\n];\n"
    )


def main():
    random.seed(7)
    OUT.mkdir(parents=True, exist_ok=True)
    atlas()
    player()
    walker()
    moth()
    props()
    boss()
    backdrops()
    decor()
    for f in sorted(OUT.glob("*.png")):
        print(f.name, Image.open(f).size)


if __name__ == "__main__":
    main()
