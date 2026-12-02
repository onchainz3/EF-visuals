import { useStore } from '../store/useStore';
import { LAYOUT_ALGORITHM_LABELS } from '../engine/layoutGenerators';
import type { LayoutAlgorithm, LayoutParams } from '../types';

const ALGORITHMS = Object.keys(LAYOUT_ALGORITHM_LABELS) as LayoutAlgorithm[];

interface SliderDef {
  key: keyof LayoutParams;
  label: string;
  min: number;
  max: number;
  step: number;
}

const SLIDERS: SliderDef[] = [
  { key: 'moduleCount', label: 'Modules', min: 1, max: 40, step: 1 },
  { key: 'columns', label: 'Grid columns', min: 1, max: 16, step: 1 },
  { key: 'rows', label: 'Grid rows', min: 1, max: 16, step: 1 },
  { key: 'density', label: 'Density', min: 0, max: 1, step: 0.01 },
  { key: 'negativeSpace', label: 'Negative space', min: 0, max: 1, step: 0.01 },
  { key: 'gridAlignment', label: 'Grid alignment', min: 0, max: 1, step: 0.01 },
  { key: 'sizeVariation', label: 'Frame size variation', min: 0, max: 1, step: 0.01 },
  { key: 'aspectVariation', label: 'Aspect ratio variation', min: 0, max: 1, step: 0.01 },
  { key: 'horizontalBias', label: 'Horizontal bias', min: -1, max: 1, step: 0.01 },
  { key: 'verticalBias', label: 'Vertical bias', min: -1, max: 1, step: 0.01 },
  { key: 'overlapIntensity', label: 'Overlap intensity', min: 0, max: 1, step: 0.01 },
  { key: 'layerDepth', label: 'Layer depth', min: 0, max: 1, step: 0.01 },
  { key: 'fragmentation', label: 'Fragmentation', min: 0, max: 1, step: 0.01 },
  { key: 'margin', label: 'Margins', min: 0, max: 200, step: 1 },
  { key: 'gutter', label: 'Gutter', min: 0, max: 80, step: 1 },
];

export function LeftRail() {
  const layout = useStore((s) => s.project.layout);
  const setLayoutParams = useStore((s) => s.setLayoutParams);
  const regenerateLayout = useStore((s) => s.regenerateLayout);
  const selection = useStore((s) => s.selection);
  const addModule = useStore((s) => s.addModule);
  const duplicateModules = useStore((s) => s.duplicateModules);
  const deleteModules = useStore((s) => s.deleteModules);
  const toggleLock = useStore((s) => s.toggleLock);
  const bringToFront = useStore((s) => s.bringToFront);
  const sendToBack = useStore((s) => s.sendToBack);

  return (
    <aside className="left-rail">
      <div className="rail-section">
        <div className="rail-label">Tools</div>
        <div className="tool-grid">
          <button onClick={() => addModule()} title="Add module">+ Module</button>
          <button disabled={!selection.length} onClick={() => duplicateModules(selection)} title="Duplicate (Cmd+D)">
            Duplicate
          </button>
          <button disabled={!selection.length} onClick={() => toggleLock(selection)} title="Lock/unlock">
            Lock
          </button>
          <button disabled={!selection.length} onClick={() => bringToFront(selection)} title="Bring to front">
            Front
          </button>
          <button disabled={!selection.length} onClick={() => sendToBack(selection)} title="Send to back">
            Back
          </button>
          <button className="danger" disabled={!selection.length} onClick={() => deleteModules(selection)} title="Delete (Backspace)">
            Delete
          </button>
        </div>
      </div>

      <div className="rail-section grow">
        <div className="rail-label">Generative layout</div>
        <label className="field">
          <span>Algorithm</span>
          <select value={layout.algorithm} onChange={(e) => setLayoutParams({ algorithm: e.target.value as LayoutAlgorithm })}>
            {ALGORITHMS.map((a) => (
              <option key={a} value={a}>
                {LAYOUT_ALGORITHM_LABELS[a]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Seed</span>
          <div className="seed-row">
            <input
              type="number"
              value={layout.seed}
              onChange={(e) => setLayoutParams({ seed: Number(e.target.value) })}
            />
            <button onClick={() => setLayoutParams({ seed: Math.floor(Math.random() * 1_000_000_000) })}>⟳</button>
          </div>
        </label>

        {SLIDERS.map((s) => (
          <label key={s.key} className="field slider-field">
            <span>
              {s.label} <em>{(layout[s.key] as number).toFixed(s.step < 1 ? 2 : 0)}</em>
            </span>
            <input
              type="range"
              min={s.min}
              max={s.max}
              step={s.step}
              value={layout[s.key] as number}
              onChange={(e) => setLayoutParams({ [s.key]: Number(e.target.value) } as Partial<LayoutParams>)}
            />
          </label>
        ))}

        <div className="tool-grid">
          <button className="primary" onClick={() => regenerateLayout({ newSeed: true })}>
            Randomise
          </button>
          <button onClick={() => regenerateLayout()}>Regenerate (seed)</button>
        </div>
        <p className="hint">Lock modules (Tools → Lock) to keep them in place while regenerating the rest.</p>
      </div>
    </aside>
  );
}
