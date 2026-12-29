# Changelog

## Unreleased

NexNex is a new game. The prototype with its sample map, Rapier and
`bevy_ecs_ldtk` is gone.

- One idea carries it: trade places with everything that glows. Lanterns,
  crates, enemies, moths and sparks all answer to the same key.
- Nine levels in three places, from first steps to a last fight, with lamps to
  return to, 24 stars, glimmers to collect and an ending.
- New look: parallax night forest, ruins and embers, soft pools of light,
  particles, and an animated fox. New music and sounds.
- Title, level selection, pause, results, volume, German and English, saved
  progress, gamepad support.
- Movement with coyote time, buffered presses, variable jump height and corner
  forgiveness.
- Levels can be edited in LDtk or as text. A solver finds a way through each
  level with all stars; tests replay these runs.
- Pauses when the window loses the focus or the gamepad drops out.
- Says so when a file is missing or the browser lacks WebGL 2, instead of
  showing an empty screen. Progress that cannot be read is put aside, not lost.
- Several windows can be open at once: they store one after the other, so no win
  is lost, and changing one setting leaves the others alone.
- Runs in the browser, see the README.
- Bevy 0.20.1. The vendored `parry2d` is no longer needed.
- All pictures, sounds and fonts now have a clear free licence, see CREDITS.md.

## Before the rework

These notes are about the old prototype.

- Let the player jump from the ground again. Entities scaled by LDtk got a foot
  sensor that was scaled twice and hung above their feet, so the shipped player
  (scale 0.75) never counted as grounded and could only jump off ladders.

- Build the LDtk restart transform with only the authored Player's definition,
  avoiding a map of unrelated entity definitions.

- Refresh grounded state only when a foot sensor's contacts change after
  initialization, including when a supporting collider is removed.

- Restore gravity held at zero by climbing to its saved scale on restart.
  Preserve standing gravity and gravity already set by another feature.

- Retire ladder contacts and queued starts when the ladder's collider is
  removed, including removal and reinsertion within one update. Give the
  replacement a new Rapier collider so an overlapping climber gets fresh contact
  on the next physics step.

- Rebuild missing generated wall colliders even when valid layer inputs are
  unchanged. Defer repairs for malformed layers until their grids are valid.

- Reconcile wall colliders when a layer's parent gains or loses its level
  marker, keeping collider IDs in unaffected layers.

- Refuse wall grids outside the level-local coordinate range that preserves
  half-pixel collider precision. Rejected reloads keep the last good geometry.

- Reconcile wall colliders when a tile loses or regains its grid coordinates or
  parent, preserving collider IDs in unaffected layers.

- Index generated wall colliders by source layer once per reload pass for
  replacement and retirement. Unchanged or invalid layers retain their
  existing colliders.

- Stream wall plates through the rectangle merger one row at a time, retaining
  at most two rows and preserving collider geometry and order.

- Skip building the loaded-transform index while the player remains inside the
  selected level.

- Restore the latest nonzero gravity scale on climbing exit when a ladder
  contact change reapplies the zero-gravity override.

- Keep the last valid camera fit when an authored level's pixel width or
  height is zero or negative.

- Publish camera fit changes only when the projection or pose changes, with
  movement still visible to projection updates and frustum culling in the same frame.

- Avoid publishing identical climbing gravity values during contact changes or
  when restoring an already-zero base gravity.

- Mark ladder contact sets changed only when adding or removing a contact,
  including cleanup of despawned ladders.

- Mark the player's `Climber` changed only when its climbing state changes,
  instead of on every movement update.

- Restrict level fitting to the platformer camera so additional cameras keep
  their own projections and transforms.

- Clear stale ground contacts and ignore queued starts when a supporting
  collider is removed and reinserted within one update. Accept fresh starts
  from later physics steps.

- Find the restart spawn in one authored-order pass and refuse a second Player
  immediately. Reuse the first spawn's level and layer for its coordinates.
- Size ladder sensors from their authored LDtk layer grid rather than assuming
  16 pixels, preserving real climb coverage without reaching adjacent cells.
- Cache validated patrol cycle lengths with immutable route points at construction
  and replacement; reuse them at arrivals while retaining residual travel and
  endpoint behavior across frame partitions.

- Index loaded level transforms once per selection pass, keeping current-level
  preference, authored overlap order and half-open world-space bounds.
- Bind climbing gravity ownership to each inserted GravityScale generation,
  including replacement and same-frame removal/reinsertion; restore only the
  new base without recreating missing components or entities.

- Admit positive patrol layer/entity geometry, checked pixel extents and coordinate
  conversion before constructing routes. Use widened integer point adjustments
  to avoid overflow, saturation and premature float rounding; refuse a bad mob's
  route with one warning while retaining stationary behavior and valid siblings.
- Collapse consecutive identical authored patrol points once at construction;
  stationary routes retain one point for constant update work, while A-B-A
  revisits preserve travel across frame partitions.

- Index ground sensors by owner once per update for linear average ownership
  work during bulk load/resize, preserving equal geometry and contact retirement.

- Restore the pre-climb gravity scale when Climber is removed or climbing ends;
  preserve unrelated gravity overrides and retire ownership on despawn/readdition.
- Refuse overflowing or malformed restart geometry before resetting any player
  state or scheduling level respawn, with one warning per restart attempt.
- Fix collider/foot-sensor reinsertion: retire removed Collider handles even
  within one frame, and backport Parry's partial-root BVH cleanup to prevent
  `key not present` after removing and restoring the pair. A deterministic
  three-collider regression verifies repeated cycles, backend ownership,
  stale-contact rejection and renewed grounding.
- Retire owned ground sensors when Collider or GroundDetection disappears,
  including removal/reinsertion within one frame; clear surviving grounded state
  and ignore queued contacts for retired sensors.
- Admit wall grid work (at most 1,000,000 cells) and checked pixel coordinates
  before replacing live geometry; use widened center/extent arithmetic and
  retain the last valid collisions on refusal.
- Use per-row hashed plate membership for linear average merge work, retaining
  ordered rectangle assembly and exact tile coverage.

- Keep mobs stationary when authored patrol data is missing, wrongly typed or
  contains null points; valid sibling entities continue loading.
- Preserve patrol travel beyond waypoints, including multiple corners and full
  cycles in one physics step, independently of frame partitioning.
- Give ladder climbing precedence over ArrowUp's grounded jump shortcut;
  Space still jumps off, including simultaneous climb/jump input.
- Refresh the player's owned foot sensor when cuboid geometry changes, clear
  stale ground contacts and remove the sensor for unsupported shapes; unchanged
  geometry keeps its sensor and returning to a cuboid restores detection.
- Stabilize patrol direction at exact turnaround times despite small floating
  point differences between frame partitions.
