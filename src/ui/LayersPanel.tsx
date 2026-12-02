import { useStore } from '../store/useStore';

export function LayersPanel() {
  const modules = useStore((s) => s.project.modules);
  const selection = useStore((s) => s.selection);
  const select = useStore((s) => s.select);
  const toggleSelect = useStore((s) => s.toggleSelect);
  const updateModule = useStore((s) => s.updateModule);
  const reorderModule = useStore((s) => s.reorderModule);
  const deleteModules = useStore((s) => s.deleteModules);

  const sorted = [...modules].sort((a, b) => b.zIndex - a.zIndex);

  return (
    <div className="layers-panel">
      {sorted.length === 0 && <div className="panel-empty">No modules yet — generate a layout or add one.</div>}
      {sorted.map((m, visualIndex) => (
        <div
          key={m.id}
          className={`layer-row${selection.includes(m.id) ? ' selected' : ''}`}
          onClick={(e) => (e.shiftKey || e.metaKey ? toggleSelect(m.id, true) : select([m.id]))}
        >
          <button
            className="icon-btn"
            title={m.visible ? 'Hide' : 'Show'}
            onClick={(e) => {
              e.stopPropagation();
              updateModule(m.id, { visible: !m.visible });
            }}
          >
            {m.visible ? '◉' : '○'}
          </button>
          <button
            className="icon-btn"
            title={m.locked ? 'Unlock' : 'Lock'}
            onClick={(e) => {
              e.stopPropagation();
              updateModule(m.id, { locked: !m.locked });
            }}
          >
            {m.locked ? '🔒' : '🔓'}
          </button>
          <span className="layer-name">{m.name}</span>
          <span className="layer-kind">{m.fill.kind}</span>
          <button
            className="icon-btn"
            disabled={visualIndex === 0}
            title="Move up"
            onClick={(e) => {
              e.stopPropagation();
              reorderModule(m.id, modules.length - 1 - (visualIndex - 1));
            }}
          >
            ↑
          </button>
          <button
            className="icon-btn"
            disabled={visualIndex === sorted.length - 1}
            title="Move down"
            onClick={(e) => {
              e.stopPropagation();
              reorderModule(m.id, modules.length - 1 - (visualIndex + 1));
            }}
          >
            ↓
          </button>
          <button
            className="icon-btn danger"
            title="Delete"
            onClick={(e) => {
              e.stopPropagation();
              deleteModules([m.id]);
            }}
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}
