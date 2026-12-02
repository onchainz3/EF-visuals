import { SeededRandom } from './random';
import type { LayoutAlgorithm, LayoutParams } from '../types';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface GeneratedGeometry extends Rect {
  rotation: number;
  zIndex: number;
}

/**
 * Recursively splits `rect` into `count` pieces via binary space partition.
 * `biasH`/`biasV` push split lines off-centre (toward the left/top when
 * negative, right/bottom when positive) so the result reads as composed
 * rather than evenly tiled. `variation` randomises the split ratio itself.
 */
function bspSplit(rect: Rect, count: number, rng: SeededRandom, opts: { biasH: number; biasV: number; variation: number; gutter: number }): Rect[] {
  if (count <= 1) return [rect];
  const { gutter } = opts;
  // Decide split orientation from the rect's own aspect ratio, so long
  // strips naturally split along their long axis.
  const splitVertical = rect.w / rect.h > 0.9 ? rng.bool(0.5 + clamp(opts.biasH, -0.4, 0.4)) : rect.w >= rect.h;

  const leftCount = Math.max(1, Math.round(count * rng.range(0.35, 0.65)));
  const rightCount = Math.max(1, count - leftCount);

  const baseRatio = leftCount / count;
  const biasAdjust = (splitVertical ? opts.biasH : opts.biasV) * 0.15;
  const variationAdjust = rng.range(-opts.variation, opts.variation) * 0.25;
  const ratio = clamp(baseRatio + biasAdjust + variationAdjust, 0.18, 0.82);

  if (splitVertical) {
    const leftW = Math.max(1, rect.w * ratio - gutter / 2);
    const rightW = Math.max(1, rect.w * (1 - ratio) - gutter / 2);
    const left: Rect = { x: rect.x, y: rect.y, w: leftW, h: rect.h };
    const right: Rect = { x: rect.x + rect.w - rightW, y: rect.y, w: rightW, h: rect.h };
    return [...bspSplit(left, leftCount, rng, opts), ...bspSplit(right, rightCount, rng, opts)];
  } else {
    const topH = Math.max(1, rect.h * ratio - gutter / 2);
    const bottomH = Math.max(1, rect.h * (1 - ratio) - gutter / 2);
    const top: Rect = { x: rect.x, y: rect.y, w: rect.w, h: topH };
    const bottom: Rect = { x: rect.x, y: rect.y + rect.h - bottomH, w: rect.w, h: bottomH };
    return [...bspSplit(top, leftCount, rng, opts), ...bspSplit(bottom, rightCount, rng, opts)];
  }
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function inset(rect: Rect, amount: number): Rect {
  return { x: rect.x + amount, y: rect.y + amount, w: Math.max(1, rect.w - amount * 2), h: Math.max(1, rect.h - amount * 2) };
}

function shrinkTowardCenter(rect: Rect, factor: number): Rect {
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  const w = rect.w * factor;
  const h = rect.h * factor;
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

function applyNegativeSpace(rects: Rect[], negativeSpace: number, rng: SeededRandom): Rect[] {
  // negativeSpace in [0,1]: shrink each rect toward its own centre, more for
  // higher values, with a little per-module jitter so it doesn't read as a
  // uniform zoom.
  if (negativeSpace <= 0) return rects;
  return rects.map((r) => shrinkTowardCenter(r, clamp(1 - negativeSpace * rng.range(0.25, 0.65), 0.25, 1)));
}

function applySizeAndAspectVariation(rects: Rect[], sizeVariation: number, aspectVariation: number, rng: SeededRandom): Rect[] {
  return rects.map((r) => {
    const sizeFactor = 1 + rng.range(-sizeVariation, sizeVariation) * 0.3;
    const aspectShift = rng.range(-aspectVariation, aspectVariation) * 0.35;
    const w = Math.max(8, r.w * sizeFactor * (1 + aspectShift));
    const h = Math.max(8, r.h * sizeFactor * (1 - aspectShift));
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    return { x: cx - w / 2, y: cy - h / 2, w, h };
  });
}

function snapToGrid(rects: Rect[], alignment: number, columns: number, rows: number, canvasW: number, canvasH: number): Rect[] {
  if (alignment <= 0) return rects;
  const cellW = canvasW / columns;
  const cellH = canvasH / rows;
  return rects.map((r) => {
    const snapped: Rect = {
      x: Math.round(r.x / cellW) * cellW,
      y: Math.round(r.y / cellH) * cellH,
      w: Math.round(r.w / cellW) * cellW || cellW,
      h: Math.round(r.h / cellH) * cellH || cellH,
    };
    return {
      x: r.x + (snapped.x - r.x) * alignment,
      y: r.y + (snapped.y - r.y) * alignment,
      w: r.w + (snapped.w - r.w) * alignment,
      h: r.h + (snapped.h - r.h) * alignment,
    };
  });
}

function fragment(rects: Rect[], fragmentation: number, rng: SeededRandom): Rect[] {
  if (fragmentation <= 0) return rects;
  const out: Rect[] = [];
  for (const r of rects) {
    if (rng.bool(fragmentation) && Math.min(r.w, r.h) > 40) {
      const pieces = rng.int(2, 3);
      out.push(...bspSplit(r, pieces, rng, { biasH: 0, biasV: 0, variation: 0.3, gutter: Math.max(2, 4 * fragmentation) }));
    } else {
      out.push(r);
    }
  }
  return out;
}

function withOverlap(rects: Rect[], overlapIntensity: number, rng: SeededRandom): Rect[] {
  if (overlapIntensity <= 0) return rects;
  return rects.map((r) => {
    const growW = r.w * overlapIntensity * rng.range(0.05, 0.22);
    const growH = r.h * overlapIntensity * rng.range(0.05, 0.22);
    return { x: r.x - growW / 2, y: r.y - growH / 2, w: r.w + growW, h: r.h + growH };
  });
}

function assignZIndex(rects: Rect[], layerDepth: number, rng: SeededRandom): GeneratedGeometry[] {
  return rects.map((r, i) => ({
    ...r,
    rotation: 0,
    zIndex: i + Math.round(rng.range(-layerDepth, layerDepth) * 10),
  }));
}

function baseGridRects(params: LayoutParams, canvasW: number, canvasH: number, rng: SeededRandom): Rect[] {
  const working = inset({ x: 0, y: 0, w: canvasW, h: canvasH }, params.margin);
  const count = Math.max(1, params.moduleCount);
  return bspSplit(working, count, rng, {
    biasH: params.horizontalBias,
    biasV: params.verticalBias,
    variation: params.sizeVariation,
    gutter: params.gutter,
  });
}

function editorialRects(params: LayoutParams, canvasW: number, canvasH: number, rng: SeededRandom): Rect[] {
  const working = inset({ x: 0, y: 0, w: canvasW, h: canvasH }, params.margin);
  const heroWide = rng.bool(0.5 + params.horizontalBias * 0.3);
  const heroW = heroWide ? working.w * rng.range(0.55, 0.68) : working.w * rng.range(0.35, 0.48);
  const heroH = heroWide ? working.h * rng.range(0.4, 0.55) : working.h * rng.range(0.55, 0.72);
  const hero: Rect = { x: working.x, y: working.y, w: heroW, h: heroH };

  const remaining = Math.max(0, params.moduleCount - 1);
  const rightCol: Rect = { x: working.x + heroW + params.gutter, y: working.y, w: Math.max(1, working.w - heroW - params.gutter), h: working.h };
  const belowRow: Rect = { x: working.x, y: working.y + heroH + params.gutter, w: heroW, h: Math.max(1, working.h - heroH - params.gutter) };

  const rightCount = Math.max(1, Math.round(remaining * 0.6));
  const belowCount = Math.max(0, remaining - rightCount);

  const rects: Rect[] = [hero];
  if (rightCount > 0) {
    rects.push(...bspSplit(rightCol, rightCount, rng, { biasH: 0, biasV: params.verticalBias, variation: params.sizeVariation, gutter: params.gutter }));
  }
  if (belowCount > 0) {
    rects.push(...bspSplit(belowRow, belowCount, rng, { biasH: params.horizontalBias, biasV: 0, variation: params.sizeVariation, gutter: params.gutter }));
  }
  return rects;
}

function fragmentedStripsRects(params: LayoutParams, canvasW: number, canvasH: number, rng: SeededRandom): Rect[] {
  const working = inset({ x: 0, y: 0, w: canvasW, h: canvasH }, params.margin);
  const horizontal = params.horizontalBias >= params.verticalBias;
  const stripCount = Math.max(1, Math.round(params.rows || params.moduleCount));
  const strips: Rect[] = [];
  let cursor = 0;
  const weights = Array.from({ length: stripCount }, () => rng.range(0.6, 1.4));
  const total = weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < stripCount; i++) {
    const frac = weights[i] / total;
    if (horizontal) {
      const h = working.h * frac;
      strips.push({ x: working.x, y: working.y + cursor, w: working.w, h: Math.max(1, h - params.gutter) });
      cursor += h;
    } else {
      const w = working.w * frac;
      strips.push({ x: working.x + cursor, y: working.y, w: Math.max(1, w - params.gutter), h: working.h });
      cursor += w;
    }
  }
  return fragment(strips, Math.max(params.fragmentation, 0.35), rng);
}

function overlappingMosaicRects(params: LayoutParams, canvasW: number, canvasH: number, rng: SeededRandom): Rect[] {
  const centerX = canvasW * (0.5 + params.horizontalBias * 0.25);
  const centerY = canvasH * (0.5 + params.verticalBias * 0.25);
  const rects: Rect[] = [];
  for (let i = 0; i < params.moduleCount; i++) {
    const w = canvasW * rng.range(0.14, 0.14 + 0.3 * (0.4 + params.sizeVariation));
    const h = canvasH * rng.range(0.14, 0.14 + 0.3 * (0.4 + params.sizeVariation));
    const x = clamp(rng.gaussian(centerX, canvasW * 0.28), -w * 0.2, canvasW - w * 0.8);
    const y = clamp(rng.gaussian(centerY, canvasH * 0.28), -h * 0.2, canvasH - h * 0.8);
    rects.push({ x, y, w, h });
  }
  return withOverlap(rects, Math.max(params.overlapIntensity, 0.4), rng);
}

function sparseArchiveRects(params: LayoutParams, canvasW: number, canvasH: number, rng: SeededRandom): Rect[] {
  const sparse: LayoutParams = { ...params, negativeSpace: Math.max(params.negativeSpace, 0.55), margin: Math.max(params.margin, canvasW * 0.06) };
  const rects = baseGridRects(sparse, canvasW, canvasH, rng);
  return applyNegativeSpace(rects, sparse.negativeSpace, rng);
}

function denseCollageRects(params: LayoutParams, canvasW: number, canvasH: number, rng: SeededRandom): Rect[] {
  const dense: LayoutParams = { ...params, moduleCount: Math.max(params.moduleCount, 10), margin: Math.min(params.margin, canvasW * 0.02), gutter: Math.min(params.gutter, 4) };
  let rects = baseGridRects(dense, canvasW, canvasH, rng);
  rects = fragment(rects, Math.max(params.fragmentation, 0.5), rng);
  return rects;
}

function freeformGeometricRects(params: LayoutParams, canvasW: number, canvasH: number, rng: SeededRandom): Rect[] {
  const rects: Rect[] = [];
  for (let i = 0; i < params.moduleCount; i++) {
    const w = canvasW * rng.range(0.08, 0.1 + 0.4 * (0.3 + params.sizeVariation));
    const aspect = 1 + rng.range(-params.aspectVariation, params.aspectVariation);
    const h = clamp(w * aspect, 12, canvasH * 0.9);
    const x = rng.range(-w * 0.1, canvasW - w * 0.9) + canvasW * params.horizontalBias * 0.1;
    const y = rng.range(-h * 0.1, canvasH - h * 0.9) + canvasH * params.verticalBias * 0.1;
    rects.push({ x, y, w, h });
  }
  return rects;
}

export function generateLayout(rawParams: LayoutParams, canvasW: number, canvasH: number): GeneratedGeometry[] {
  const rng = new SeededRandom(rawParams.seed);
  const densityFactor = clamp(0.4 + rawParams.density * 0.9, 0.3, 1.6);
  const params: LayoutParams = { ...rawParams, moduleCount: Math.max(1, Math.round(rawParams.moduleCount * densityFactor)) };
  const algorithms: Record<LayoutAlgorithm, () => Rect[]> = {
    asymmetricalGrid: () => applyNegativeSpace(applySizeAndAspectVariation(baseGridRects(params, canvasW, canvasH, rng), params.sizeVariation, params.aspectVariation, rng), params.negativeSpace, rng),
    editorial: () => applyNegativeSpace(editorialRects(params, canvasW, canvasH, rng), params.negativeSpace * 0.5, rng),
    fragmentedStrips: () => fragmentedStripsRects(params, canvasW, canvasH, rng),
    overlappingMosaic: () => overlappingMosaicRects(params, canvasW, canvasH, rng),
    sparseArchive: () => sparseArchiveRects(params, canvasW, canvasH, rng),
    denseCollage: () => denseCollageRects(params, canvasW, canvasH, rng),
    freeformGeometric: () => freeformGeometricRects(params, canvasW, canvasH, rng),
  };

  let rects = algorithms[params.algorithm]();
  rects = snapToGrid(rects, params.gridAlignment, Math.max(1, params.columns), Math.max(1, params.rows), canvasW, canvasH);
  if (params.algorithm !== 'overlappingMosaic') {
    rects = withOverlap(rects, params.overlapIntensity * 0.4, rng);
  }

  const geometry = assignZIndex(rects, params.layerDepth, rng);

  if (params.algorithm === 'freeformGeometric') {
    return geometry.map((g) => ({ ...g, rotation: rng.range(-params.fragmentation * 8, params.fragmentation * 8) }));
  }
  return geometry;
}

export const LAYOUT_ALGORITHM_LABELS: Record<LayoutAlgorithm, string> = {
  asymmetricalGrid: 'Asymmetrical modular grid',
  editorial: 'Editorial composition',
  fragmentedStrips: 'Fragmented image strips',
  overlappingMosaic: 'Overlapping mosaic',
  sparseArchive: 'Sparse scientific archive',
  denseCollage: 'Dense computational collage',
  freeformGeometric: 'Freeform geometric composition',
};

export const DEFAULT_LAYOUT_PARAMS: LayoutParams = {
  seed: 1,
  algorithm: 'asymmetricalGrid',
  moduleCount: 9,
  columns: 6,
  rows: 4,
  density: 0.6,
  negativeSpace: 0.15,
  gridAlignment: 0.3,
  sizeVariation: 0.4,
  aspectVariation: 0.3,
  horizontalBias: 0,
  verticalBias: 0,
  overlapIntensity: 0.1,
  layerDepth: 0.3,
  fragmentation: 0.2,
  margin: 48,
  gutter: 12,
};
