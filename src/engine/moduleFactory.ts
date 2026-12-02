import { nanoid } from 'nanoid';
import type { Fill, Module, Palette, GeneratorKind } from '../types';
import { SeededRandom } from './random';

const GENERATOR_KINDS: GeneratorKind[] = [
  'gradient-field',
  'noise',
  'dot-grid',
  'pixel-matrix',
  'ascii',
  'voronoi',
  'flow-field',
  'contour',
  'wave-interference',
  'cellular-automata',
  'particles',
  'line-pattern',
];

export function randomColorFill(rng: SeededRandom, palette: Palette | null): Fill {
  const color = palette ? rng.pick(palette.colors) : `hsl(${rng.int(0, 359)} 70% 55%)`;
  return { kind: 'color', color };
}

export function randomGradientFill(rng: SeededRandom, palette: Palette | null): Fill {
  const colors = palette ? palette.colors : [`hsl(${rng.int(0, 359)} 70% 55%)`, `hsl(${rng.int(0, 359)} 70% 55%)`];
  const stopCount = rng.int(2, Math.min(4, Math.max(2, colors.length)));
  const picked = rng.shuffle(colors).slice(0, stopCount);
  return {
    kind: 'gradient',
    angle: rng.int(0, 359),
    stops: picked.map((color, i) => ({ offset: stopCount === 1 ? 0 : i / (stopCount - 1), color })),
  };
}

export function randomGeneratorFill(rng: SeededRandom, palette: Palette | null): Fill {
  const generator = rng.pick(GENERATOR_KINDS);
  return {
    kind: 'generator',
    generator,
    seed: rng.int(0, 1_000_000),
    paletteId: palette?.id ?? null,
    params: {
      scale: rng.range(0.3, 3),
      density: rng.range(0.2, 1),
      speed: rng.range(0.1, 1.5),
      contrast: rng.range(0.4, 1.4),
    },
  };
}

export function randomMediaFill(rng: SeededRandom, mediaIds: string[], kind: 'image' | 'video'): Fill | null {
  if (mediaIds.length === 0) return null;
  const mediaId = rng.pick(mediaIds);
  const crop = { x: rng.range(0, 0.15), y: rng.range(0, 0.15), w: rng.range(0.7, 1), h: rng.range(0.7, 1) };
  if (kind === 'video') {
    return { kind: 'video', mediaId, crop, playbackRate: 1, startOffset: 0, loop: true, direction: 1, muted: true };
  }
  return { kind: 'image', mediaId, crop };
}

export function makeModule(partial: Partial<Module> & Pick<Module, 'x' | 'y' | 'w' | 'h'>, index = 0): Module {
  return {
    id: nanoid(10),
    name: `Module ${index + 1}`,
    rotation: 0,
    opacity: 1,
    blendMode: 'normal',
    zIndex: index,
    locked: false,
    visible: true,
    fill: { kind: 'color', color: '#1a1a1a' },
    effects: [],
    motion: [],
    ...partial,
  };
}

export interface FillPickWeights {
  color: number;
  gradient: number;
  generator: number;
  image: number;
  video: number;
}

export const DEFAULT_FILL_WEIGHTS: FillPickWeights = { color: 0.3, gradient: 0.2, generator: 0.3, image: 0.15, video: 0.05 };

export function randomFill(rng: SeededRandom, opts: { palette: Palette | null; imageIds: string[]; videoIds: string[]; weights?: FillPickWeights }): Fill {
  const weights = opts.weights ?? DEFAULT_FILL_WEIGHTS;
  const entries: [string, number][] = [
    ['color', weights.color],
    ['gradient', weights.gradient],
    ['generator', weights.generator],
    ['image', opts.imageIds.length ? weights.image : 0],
    ['video', opts.videoIds.length ? weights.video : 0],
  ];
  const total = entries.reduce((s, [, w]) => s + w, 0) || 1;
  let roll = rng.range(0, total);
  for (const [kind, w] of entries) {
    if (roll < w) {
      switch (kind) {
        case 'color':
          return randomColorFill(rng, opts.palette);
        case 'gradient':
          return randomGradientFill(rng, opts.palette);
        case 'generator':
          return randomGeneratorFill(rng, opts.palette);
        case 'image':
          return randomMediaFill(rng, opts.imageIds, 'image') ?? randomColorFill(rng, opts.palette);
        case 'video':
          return randomMediaFill(rng, opts.videoIds, 'video') ?? randomColorFill(rng, opts.palette);
      }
    }
    roll -= w;
  }
  return randomColorFill(rng, opts.palette);
}
