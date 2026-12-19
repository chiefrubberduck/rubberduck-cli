# changelog

## 0.2.0 — the duck becomes chief

- **the pond spirit** (`--style spirit`): not a toy, not a cartoon — a
  pond spirit. only the posture is borrowed (front-facing, seated,
  eyes closed, wings folded in prayer, head bowed); everything else
  is new. one continuous teardrop form of warm light and mist, pale
  gold against indigo darkness, edges dissolving, risograph grain.
  no outline, no bill — two eye arcs and a beak's shadow. the folded
  wings enclose a seed of light at the chest. the halo is the moon:
  a pale disc behind the head, the duck in eclipse, enso rings
  expanding from its base.
- **higher definition**: rendered at 2× supersampling and
  anti-aliased down into truecolor quadrant blocks (2×2 subpixels per
  cell, doubling horizontal resolution; `--blocks half` for fonts
  without quadrant glyphs). the pilgrim sprite bake is twice as fine
  (1.5-unit grid, scanline fill + stamped strokes), the duck sits
  larger in a taller frame, and the waterline dropped so the chief
  gets the sky.
- at 777 squeezes the duck radiates and the moon brightens
  (`--golden`).
- **the world, repainted**: deeper cinematic palettes — indigo night,
  amber dawn, mist on the water, layered hills, fog banks, pigment
  grain, a vignette. the moon sits behind the duck's head like a halo.
- **seasons**: spring petals, summer fireflies, autumn leaves,
  winter snow, following the calendar or `--season NAME`. reeds bend
  in the wind; shooting stars at dusk and night.
- **friends**: a duckling follows in the wake; a frog visits the
  lotus pad now and then and says nothing, wisely.
- **the pond remembers**: persistent state in
  `~/.chiefrubberduck/state.json` — visits, squeezes, feeds, pebbles,
  sit minutes, streaks — growing an enlightenment level from
  duckling to chief. see `--stats`.
- **new keys**: `e` feed a crumb, `p` throw a pebble,
  `↓` dip. swimming has momentum and a wake. there is also a code:
  ↑↑↓↓←→←→ba.
- **golden minute**: at 7:07, morning or evening, the duck radiates.
- **`--watch`**: the duck celebrates git commits in the current
  directory with a hop and a spin.
- **wisdom**: pool more than doubled; lines now notice the scene,
  the season, and the golden minute.
- `--version` added. zero dependencies, as always.
- **`--style`**: four chiefs, one pond. `pilgrim` (default) is the
  animated henro duck from pilgrimapp.org/walk — straw kasa hat with
  weave, staff with bell, swinging paper lantern, gassho prayer
  wings, tabi feet — rasterized from the same SVG paths and
  gradients into truecolor quadrant blocks over the spirit environment:
  deep indigo-teal pond, moon in eclipse behind the head, enso rings,
  mist, grain. the lantern swings, the bell sways, the closed eyes
  peek open now and then. `chief` is the still icon copied pixel for
  pixel; `matte` is the classic meditating duck drawn in matte muted
  golds; `spirit` is the pond spirit of light and mist. all features
  shared.

## 0.1.0 — the duck arrives

- a meditating rubber duck for your terminal: bobbing beside your ai
  coding harness, ferrying souls across the ocean of maya (and bugs).
- scenes that follow your clock, squeeze/swim/spin/sit, wisdom
  bubbles, `--wisdom`, `--say`, `--sit`, `--statusline`, `--mcp`.
