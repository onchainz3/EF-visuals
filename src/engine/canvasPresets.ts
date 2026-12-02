import type { CanvasPresetId } from '../types';

export const CANVAS_PRESETS: Record<Exclude<CanvasPresetId, 'custom'>, { label: string; width: number; height: number }> = {
  'landscape-1080p': { label: '1920 × 1080 — Landscape', width: 1920, height: 1080 },
  'portrait-1080p': { label: '1080 × 1920 — Portrait', width: 1080, height: 1920 },
  'square-1080': { label: '1080 × 1080 — Square', width: 1080, height: 1080 },
  'editorial-portrait': { label: '1080 × 1350 — Editorial portrait', width: 1080, height: 1350 },
  '4-3': { label: '1440 × 1080 — 4:3', width: 1440, height: 1080 },
  '4k': { label: '3840 × 2160 — 4K', width: 3840, height: 2160 },
};

export const CANVAS_PRESET_IDS = [...(Object.keys(CANVAS_PRESETS) as (keyof typeof CANVAS_PRESETS)[]), 'custom'] as const;
