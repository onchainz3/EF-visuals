import type { FieldRenderer } from './pixiRenderer';

// Single-canvas app: a tiny escape hatch so UI far from CompositionCanvas
// (the export dialog, keyboard shortcuts) can reach the live renderer
// without threading it through props or putting a non-serialisable engine
// instance into the Zustand store.
export const activeRenderer: { current: FieldRenderer | null } = { current: null };
