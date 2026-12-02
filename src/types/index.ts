// Core data model for FIELD. Kept as plain, serialisable JSON so projects
// can round-trip through IndexedDB and the undo/redo history without any
// class instances or engine references leaking into state.

export type BlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'hard-light'
  | 'soft-light'
  | 'difference'
  | 'exclusion';

export type FillKind = 'color' | 'gradient' | 'image' | 'video' | 'generator';

export interface SolidFill {
  kind: 'color';
  color: string;
}

export interface GradientStop {
  offset: number; // 0..1
  color: string;
}

export interface GradientFill {
  kind: 'gradient';
  angle: number; // degrees
  stops: GradientStop[];
}

export interface ImageFill {
  kind: 'image';
  mediaId: string;
  /** Crop rect in normalised 0..1 source-image space. */
  crop: { x: number; y: number; w: number; h: number };
}

export interface VideoFill {
  kind: 'video';
  mediaId: string;
  crop: { x: number; y: number; w: number; h: number };
  playbackRate: number;
  startOffset: number; // seconds
  loop: boolean;
  direction: 1 | -1;
  muted: boolean;
}

export type GeneratorKind =
  | 'gradient-field'
  | 'noise'
  | 'dot-grid'
  | 'pixel-matrix'
  | 'ascii'
  | 'voronoi'
  | 'flow-field'
  | 'contour'
  | 'wave-interference'
  | 'cellular-automata'
  | 'particles'
  | 'line-pattern';

export interface GeneratorFill {
  kind: 'generator';
  generator: GeneratorKind;
  seed: number;
  params: Record<string, number>;
  paletteId: string | null;
}

export type Fill = SolidFill | GradientFill | ImageFill | VideoFill | GeneratorFill;

export type EffectKind =
  | 'pixelate'
  | 'ascii'
  | 'dotMatrix'
  | 'halftone'
  | 'dither'
  | 'posterize'
  | 'duotone'
  | 'falseColor'
  | 'thermal'
  | 'chromaticAberration'
  | 'edgeDetect'
  | 'contour'
  | 'motionBlur'
  | 'grain'
  | 'threshold'
  | 'invert'
  | 'displacement'
  | 'scanlines'
  | 'rgbSplit';

export interface Effect {
  id: string;
  kind: EffectKind;
  enabled: boolean;
  amount: number; // 0..1 master intensity
  params: Record<string, number>;
  animated: boolean;
  animationSpeed: number;
}

export type MotionBehaviorKind =
  | 'appearDisappear'
  | 'fade'
  | 'expandContract'
  | 'slide'
  | 'maskReveal'
  | 'cropScale'
  | 'morphDimensions'
  | 'imageTransition'
  | 'pixelSizeAnim'
  | 'patternDensityAnim'
  | 'colorMapAnim'
  | 'opacityAnim'
  | 'fragment';

export interface MotionBehavior {
  id: string;
  kind: MotionBehaviorKind;
  speed: number;
  intensity: number;
  frequency: number;
  stagger: number;
  easing: Easing;
  enabled: boolean;
}

export type Easing =
  | 'linear'
  | 'easeInQuad'
  | 'easeOutQuad'
  | 'easeInOutQuad'
  | 'easeInCubic'
  | 'easeOutCubic'
  | 'easeInOutCubic'
  | 'easeOutElastic';

export interface Module {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number; // degrees
  opacity: number; // 0..1
  blendMode: BlendMode;
  zIndex: number;
  locked: boolean;
  visible: boolean;
  fill: Fill;
  effects: Effect[];
  motion: MotionBehavior[];
}

export interface Palette {
  id: string;
  name: string;
  colors: string[];
  lockedIndices: number[];
  builtin: boolean;
}

export interface MediaAsset {
  id: string;
  name: string;
  type: 'image' | 'video';
  mimeType: string;
  /** Object URL, valid for this session. Re-created from the stored Blob on load. */
  url: string;
  width: number;
  height: number;
  duration?: number;
}

export type AnnotationKind =
  | 'line'
  | 'bezier'
  | 'anchor'
  | 'marker'
  | 'coordinates'
  | 'figureNumber'
  | 'moduleId'
  | 'gridIntersection'
  | 'crosshair'
  | 'label'
  | 'constructionGrid';

export interface OverlaySettings {
  enabled: boolean;
  density: number;
  opacity: number;
  thickness: number;
  color: string;
  visibleKinds: AnnotationKind[];
}

export type LayoutAlgorithm =
  | 'asymmetricalGrid'
  | 'editorial'
  | 'fragmentedStrips'
  | 'overlappingMosaic'
  | 'sparseArchive'
  | 'denseCollage'
  | 'freeformGeometric';

export interface LayoutParams {
  seed: number;
  algorithm: LayoutAlgorithm;
  moduleCount: number;
  columns: number;
  rows: number;
  density: number;
  negativeSpace: number;
  gridAlignment: number; // 0 = free, 1 = snapped
  sizeVariation: number;
  aspectVariation: number;
  horizontalBias: number; // -1..1
  verticalBias: number; // -1..1
  overlapIntensity: number;
  layerDepth: number;
  fragmentation: number;
  margin: number;
  gutter: number;
}

export type AnimationMode =
  | 'none'
  | 'breathingGrid'
  | 'livingArchive'
  | 'signalInterference'
  | 'organicFlow'
  | 'editorialSequence'
  | 'controlledChaos';

export interface AnimationSettings {
  mode: AnimationMode;
  speed: number;
  intensity: number;
  frequency: number;
  stagger: number;
  easing: Easing;
  synchronized: boolean;
  fps: number;
  durationSeconds: number;
  seamlessLoop: boolean;
}

export type CanvasPresetId =
  | 'landscape-1080p'
  | 'portrait-1080p'
  | 'square-1080'
  | 'editorial-portrait'
  | '4-3'
  | '4k'
  | 'custom';

export interface CanvasSettings {
  presetId: CanvasPresetId;
  width: number;
  height: number;
  backgroundColor: string;
}

export interface Project {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  canvas: CanvasSettings;
  modules: Module[];
  palettes: Palette[];
  activePaletteId: string | null;
  layout: LayoutParams;
  animation: AnimationSettings;
  overlay: OverlaySettings;
  lockedModuleIds: string[];
}
