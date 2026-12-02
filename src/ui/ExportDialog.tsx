import { useState } from 'react';
import { useStore } from '../store/useStore';
import { activeRenderer } from '../engine/activeRenderer';
import { CANVAS_PRESETS } from '../engine/canvasPresets';
import { downloadDataUrl } from '../export/exportImage';

type Format = 'png' | 'jpg' | 'webp';

export function ExportDialog({ onClose }: { onClose: () => void }) {
  const canvas = useStore((s) => s.project.canvas);
  const name = useStore((s) => s.project.name);
  const [format, setFormat] = useState<Format>('png');
  const [quality, setQuality] = useState(0.92);
  const [presetKey, setPresetKey] = useState<string>('current');
  const [customW, setCustomW] = useState(canvas.width);
  const [customH, setCustomH] = useState(canvas.height);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function targetSize(): { w: number; h: number } {
    if (presetKey === 'current') return { w: canvas.width, h: canvas.height };
    if (presetKey === 'custom') return { w: customW, h: customH };
    const preset = CANVAS_PRESETS[presetKey as keyof typeof CANVAS_PRESETS];
    return { w: preset.width, h: preset.height };
  }

  async function handleExport() {
    const renderer = activeRenderer.current;
    if (!renderer) {
      setError('Canvas is not ready yet.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const target = targetSize();
      const resolution = Math.min(target.w / canvas.width, target.h / canvas.height);
      const dataUrl = await renderer.extractDataURL(format === 'jpg' ? 'jpg' : format, quality, resolution);
      downloadDataUrl(dataUrl, `${name.replace(/\s+/g, '-').toLowerCase()}.${format === 'jpg' ? 'jpg' : format}`);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="panel-heading">Export composition</div>

        <label className="field">
          <span>Format</span>
          <select value={format} onChange={(e) => setFormat(e.target.value as Format)}>
            <option value="png">PNG</option>
            <option value="jpg">JPEG</option>
            <option value="webp">WebP</option>
          </select>
        </label>

        {format !== 'png' && (
          <label className="field slider-field">
            <span>Quality {quality.toFixed(2)}</span>
            <input type="range" min={0.1} max={1} step={0.01} value={quality} onChange={(e) => setQuality(Number(e.target.value))} />
          </label>
        )}

        <label className="field">
          <span>Size</span>
          <select value={presetKey} onChange={(e) => setPresetKey(e.target.value)}>
            <option value="current">Current canvas ({canvas.width} × {canvas.height})</option>
            {Object.entries(CANVAS_PRESETS).map(([id, p]) => (
              <option key={id} value={id}>
                {p.label}
              </option>
            ))}
            <option value="custom">Custom…</option>
          </select>
        </label>

        {presetKey === 'custom' && (
          <div className="field inline">
            <input type="number" value={customW} onChange={(e) => setCustomW(Number(e.target.value))} />
            <span>×</span>
            <input type="number" value={customH} onChange={(e) => setCustomH(Number(e.target.value))} />
          </div>
        )}

        {error && <p className="error-text">{error}</p>}

        <div className="tool-grid">
          <button onClick={onClose}>Cancel</button>
          <button className="primary" disabled={busy} onClick={handleExport}>
            {busy ? 'Exporting…' : 'Export'}
          </button>
        </div>
      </div>
    </div>
  );
}
