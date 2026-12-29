# NexNex: concept

## The idea

**Trade places with light.** Everything with a mint glow can swap positions with
you at the press of a button. You appear where it was, it appears where you were.
Lanterns, crates, moths, enemies, even the sparks shot at you.

One verb, and it does everything: crossing gaps, climbing, holding doors open,
getting rid of enemies, aiming their shots, and winning the last fight.

The name is the sound of it: *nex* there, *nex* back.

## Story

The great light has gone out. The Snuffer, a lump of darkness, broke it into a
thousand pieces. Every piece that glows carries a bit of it, and so does the tail
of Nex, a small white fox. That is why they can trade places. Nex follows the
lights through the night forest and the ruins down to the embers.

## Rules that keep the swap fair

- The thing the link would reach is always marked before you press.
- Range is about nine tiles, in a straight line. Walls and doors block the link,
  glass does not.
- You keep your speed. A swap that starts or ends in the air adds a tiny hop,
  so there is time to look around.
- Each thing swaps once, then its glow is gone until you have stood on the
  ground.
  In the air you therefore need a *different* thing for every hop.
- Lanterns drift home after a few seconds. Crates and enemies stay where they
  end up; only when destroyed do they come back to where they started.
  Whatever goes wrong, the last lamp is one key press (R) away.

## Colours are a language

Mint: trade places. Warm yellow: collect or go there. Red and orange: danger.

## Feel

The controls follow what well-loved platformers do. Numbers are in
`src/sim/mod.rs`.

| Help for the player | Value |
| --- | --- |
| Jump still works after leaving a ledge (coyote time) | 6 ticks |
| Jump or swap pressed a little early still counts | 7 ticks |
| Holding jump goes higher | 23 to 58 px |
| Half gravity at the top of a held jump | below 40 px/s |
| Head slips around corners, feet are lifted onto ledges | 5 px, 3 px |
| Spikes hurt only where they are drawn, and a bit less | |
| Short freeze on every swap, so the eye can follow | 4 ticks |

The camera looks ahead in the direction of travel, follows height only after
landing, and stops at the edges of the level.

## Levels

Each level has one new idea and four steps: meet it safely, use it, meet it with
a twist, then a proud finish. Three stars in every level but the last fight are
for the curious.

| # | Level | Place | New |
| --- | --- | --- | --- |
| 1 | First Light | forest | run, jump, swap with lanterns |
| 2 | Moss Hollow | forest | crates, plates, doors |
| 3 | Creepy-Crawly Cellar | ruins | enemies: leave them, drop them, use them |
| 4 | Cave of Glass | ruins | the link passes through glass |
| 5 | Flight of the Moths | forest | moving targets, crumbling floors, springs |
| 6 | Rain of Sparks | embers | shots: swap lanes to redirect them |
| 7 | The Dark Is Rising | ruins | a climb against the darkness |
| 8 | Heart of Embers | embers | everything together |
| 9 | The Snuffer | embers | the last fight |

## What we looked at

- Itay Keren, [Scroll Back](https://www.gamedeveloper.com/design/scroll-back-the-theory-and-practice-of-cameras-in-side-scrollers):
  camera window, landing snap, look-ahead.
- Celeste's published [player code](https://github.com/NoelFB/Celeste/blob/master/Source/Player/Player.cs):
  which kinds of forgiveness matter. Values here are our own, for 16 px tiles.
- [Lessons from Suzy Cube](https://www.gamedeveloper.com/design/lessons-from-suzy-cube-level-design-breakdown):
  introduce, develop, twist, conclude.
- [LDtk's JSON format](https://ldtk.io/json/) and its
  [world layouts](https://ldtk.io/docs/general/world/).
