import type { Palette } from '../types';

// Built-in starting palettes, matching the brief's aesthetic references.
export const BUILTIN_PALETTES: Palette[] = [
  {
    id: 'spectral',
    name: 'Spectral',
    colors: ['#2E6BFF', '#9CFF2E', '#FFE400', '#FF6B4A', '#FF3DAE'],
    lockedIndices: [],
    builtin: true,
  },
  {
    id: 'botanical',
    name: 'Botanical',
    colors: ['#1F3D24', '#5A6B2B', '#F2ECD9', '#B5531F', '#2E4A2F'],
    lockedIndices: [],
    builtin: true,
  },
  {
    id: 'microscopic',
    name: 'Microscopic',
    colors: ['#6B2FB3', '#E22EDE', '#2EE2E2', '#F2E22E', '#8A2BE2'],
    lockedIndices: [],
    builtin: true,
  },
  {
    id: 'thermal',
    name: 'Thermal',
    colors: ['#D7263D', '#F46036', '#2EC4B6', '#5C0A1E', '#FFB703'],
    lockedIndices: [],
    builtin: true,
  },
  {
    id: 'monochromatic',
    name: 'Monochromatic',
    colors: ['#0A0A0A', '#4A4A4A', '#8C8C8C', '#C9C9C9', '#F5F1EA'],
    lockedIndices: [],
    builtin: true,
  },
  {
    id: 'specimen',
    name: 'Specimen',
    colors: ['#2E0F23', '#120611', '#B6AEDE', '#7FD9CB', '#E8463A'],
    lockedIndices: [],
    builtin: true,
  },
];

export function clonePalette(p: Palette, idOverride?: string): Palette {
  return { ...p, id: idOverride ?? p.id, colors: [...p.colors], lockedIndices: [...p.lockedIndices] };
}
