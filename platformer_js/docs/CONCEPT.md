# Lampenfieber: game concept

_Lampenfieber_ is German for stage fright, word for word "lamp fever".

## The idea in one sentence

You are Docht (English: Wick), a small candle, and your only tool is your own
flame: **throw it, see what its light changes, then leap after it.**

## Story

The great lighthouse has gone dark. The Snuffer, a huge brass candle snuffer,
put it out and sent little snuffers across the coast to do the same to every
lamp. Docht is the last candle still burning, and sets out to relight them all.
The story is told with pictures and a few lines per stage.

## One tool, three uses

The flame button does everything besides running and jumping.

1. **Throw.** The flame flies about six tiles in one of eight directions and
   hovers there. Docht stays behind, cold and nearly in the dark.
2. **Light.** Whatever is inside a flame's circle changes:
   - _Glimmer_ (blue crystal) is solid only while lit.
   - _Shadow_ (black ink) is solid only while unlit.
   - Snufflers hide from a thrown flame. A hidden cap is a trampoline.
   - Moths fly to the nearest flame, so a throw lures them away.
   - Shades cannot enter any light, but they are fast in the dark.
   - Lamps and braziers catch fire when the flame touches them.
3. **Leap.** Press again and Docht shoots to the flame, knocking over anything
   on the way, with a small hop at the end. One throw per airtime; ground,
   lamps and fire lilies give it back.

Every throw is a small trade: you gain reach and lose your light.

## Health is wax

Docht has three pieces of wax and visibly gets shorter with every hit. There
are no lives. Going out means waking up at the last lamp you lit.

## Stages

Each stage introduces one thing safely, develops it, twists it and ends with a
short exam (the four-step structure often used for Mario levels).

| #   | Stage         | New                               | Twist                               |
| --- | ------------- | --------------------------------- | ----------------------------------- |
| 1   | Dusk Meadow   | run, jump, lamps, throw and leap  | leap across gaps too wide to jump   |
| 2   | Whisper Woods | snufflers, glimmer, caps as jumps | your own light holds up the floor   |
| 3   | Ink Caves     | ink stones, moths, fire lilies    | light opens one way, closes another |
| 4   | Storm Cliffs  | wind, moving platforms, shades    | wind carries the flame              |
| 5   | Lighthouse    | braziers and gates, vertical      | everything combined                 |
| 6   | The Lantern   | the Snuffer, three phases         | its own bell is its weak spot       |

Optional: sparks mark good routes, and fourteen fireflies hide off the main
path.

## Feel

Values live in `src/sim/constants.ts`. The simulation runs at a fixed 60 Hz.

- Forgiving by design: 6 frames of coyote time, 8 frames of jump buffer,
  variable jump height, lighter gravity at the top, corner correction, spikes
  with small hitboxes, short hang time after an air throw.
- The camera looks ahead in the walking direction, follows vertically on
  landing instead of on every jump, and locks to the boss arena.
- Every action has a sound, particles and a little squash and stretch. Shaking
  and flashes can be turned off.

## Look and sound

Everything is drawn and synthesised by our own code. That gives one consistent
style, stays sharp on every display and needs no third-party licences. The
look: night blue paper-cut layers, warm light as the only strong colour. The
music is a music box that gains voices when things get tense.

## Technology

- **TypeScript**: this is a rewrite with many small object types, and the
  compiler finds mistakes that tests rarely cover. Vite and Vitest run it as
  it is, so it costs one well-known development package.
- **No game library**: Phaser and the like would bring rendering, input and
  physics we would mostly replace. The special parts (light, throw and leap,
  forgiving jumps) are our own code either way, and the simulation has to run
  without a browser so that levels can be proven beatable.
- **LDtk** stays the level format. One world file holds all stages. You paint
  terrain as an IntGrid and place entities; the game draws the tiles itself, so
  no auto-layer rules are needed.
- **Beatable by proof**: a solver plays the real simulation and stores its key
  presses, for every stage and every firefly. The tests replay them, so a level change that breaks the route fails
  the test run.

## Sources

- [Celeste and Forgiveness](https://maddymakesgames.com/articles/celeste_and_forgiveness/)
  by Maddy Thorson
- [Scroll Back: cameras in side-scrollers](https://www.gamedeveloper.com/design/scroll-back-the-theory-and-practice-of-cameras-in-side-scrollers)
  by Itay Keren
- [Nintendo's level design secrets in four steps](https://www.mcvuk.com/development/video-nintendos-level-design-secrets-in-four-steps)
- [LDtk JSON format](https://ldtk.io/json/)
