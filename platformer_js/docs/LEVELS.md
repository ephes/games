# Editing levels

All stages live in `assets/levels/world.ldtk`. Open it with
[LDtk](https://ldtk.io) 1.5.3 or newer. The dev server reloads the game when
the file is saved.

The file was generated and checked against the official JSON schema of LDtk
1.5.3. LDtk may reformat it on the first save.

## Terrain

Paint the IntGrid layer _Terrain_. The game draws the look itself, so there are
no tilesets or auto-layer rules.

| Value | Name    | Behaviour                                     |
| ----- | ------- | --------------------------------------------- |
| 1     | ground  | solid                                         |
| 2     | brick   | solid, for buildings                          |
| 3     | ledge   | solid from above; down and jump drops through |
| 4     | thorns  | cost one wax, back to the last firm ground    |
| 5     | glimmer | solid only while lit                          |
| 6     | shadow  | solid only while unlit                        |
| 7     | ink     | like thorns, for pits                         |

## Entities

| Entity                    | Fields                                                       |
| ------------------------- | ------------------------------------------------------------ |
| Start, Beacon             | exactly one of each per stage                                |
| Lamp                      | restart point                                                |
| Brazier, Gate             | `group`: a gate opens when all braziers of its group burn    |
| Spark, Firefly, Lily, Wax |                                                              |
| Snuffler                  | `dir` -1 or 1, `speed`                                       |
| Moth, Shade               |                                                              |
| Dripper                   | `period` in seconds, `phase` 0 to 1                          |
| Mover                     | `dx`, `dy` in tiles, `period` in seconds, `phase` 0 to 1     |
| Wind                      | `vx`, `vy`; `period` in seconds for gusts, 0 for steady wind |
| Hint                      | `key`: shows the text `hint.<key>` from `src/core/i18n.ts`   |
| Boss                      | `floor`, `left`, `right`: the arena in tiles                 |

Mover, Wind, Hint and Gate can be resized.

## Distances

A jump reaches a little over three tiles up. A throw flies 6.6 tiles, and the
leap ends with a small hop. A held flame lights 3.4 tiles around Docht, a
thrown one 4.9.

## After every change

```bash
npm run levels:solve            # or: npm run levels:solve -- Woods
npm run test:run
npm run build:docs
```

The solver plays the stage and saves its key presses in
`src/levels/routes.json`: one route to the beacon and one to each firefly. It
decides at most five times a second, so its routes need no quick fingers. If it
finds no way, it prints where it got stuck; most of the time that spot is also
hard for people.

## A new stage

Duplicate a level in LDtk, give it a unique identifier and a `theme` (`dusk`,
`woods`, `cave`, `storm`, `tower` or `lantern`), and add `name.<identifier>`
and `intro.<identifier>` to `src/core/i18n.ts`. Stages are played in the order
of the level list. The theme `lantern` also brings the ending, so keep it for
the last stage.
