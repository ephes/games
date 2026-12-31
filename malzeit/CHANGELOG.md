# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Overview page with the choice of tables, five games and a tablecloth that
  shows which facts are known.
- **Rolle, Kloß!**, an endless runner on a dinner table. The dumpling grows with
  every right answer; the third one makes it a giant that hunts golden pots.
  There are peas to jump for on the way to the plates.
  Every table has its own twist: pudding and cakes, rolling apples, a bridge of
  biscuits over cocoa, and a midnight on which everything is light.
- **Naschgarten**, a garden whose beds are multiplications. They grow with right
  clouds instead of time. There are two tasks to choose from when sowing and
  pulling, golden beds after rain, and a meadow where friends have wishes.
- **Popcorn**, a climb from the pot to the moon: 24 friends to collect, answers in
  the air, and caramel flights that bring friends back or turn them golden.
- **Krümelklau**, ants that raid a picnic. Right biscuits are piled up and carried
  home; the cat lights up the blanket with its eyes, and whoever walks in the
  light is hunted, unless a cup is near. High piles dress the cat up, every
  blanket has its own trick, and in the end the ants carry the sleeping cat away.
  The third star is for never being caught.
- **Eieruhr**, 100 seconds of typing in which every result hatches a chick, twelve
  animals to collect, and seals for whole tables.
- **Wal in Sicht!**, a cartoon whale hunt around 1840, from 8 years on. The captain
  buys a ship, a harpooner and a rowing boat with the first 500 coins. Loading the
  harpoon brings the task, the right whale brings oil to sell, and Moby Dick always
  gets away.
  Up to twenty more ships bring coins by themselves while the game is open. Each
  can be upgraded nine times, and every right answer speeds them all up.
  Ten levels, each with its own sea and fleet: the second one costs a million coins,
  each further one a thousand times as much, and so do prices and income in it.
- Music with a band: bass, drums and plucked chords in five styles.
- Shared trainer: missed facts come back after a few tasks, wobbly ones more
  often than known ones.

### Fixed

- **Popcorn**: the numbers on the plates and the names of the floors could stay
  away in WebKit, so that nobody could answer. Text that cannot be seen yet is
  no longer drawn.
- On a bad connection the page stayed empty until the font had arrived. Now it
  waits 2.5 seconds at most and goes on with another font.
- Phones 320 pixels wide: in **Rolle, Kloß!** the arrows beside the dumpling
  and, after a long way, the pause button stuck out of the picture, in
  **Eieruhr** the eggs stuck out of their box. On small phones held sideways
  "Gemütlich" fits into its button again, and in **Krümelklau** the names of
  the blankets no longer run into each other.
- **Rolle, Kloß!**: a touch right on a plate takes its number, also when the
  plate is already in the middle of the picture, where one jumps. Before, the
  dumpling jumped and the right answer could count as a mistake.
- **Popcorn**: turning the phone during a task no longer hides the numbers.
  "Los geht’s" in a tab opened earlier goes on from the floor reached meanwhile
  instead of starting again; only "Von vorn anfangen" does that.
- **Eieruhr** and **Krümelklau** save records, seals, stars and ants before the
  celebration, so leaving during it loses nothing.
- **Naschgarten**: a mistake stays with its bed. Leaving and coming back no
  longer counts it again or brings the whole harvest. With two tabs open, only
  the bed and the price on the screen are gathered and paid.
- A missed task no longer comes back after its table was switched off.
