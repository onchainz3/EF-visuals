import { useState } from 'react';
import { useStore } from '../store/useStore';
import { CANVAS_PRESETS } from '../engine/canvasPresets';
import type { CanvasPresetId } from '../types';
import { saveProjectToDB } from '../persistence/db';

export function TopBar({ onExportClick, onOpenClick }: { onExportClick: () => void; onOpenClick: () => void }) {
  const name = useStore((s) => s.project.name);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const renameProject = useStore((s) => s.renameProject);
  const canvas = useStore((s) => s.project.canvas);
  const setCanvasSettings = useStore((s) => s.setCanvasSettings);
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  const resetProject = useStore((s) => s.resetProject);

  async function handleSave() {
    setSaveState('saving');
    const { project, media } = useStore.getState();
    await saveProjectToDB(project, media);
    setSaveState('saved');
    setTimeout(() => setSaveState('idle'), 1500);
  }

  function onPresetChange(id: CanvasPresetId) {
    if (id === 'custom') {
      setCanvasSettings({ presetId: id });
      return;
    }
    const preset = CANVAS_PRESETS[id];
    setCanvasSettings({ presetId: id, width: preset.width, height: preset.height });
  }

  return (
    <header className="top-bar">
      <div className="top-bar-left">
        <span className="wordmark">FIELD</span>
        <input className="project-name" value={name} onChange={(e) => renameProject(e.target.value)} />
      </div>
      <div className="top-bar-center">
        <select value={canvas.presetId} onChange={(e) => onPresetChange(e.target.value as CanvasPresetId)}>
          {Object.entries(CANVAS_PRESETS).map(([id, p]) => (
            <option key={id} value={id}>
              {p.label}
            </option>
          ))}
          <option value="custom">Custom…</option>
        </select>
        {canvas.presetId === 'custom' && (
          <>
            <input type="number" value={canvas.width} onChange={(e) => setCanvasSettings({ width: Number(e.target.value) })} />
            <span>×</span>
            <input type="number" value={canvas.height} onChange={(e) => setCanvasSettings({ height: Number(e.target.value) })} />
          </>
        )}
        <input
          type="color"
          title="Canvas background"
          value={canvas.backgroundColor}
          onChange={(e) => setCanvasSettings({ backgroundColor: e.target.value })}
        />
      </div>
      <div className="top-bar-right">
        <button disabled={!canUndo} onClick={undo} title="Undo (Cmd+Z)">
          Undo
        </button>
        <button disabled={!canRedo} onClick={redo} title="Redo (Cmd+Shift+Z)">
          Redo
        </button>
        <button onClick={() => confirm('Start a new blank composition? This discards the current one.') && resetProject()}>New</button>
        <button onClick={handleSave}>{saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'Saved ✓' : 'Save'}</button>
        <button onClick={onOpenClick}>Open</button>
        <button className="primary" onClick={onExportClick}>
          Export
        </button>
      </div>
    </header>
  );
}
