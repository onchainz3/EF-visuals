import { useStore } from '../store/useStore';
import type { AnnotationKind } from '../types';

const KIND_LABELS: Record<AnnotationKind, string> = {
  line: 'Connecting lines',
  bezier: 'Bézier curves',
  anchor: 'Anchor points',
  marker: 'Square markers',
  coordinates: 'Coordinates',
  figureNumber: 'Figure numbers',
  moduleId: 'Module IDs',
  gridIntersection: 'Grid intersections',
  crosshair: 'Crosshairs',
  label: 'Module labels',
  constructionGrid: 'Construction grid',
};
const KINDS = Object.keys(KIND_LABELS) as AnnotationKind[];

export function OverlayPanel() {
  const overlay = useStore((s) => s.project.overlay);
  const updateOverlay = useStore((s) => s.updateOverlay);

  function toggleKind(kind: AnnotationKind) {
    const visibleKinds = overlay.visibleKinds.includes(kind) ? overlay.visibleKinds.filter((k) => k !== kind) : [...overlay.visibleKinds, kind];
    updateOverlay({ visibleKinds });
  }

  return (
    <div className="overlay-panel">
      <label className="field inline">
        <span>Enabled</span>
        <input type="checkbox" checked={overlay.enabled} onChange={(e) => updateOverlay({ enabled: e.target.checked })} />
      </label>
      <label className="field slider-field">
        <span>Density {overlay.density.toFixed(2)}</span>
        <input type="range" min={0} max={1} step={0.01} value={overlay.density} onChange={(e) => updateOverlay({ density: Number(e.target.value) })} />
      </label>
      <label className="field slider-field">
        <span>Opacity {overlay.opacity.toFixed(2)}</span>
        <input type="range" min={0} max={1} step={0.01} value={overlay.opacity} onChange={(e) => updateOverlay({ opacity: Number(e.target.value) })} />
      </label>
      <label className="field slider-field">
        <span>Thickness {overlay.thickness.toFixed(1)}</span>
        <input type="range" min={0.5} max={4} step={0.1} value={overlay.thickness} onChange={(e) => updateOverlay({ thickness: Number(e.target.value) })} />
      </label>
      <label className="field inline">
        <span>Colour</span>
        <input type="color" value={overlay.color} onChange={(e) => updateOverlay({ color: e.target.value })} />
      </label>

      <div className="panel-heading">Visible annotations</div>
      <div className="kind-grid">
        {KINDS.map((k) => (
          <label key={k} className="field inline">
            <span>{KIND_LABELS[k]}</span>
            <input type="checkbox" checked={overlay.visibleKinds.includes(k)} onChange={() => toggleKind(k)} />
          </label>
        ))}
      </div>
      <p className="hint">Annotations are part of the rendered artwork and are included in exports.</p>
    </div>
  );
}
