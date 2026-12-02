import { nanoid } from 'nanoid';
import type { Effect, EffectKind, MediaAsset, Project } from '../types';
import { BUILTIN_PALETTES, clonePalette } from './palettes';
import { CANVAS_PRESETS } from './canvasPresets';
import { generateLayout, DEFAULT_LAYOUT_PARAMS } from './layoutGenerators';
import { makeModule } from './moduleFactory';
import { colorToParam, defaultEffectParams } from './effects';

function effect(kind: EffectKind, amount: number, paramOverrides: Record<string, number> = {}): Effect {
  return { id: nanoid(8), kind, enabled: true, amount, params: { ...defaultEffectParams(kind), ...paramOverrides }, animated: false, animationSpeed: 1 };
}

/**
 * Ships with the app so the canvas is never empty on first load. Built
 * entirely from procedural fills run through false-colour/duotone/thermal
 * effects and the technical annotation overlay — the specimen-catalogue,
 * nature-and-computation look the tool is built around, without bundling
 * any third-party photography.
 */
export function buildDemoProject(): { project: Project; media: Record<string, MediaAsset> } {
  const preset = CANVAS_PRESETS['landscape-1080p'];
  const layout = { ...DEFAULT_LAYOUT_PARAMS, seed: 4242, algorithm: 'editorial' as const, moduleCount: 7, negativeSpace: 0.2 };
  const geometry = generateLayout(layout, preset.width, preset.height);
  const palette = clonePalette(BUILTIN_PALETTES.find((p) => p.id === 'specimen')!);
  const [maroonDark, nearBlack, lavender, teal, coral] = palette.colors;

  const generatorSequence = ['flow-field', 'voronoi', 'noise', 'cellular-automata', 'dot-grid'] as const;
  const effectSequence: Effect[][] = [
    [effect('duotone', 0.95, { colorA: colorToParam(nearBlack), colorB: colorToParam(coral) })],
    [effect('thermal', 0.85)],
    [effect('falseColor', 0.9, { colorA: colorToParam(maroonDark), colorB: colorToParam(teal), colorC: colorToParam(lavender) })],
    [effect('duotone', 0.9, { colorA: colorToParam(maroonDark), colorB: colorToParam(lavender) }), effect('grain', 0.25)],
  ];

  const modules = geometry.map((g, i) => {
    const base = { x: g.x, y: g.y, w: g.w, h: g.h, zIndex: g.zIndex };
    if (i % 4 === 0) {
      return makeModule({ ...base, name: `Specimen block ${i + 1}`, fill: { kind: 'color', color: i % 8 === 0 ? maroonDark : nearBlack } }, i);
    }
    const generator = generatorSequence[i % generatorSequence.length];
    return makeModule(
      {
        ...base,
        name: `Specimen ${i + 1}`,
        fill: { kind: 'generator', generator, seed: 1000 + i * 37, paletteId: palette.id, params: { scale: 1, density: 0.55, speed: 0.35, contrast: 1.1 } },
        effects: effectSequence[i % effectSequence.length].map((e) => ({ ...e, id: nanoid(8) })),
      },
      i,
    );
  });

  const project: Project = {
    id: nanoid(10),
    name: 'FIELD — demonstration',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    canvas: { presetId: 'landscape-1080p', width: preset.width, height: preset.height, backgroundColor: '#0D0509' },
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
      density: 0.35,
      opacity: 0.55,
      thickness: 1,
      color: lavender,
      visibleKinds: ['constructionGrid', 'anchor', 'coordinates', 'moduleId', 'figureNumber', 'line'],
    },
    lockedModuleIds: [],
  };

  return { project, media: {} };
}
