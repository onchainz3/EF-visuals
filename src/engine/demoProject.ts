import { nanoid } from 'nanoid';
import type { MediaAsset, Project } from '../types';
import { BUILTIN_PALETTES, clonePalette } from './palettes';
import { CANVAS_PRESETS } from './canvasPresets';
import { generateLayout, DEFAULT_LAYOUT_PARAMS } from './layoutGenerators';
import { makeModule } from './moduleFactory';

/**
 * Ships with the app so the canvas is never empty on first load. Uses only
 * procedural fills (no bundled photography), demonstrating gradients, a
 * pixel matrix, dot grid, noise field and solid colour blocks together,
 * with the technical overlay turned on.
 */
export function buildDemoProject(): { project: Project; media: Record<string, MediaAsset> } {
  const preset = CANVAS_PRESETS['landscape-1080p'];
  const layout = { ...DEFAULT_LAYOUT_PARAMS, seed: 4242, algorithm: 'editorial' as const, moduleCount: 8 };
  const geometry = generateLayout(layout, preset.width, preset.height);
  const palette = clonePalette(BUILTIN_PALETTES[0]);

  const generatorSequence = ['gradient-field', 'pixel-matrix', 'dot-grid', 'noise'] as const;

  const modules = geometry.map((g, i) => {
    if (i % 3 === 0) {
      return makeModule(
        {
          x: g.x,
          y: g.y,
          w: g.w,
          h: g.h,
          zIndex: g.zIndex,
          fill: { kind: 'color', color: palette.colors[i % palette.colors.length] },
        },
        i,
      );
    }
    if (i % 3 === 1) {
      return makeModule(
        {
          x: g.x,
          y: g.y,
          w: g.w,
          h: g.h,
          zIndex: g.zIndex,
          fill: {
            kind: 'gradient',
            angle: (i * 47) % 360,
            stops: [
              { offset: 0, color: palette.colors[i % palette.colors.length] },
              { offset: 1, color: palette.colors[(i + 2) % palette.colors.length] },
            ],
          },
        },
        i,
      );
    }
    const generator = generatorSequence[i % generatorSequence.length];
    return makeModule(
      {
        x: g.x,
        y: g.y,
        w: g.w,
        h: g.h,
        zIndex: g.zIndex,
        fill: {
          kind: 'generator',
          generator,
          seed: 1000 + i,
          paletteId: palette.id,
          params: { scale: 1, density: 0.6, speed: 0.4, contrast: 1 },
        },
      },
      i,
    );
  });

  const project: Project = {
    id: nanoid(10),
    name: 'FIELD — demonstration',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    canvas: { presetId: 'landscape-1080p', width: preset.width, height: preset.height, backgroundColor: '#F5F1EA' },
    modules,
    palettes: BUILTIN_PALETTES.map((p) => clonePalette(p)),
    activePaletteId: palette.id,
    layout,
    animation: {
      mode: 'organicFlow',
      speed: 0.6,
      intensity: 0.5,
      frequency: 1,
      stagger: 0.08,
      easing: 'easeInOutCubic',
      synchronized: false,
      fps: 30,
      durationSeconds: 8,
      seamlessLoop: true,
    },
    overlay: {
      enabled: true,
      density: 0.4,
      opacity: 0.7,
      thickness: 1,
      color: '#1A1A1A',
      visibleKinds: ['line', 'anchor', 'moduleId', 'coordinates', 'crosshair'],
    },
    lockedModuleIds: [],
  };

  return { project, media: {} };
}
