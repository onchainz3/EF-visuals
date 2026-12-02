import { create } from 'zustand';
import { nanoid } from 'nanoid';
import type { CanvasSettings, MediaAsset, Module, OverlaySettings, Palette, Project } from '../types';
import { BUILTIN_PALETTES, clonePalette } from '../engine/palettes';
import { CANVAS_PRESETS } from '../engine/canvasPresets';
import { DEFAULT_LAYOUT_PARAMS, generateLayout } from '../engine/layoutGenerators';
import { makeModule, randomFill } from '../engine/moduleFactory';
import { SeededRandom } from '../engine/random';
import { buildDemoProject } from '../engine/demoProject';

const HISTORY_LIMIT = 80;

function freshCanvas(): CanvasSettings {
  const p = CANVAS_PRESETS['landscape-1080p'];
  return { presetId: 'landscape-1080p', width: p.width, height: p.height, backgroundColor: '#F5F1EA' };
}

function emptyProject(): Project {
  const now = Date.now();
  return {
    id: nanoid(10),
    name: 'Untitled composition',
    createdAt: now,
    updatedAt: now,
    canvas: freshCanvas(),
    modules: [],
    palettes: BUILTIN_PALETTES.map((p) => clonePalette(p)),
    activePaletteId: 'spectral',
    layout: { ...DEFAULT_LAYOUT_PARAMS },
    animation: {
      mode: 'none',
      speed: 1,
      intensity: 0.5,
      frequency: 1,
      stagger: 0.08,
      easing: 'easeInOutCubic',
      synchronized: false,
      fps: 30,
      durationSeconds: 6,
      seamlessLoop: true,
    },
    overlay: {
      enabled: false,
      density: 0.4,
      opacity: 0.6,
      thickness: 1,
      color: '#E5E0D5',
      visibleKinds: ['line', 'anchor', 'moduleId', 'coordinates'],
    },
    lockedModuleIds: [],
  };
}

interface StoreState {
  project: Project;
  media: Record<string, MediaAsset>;
  selection: string[];
  past: Project[];
  future: Project[];
  hydrated: boolean;

  // selection
  select: (ids: string[]) => void;
  toggleSelect: (id: string, additive?: boolean) => void;
  clearSelection: () => void;

  // module CRUD
  addModule: (module?: Partial<Module>) => string;
  updateModule: (id: string, patch: Partial<Module>, opts?: { commit?: boolean }) => void;
  updateModules: (patches: { id: string; patch: Partial<Module> }[], opts?: { commit?: boolean }) => void;
  deleteModules: (ids: string[]) => void;
  duplicateModules: (ids: string[]) => void;
  toggleLock: (ids: string[]) => void;
  reorderModule: (id: string, toIndex: number) => void;
  bringToFront: (ids: string[]) => void;
  sendToBack: (ids: string[]) => void;

  // layout
  setLayoutParams: (patch: Partial<Project['layout']>) => void;
  regenerateLayout: (opts?: { newSeed?: boolean }) => void;

  // palettes
  setActivePalette: (id: string) => void;
  updatePalette: (id: string, patch: Partial<Palette>) => void;
  addPalette: (palette: Palette) => void;
  toggleColorLock: (paletteId: string, index: number) => void;

  // canvas
  setCanvasSettings: (patch: Partial<CanvasSettings>) => void;

  // overlay
  updateOverlay: (patch: Partial<OverlaySettings>) => void;

  // media
  addMedia: (asset: MediaAsset) => void;
  removeMedia: (id: string) => void;

  // project
  renameProject: (name: string) => void;
  resetProject: () => void;
  loadProject: (project: Project, media?: Record<string, MediaAsset>) => void;
  commit: () => void;

  // history
  undo: () => void;
  redo: () => void;
}

function cloneProject(p: Project): Project {
  return structuredClone(p);
}

function touch(p: Project): Project {
  return { ...p, updatedAt: Date.now() };
}

export const useStore = create<StoreState>((set, get) => ({
  project: emptyProject(),
  media: {},
  selection: [],
  past: [],
  future: [],
  hydrated: false,

  select: (ids) => set({ selection: ids }),
  toggleSelect: (id, additive) =>
    set((s) => {
      if (!additive) return { selection: s.selection.includes(id) && s.selection.length === 1 ? [] : [id] };
      return { selection: s.selection.includes(id) ? s.selection.filter((i) => i !== id) : [...s.selection, id] };
    }),
  clearSelection: () => set({ selection: [] }),

  addModule: (partial) => {
    const state = get();
    const id = nanoid(10);
    const canvas = state.project.canvas;
    const module = makeModule(
      {
        id,
        x: canvas.width * 0.3,
        y: canvas.height * 0.3,
        w: canvas.width * 0.3,
        h: canvas.height * 0.3,
        ...partial,
      },
      state.project.modules.length,
    );
    set({
      past: pushHistory(state),
      future: [],
      project: touch({ ...state.project, modules: [...state.project.modules, module] }),
      selection: [id],
    });
    return id;
  },

  updateModule: (id, patch, opts) => {
    const state = get();
    const commit = opts?.commit !== false;
    const modules = state.project.modules.map((m) => (m.id === id ? { ...m, ...patch } : m));
    set({
      past: commit ? pushHistory(state) : state.past,
      future: commit ? [] : state.future,
      project: touch({ ...state.project, modules }),
    });
  },

  updateModules: (patches, opts) => {
    const state = get();
    const commit = opts?.commit !== false;
    const byId = new Map(patches.map((p) => [p.id, p.patch]));
    const modules = state.project.modules.map((m) => (byId.has(m.id) ? { ...m, ...byId.get(m.id) } : m));
    set({
      past: commit ? pushHistory(state) : state.past,
      future: commit ? [] : state.future,
      project: touch({ ...state.project, modules }),
    });
  },

  deleteModules: (ids) => {
    const state = get();
    const idSet = new Set(ids);
    set({
      past: pushHistory(state),
      future: [],
      project: touch({ ...state.project, modules: state.project.modules.filter((m) => !idSet.has(m.id)) }),
      selection: state.selection.filter((id) => !idSet.has(id)),
    });
  },

  duplicateModules: (ids) => {
    const state = get();
    const idSet = new Set(ids);
    const toDupe = state.project.modules.filter((m) => idSet.has(m.id));
    const copies = toDupe.map((m, i) => ({
      ...structuredClone(m),
      id: nanoid(10),
      name: `${m.name} copy`,
      x: m.x + 24,
      y: m.y + 24,
      zIndex: state.project.modules.length + i,
    }));
    set({
      past: pushHistory(state),
      future: [],
      project: touch({ ...state.project, modules: [...state.project.modules, ...copies] }),
      selection: copies.map((c) => c.id),
    });
  },

  toggleLock: (ids) => {
    const state = get();
    const idSet = new Set(ids);
    const modules = state.project.modules.map((m) => (idSet.has(m.id) ? { ...m, locked: !m.locked } : m));
    set({ past: pushHistory(state), future: [], project: touch({ ...state.project, modules }) });
  },

  reorderModule: (id, toIndex) => {
    const state = get();
    const modules = [...state.project.modules].sort((a, b) => a.zIndex - b.zIndex);
    const fromIndex = modules.findIndex((m) => m.id === id);
    if (fromIndex === -1) return;
    const [moved] = modules.splice(fromIndex, 1);
    modules.splice(toIndex, 0, moved);
    const reindexed = modules.map((m, i) => ({ ...m, zIndex: i }));
    set({ past: pushHistory(state), future: [], project: touch({ ...state.project, modules: reindexed }) });
  },

  bringToFront: (ids) => {
    const state = get();
    const maxZ = Math.max(0, ...state.project.modules.map((m) => m.zIndex));
    const idSet = new Set(ids);
    let offset = 1;
    const modules = state.project.modules.map((m) => (idSet.has(m.id) ? { ...m, zIndex: maxZ + offset++ } : m));
    set({ past: pushHistory(state), future: [], project: touch({ ...state.project, modules }) });
  },

  sendToBack: (ids) => {
    const state = get();
    const minZ = Math.min(0, ...state.project.modules.map((m) => m.zIndex));
    const idSet = new Set(ids);
    let offset = 1;
    const modules = state.project.modules.map((m) => (idSet.has(m.id) ? { ...m, zIndex: minZ - offset++ } : m));
    set({ past: pushHistory(state), future: [], project: touch({ ...state.project, modules }) });
  },

  setLayoutParams: (patch) => {
    const state = get();
    set({ project: touch({ ...state.project, layout: { ...state.project.layout, ...patch } }) });
  },

  regenerateLayout: (opts) => {
    const state = get();
    const layout = { ...state.project.layout };
    if (opts?.newSeed) layout.seed = Math.floor(Math.random() * 1_000_000_000);

    const lockedIds = new Set(state.project.lockedModuleIds.concat(state.project.modules.filter((m) => m.locked).map((m) => m.id)));
    const locked = state.project.modules.filter((m) => lockedIds.has(m.id));

    const geometry = generateLayout(layout, state.project.canvas.width, state.project.canvas.height);
    const rng = new SeededRandom(layout.seed + 999);
    const palette = state.project.palettes.find((p) => p.id === state.project.activePaletteId) ?? null;
    const imageIds = Object.values(state.media).filter((m) => m.type === 'image').map((m) => m.id);
    const videoIds = Object.values(state.media).filter((m) => m.type === 'video').map((m) => m.id);

    const generated = geometry.slice(0, Math.max(0, layout.moduleCount - locked.length)).map((g, i) =>
      makeModule(
        {
          x: g.x,
          y: g.y,
          w: g.w,
          h: g.h,
          rotation: g.rotation,
          zIndex: g.zIndex,
          fill: randomFill(rng, { palette, imageIds, videoIds }),
        },
        locked.length + i,
      ),
    );

    set({
      past: pushHistory(state),
      future: [],
      project: touch({ ...state.project, layout, modules: [...locked, ...generated] }),
      selection: [],
    });
  },

  setActivePalette: (id) => {
    const state = get();
    set({ project: touch({ ...state.project, activePaletteId: id }) });
  },

  updatePalette: (id, patch) => {
    const state = get();
    const palettes = state.project.palettes.map((p) => (p.id === id ? { ...p, ...patch } : p));
    set({ past: pushHistory(state), future: [], project: touch({ ...state.project, palettes }) });
  },

  addPalette: (palette) => {
    const state = get();
    set({ past: pushHistory(state), future: [], project: touch({ ...state.project, palettes: [...state.project.palettes, palette], activePaletteId: palette.id }) });
  },

  toggleColorLock: (paletteId, index) => {
    const state = get();
    const palettes = state.project.palettes.map((p) => {
      if (p.id !== paletteId) return p;
      const locked = p.lockedIndices.includes(index) ? p.lockedIndices.filter((i) => i !== index) : [...p.lockedIndices, index];
      return { ...p, lockedIndices: locked };
    });
    set({ project: touch({ ...state.project, palettes }) });
  },

  setCanvasSettings: (patch) => {
    const state = get();
    set({ past: pushHistory(state), future: [], project: touch({ ...state.project, canvas: { ...state.project.canvas, ...patch } }) });
  },

  updateOverlay: (patch) => {
    const state = get();
    set({ project: touch({ ...state.project, overlay: { ...state.project.overlay, ...patch } }) });
  },

  addMedia: (asset) => {
    set((s) => ({ media: { ...s.media, [asset.id]: asset } }));
  },

  removeMedia: (id) => {
    set((s) => {
      const media = { ...s.media };
      delete media[id];
      return { media };
    });
  },

  renameProject: (name) => {
    const state = get();
    set({ project: touch({ ...state.project, name }) });
  },

  resetProject: () => {
    set({ project: emptyProject(), media: {}, selection: [], past: [], future: [] });
  },

  loadProject: (project, media) => {
    set({ project, media: media ?? {}, selection: [], past: [], future: [], hydrated: true });
  },

  commit: () => {
    const state = get();
    set({ past: pushHistory(state), future: [] });
  },

  undo: () => {
    const state = get();
    if (state.past.length === 0) return;
    const previous = state.past[state.past.length - 1];
    set({
      past: state.past.slice(0, -1),
      future: [cloneProject(state.project), ...state.future].slice(0, HISTORY_LIMIT),
      project: previous,
    });
  },

  redo: () => {
    const state = get();
    if (state.future.length === 0) return;
    const next = state.future[0];
    set({
      future: state.future.slice(1),
      past: [...state.past, cloneProject(state.project)].slice(-HISTORY_LIMIT),
      project: next,
    });
  },
}));

function pushHistory(state: StoreState): Project[] {
  return [...state.past, cloneProject(state.project)].slice(-HISTORY_LIMIT);
}

export function initDemoProject() {
  const { project, media } = buildDemoProject();
  useStore.getState().loadProject(project, media);
}
