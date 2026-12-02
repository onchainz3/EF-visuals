# FIELD — Generative Visual Composition Studio

A browser-based creative coding tool for building experimental static and
animated visual compositions: a hybrid between a generative art tool, an
editorial design system, a motion graphics editor and a modular composition
engine.

## Status

**Phase 1 (this commit):** composition canvas, media uploads, layer editing,
seeded generative layout engine, colour palette system, and static export —
all functional, not a mockup.

- Rectangular/square modules with independent position, size, rotation,
  opacity, blend mode, fill (colour / gradient / procedural generator /
  image / video with crop), layering and locking.
- Select, drag, resize, duplicate, delete, lock, reorder modules directly on
  the canvas; full undo/redo.
- Seeded procedural layout engine with 7 algorithms (asymmetrical grid,
  editorial, fragmented strips, overlapping mosaic, sparse archive, dense
  collage, freeform geometric) and global controls (density, negative space,
  bias, overlap, fragmentation, margins/gutters, etc). Lock modules to keep
  them while regenerating the rest.
- 12 built-in procedural generators (gradient field, noise, dot grid, pixel
  matrix, ASCII, Voronoi, flow field, contour, wave interference, cellular
  automata, particles, line pattern), all seeded and parametric.
- Media library: drag-and-drop image/video upload, thumbnails, click to
  assign to selected modules or distribute randomly across the composition.
- Colour palette system with 5 built-in palettes (Spectral, Botanical,
  Microscopic, Thermal, Monochromatic), per-colour locking, hex import.
- Static export to PNG / JPEG / WebP at the live canvas size or a preset
  (1080p landscape/portrait, square, editorial portrait, 4:3, 4K, custom).
- Projects (including media) persist locally via IndexedDB — Save/Open.

**Not yet built** (later phases per the original brief): visual processing
effects on media (pixelate/ASCII/halftone/etc.), the technical
annotation/overlay system, the animation & motion engine, the timeline, and
animated (WebM/MP4/GIF) export. The data model already has placeholders for
all of these (`Effect`, `MotionBehavior`, `OverlaySettings`,
`AnimationSettings` in `src/types/index.ts`) so they slot in without a
redesign.

## Stack

React + TypeScript + Vite, PixiJS (WebGL) for rendering, Zustand for state,
IndexedDB (via `idb`) for persistence.

## Development

```bash
npm install
npm run dev
```

## Architecture

```
src/
  types/            Core data model (Project, Module, Fill, Effect, ...)
  engine/            Rendering + generative logic, framework-agnostic
    pixiRenderer.ts    Syncs Project.modules -> PixiJS scene graph
    layoutGenerators.ts  Seeded layout algorithms
    generators.ts      Procedural canvas-2D pattern generators
    moduleFactory.ts   Random fill/module creation helpers
    palettes.ts, canvasPresets.ts, random.ts, viewTransform.ts, mediaIngest.ts
  store/useStore.ts  Zustand store: project state, selection, history
  persistence/db.ts  IndexedDB project + media save/load
  export/            Static image export
  ui/                React components (canvas, panels, dialogs)
```

The rendering engine (`src/engine`) only depends on the data model in
`src/types` — it has no React imports — so it can be driven from anywhere
(the UI, a future headless batch-export script, tests) without changes.
