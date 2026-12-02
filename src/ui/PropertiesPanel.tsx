import { useStore } from '../store/useStore';
import type { BlendMode, Fill, GeneratorKind, Module } from '../types';
import { GENERATOR_LABELS } from '../engine/generators';

const BLEND_MODES: BlendMode[] = ['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion'];
const GENERATOR_KINDS = Object.keys(GENERATOR_LABELS) as GeneratorKind[];

function NumberField({ label, value, onChange, step = 1 }: { label: string; value: number; onChange: (v: number) => void; step?: number }) {
  return (
    <label className="field inline">
      <span>{label}</span>
      <input type="number" step={step} value={Math.round(value * 1000) / 1000} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

function FillEditor({ module }: { module: Module }) {
  const updateModule = useStore((s) => s.updateModule);
  const media = useStore((s) => s.media);
  const fill = module.fill;

  function setFill(next: Fill) {
    updateModule(module.id, { fill: next });
  }

  return (
    <div className="fill-editor">
      <label className="field">
        <span>Fill type</span>
        <select
          value={fill.kind}
          onChange={(e) => {
            const kind = e.target.value as Fill['kind'];
            if (kind === 'color') setFill({ kind: 'color', color: '#808080' });
            else if (kind === 'gradient')
              setFill({ kind: 'gradient', angle: 45, stops: [{ offset: 0, color: '#2E6BFF' }, { offset: 1, color: '#FF3DAE' }] });
            else if (kind === 'generator') setFill({ kind: 'generator', generator: 'gradient-field', seed: Math.floor(Math.random() * 100000), paletteId: null, params: { scale: 1, density: 0.6, speed: 0.4, contrast: 1 } });
            else if (kind === 'image') {
              const first = Object.values(media).find((m) => m.type === 'image');
              if (first) setFill({ kind: 'image', mediaId: first.id, crop: { x: 0, y: 0, w: 1, h: 1 } });
            } else if (kind === 'video') {
              const first = Object.values(media).find((m) => m.type === 'video');
              if (first) setFill({ kind: 'video', mediaId: first.id, crop: { x: 0, y: 0, w: 1, h: 1 }, playbackRate: 1, startOffset: 0, loop: true, direction: 1, muted: true });
            }
          }}
        >
          <option value="color">Solid colour</option>
          <option value="gradient">Gradient</option>
          <option value="generator">Procedural generator</option>
          <option value="image">Image</option>
          <option value="video">Video</option>
        </select>
      </label>

      {fill.kind === 'color' && (
        <label className="field inline">
          <span>Colour</span>
          <input type="color" value={fill.color} onChange={(e) => setFill({ kind: 'color', color: e.target.value })} />
        </label>
      )}

      {fill.kind === 'gradient' && (
        <>
          <label className="field slider-field">
            <span>Angle {fill.angle}°</span>
            <input type="range" min={0} max={359} value={fill.angle} onChange={(e) => setFill({ ...fill, angle: Number(e.target.value) })} />
          </label>
          {fill.stops.map((stop, i) => (
            <div key={i} className="gradient-stop-row">
              <input
                type="color"
                value={stop.color}
                onChange={(e) => {
                  const stops = fill.stops.map((s, idx) => (idx === i ? { ...s, color: e.target.value } : s));
                  setFill({ ...fill, stops });
                }}
              />
              <button
                disabled={fill.stops.length <= 2}
                onClick={() => setFill({ ...fill, stops: fill.stops.filter((_, idx) => idx !== i) })}
              >
                ✕
              </button>
            </div>
          ))}
          <button onClick={() => setFill({ ...fill, stops: [...fill.stops, { offset: 1, color: '#ffffff' }] })}>+ Stop</button>
        </>
      )}

      {fill.kind === 'generator' && (
        <>
          <label className="field">
            <span>Generator</span>
            <select value={fill.generator} onChange={(e) => setFill({ ...fill, generator: e.target.value as GeneratorKind })}>
              {GENERATOR_KINDS.map((g) => (
                <option key={g} value={g}>
                  {GENERATOR_LABELS[g]}
                </option>
              ))}
            </select>
          </label>
          <NumberField label="Seed" value={fill.seed} step={1} onChange={(v) => setFill({ ...fill, seed: v })} />
          {(['scale', 'density', 'speed', 'contrast'] as const).map((p) => (
            <label key={p} className="field slider-field">
              <span>
                {p} <em>{(fill.params[p] ?? 0).toFixed(2)}</em>
              </span>
              <input
                type="range"
                min={0}
                max={3}
                step={0.01}
                value={fill.params[p] ?? 0}
                onChange={(e) => setFill({ ...fill, params: { ...fill.params, [p]: Number(e.target.value) } })}
              />
            </label>
          ))}
        </>
      )}

      {(fill.kind === 'image' || fill.kind === 'video') && (
        <>
          <label className="field">
            <span>Source</span>
            <select value={fill.mediaId} onChange={(e) => setFill({ ...fill, mediaId: e.target.value })}>
              {Object.values(media)
                .filter((m) => m.type === fill.kind)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
            </select>
          </label>
          <div className="crop-grid">
            {(['x', 'y', 'w', 'h'] as const).map((k) => (
              <NumberField
                key={k}
                label={`crop.${k}`}
                step={0.01}
                value={fill.crop[k]}
                onChange={(v) => setFill({ ...fill, crop: { ...fill.crop, [k]: v } })}
              />
            ))}
          </div>
          {fill.kind === 'video' && (
            <>
              <NumberField label="Playback rate" step={0.1} value={fill.playbackRate} onChange={(v) => setFill({ ...fill, playbackRate: v })} />
              <NumberField label="Start offset (s)" step={0.1} value={fill.startOffset} onChange={(v) => setFill({ ...fill, startOffset: v })} />
              <label className="field inline">
                <span>Loop</span>
                <input type="checkbox" checked={fill.loop} onChange={(e) => setFill({ ...fill, loop: e.target.checked })} />
              </label>
              <label className="field inline">
                <span>Reverse</span>
                <input type="checkbox" checked={fill.direction === -1} onChange={(e) => setFill({ ...fill, direction: e.target.checked ? -1 : 1 })} />
              </label>
            </>
          )}
        </>
      )}
    </div>
  );
}

export function PropertiesPanel() {
  const selection = useStore((s) => s.selection);
  const modules = useStore((s) => s.project.modules);
  const updateModule = useStore((s) => s.updateModule);

  if (selection.length === 0) {
    return <div className="panel-empty">Select a module to edit its properties.</div>;
  }

  if (selection.length > 1) {
    const selected = modules.filter((m) => selection.includes(m.id));
    return (
      <div className="properties-panel">
        <div className="panel-heading">{selected.length} modules selected</div>
        <label className="field slider-field">
          <span>Opacity</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            onChange={(e) => selected.forEach((m) => updateModule(m.id, { opacity: Number(e.target.value) }, { commit: false }))}
          />
        </label>
      </div>
    );
  }

  const module = modules.find((m) => m.id === selection[0]);
  if (!module) return <div className="panel-empty">Nothing selected.</div>;

  return (
    <div className="properties-panel">
      <label className="field inline">
        <span>Name</span>
        <input value={module.name} onChange={(e) => updateModule(module.id, { name: e.target.value })} />
      </label>
      <div className="grid-2">
        <NumberField label="X" value={module.x} onChange={(v) => updateModule(module.id, { x: v })} />
        <NumberField label="Y" value={module.y} onChange={(v) => updateModule(module.id, { y: v })} />
        <NumberField label="W" value={module.w} onChange={(v) => updateModule(module.id, { w: v })} />
        <NumberField label="H" value={module.h} onChange={(v) => updateModule(module.id, { h: v })} />
      </div>
      <label className="field slider-field">
        <span>Rotation {module.rotation.toFixed(0)}°</span>
        <input type="range" min={-180} max={180} value={module.rotation} onChange={(e) => updateModule(module.id, { rotation: Number(e.target.value) })} />
      </label>
      <label className="field slider-field">
        <span>Opacity {module.opacity.toFixed(2)}</span>
        <input type="range" min={0} max={1} step={0.01} value={module.opacity} onChange={(e) => updateModule(module.id, { opacity: Number(e.target.value) })} />
      </label>
      <label className="field">
        <span>Blend mode</span>
        <select value={module.blendMode} onChange={(e) => updateModule(module.id, { blendMode: e.target.value as BlendMode })}>
          {BLEND_MODES.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
      </label>
      <hr />
      <FillEditor module={module} />
    </div>
  );
}
