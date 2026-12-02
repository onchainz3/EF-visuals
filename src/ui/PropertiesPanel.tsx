import { nanoid } from 'nanoid';
import { useStore } from '../store/useStore';
import type { BlendMode, Effect, EffectKind, Fill, GeneratorKind, Module } from '../types';
import { GENERATOR_LABELS } from '../engine/generators';
import { EFFECT_LABELS, colorToParam, defaultEffectParams } from '../engine/effects';

const BLEND_MODES: BlendMode[] = ['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion'];
const GENERATOR_KINDS = Object.keys(GENERATOR_LABELS) as GeneratorKind[];
const EFFECT_KINDS = Object.keys(EFFECT_LABELS) as EffectKind[];
const COLOR_PARAM_KEYS = new Set(['colorA', 'colorB', 'colorC']);

function hexFromParam(n: number): string {
  return `#${Math.round(n).toString(16).padStart(6, '0')}`;
}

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
      <hr />
      <EffectsEditor module={module} />
    </div>
  );
}

function EffectsEditor({ module }: { module: Module }) {
  const updateModule = useStore((s) => s.updateModule);

  function setEffects(effects: Effect[]) {
    updateModule(module.id, { effects });
  }

  function addEffect() {
    const kind: EffectKind = 'duotone';
    const effect: Effect = { id: nanoid(8), kind, enabled: true, amount: 0.8, params: defaultEffectParams(kind), animated: false, animationSpeed: 1 };
    setEffects([...module.effects, effect]);
  }

  function updateEffect(id: string, patch: Partial<Effect>) {
    setEffects(module.effects.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  }

  function removeEffect(id: string) {
    setEffects(module.effects.filter((e) => e.id !== id));
  }

  function moveEffect(id: string, dir: -1 | 1) {
    const idx = module.effects.findIndex((e) => e.id === id);
    const next = idx + dir;
    if (next < 0 || next >= module.effects.length) return;
    const copy = [...module.effects];
    [copy[idx], copy[next]] = [copy[next], copy[idx]];
    setEffects(copy);
  }

  return (
    <div className="effects-editor">
      <div className="panel-heading">Effects</div>
      {module.effects.length === 0 && <div className="hint">No effects on this module yet.</div>}
      {module.effects.map((effect, i) => (
        <div key={effect.id} className="effect-row">
          <div className="effect-row-head">
            <input type="checkbox" checked={effect.enabled} onChange={(e) => updateEffect(effect.id, { enabled: e.target.checked })} />
            <select value={effect.kind} onChange={(e) => { const kind = e.target.value as EffectKind; updateEffect(effect.id, { kind, params: defaultEffectParams(kind) }); }}>
              {EFFECT_KINDS.map((k) => (
                <option key={k} value={k}>
                  {EFFECT_LABELS[k]}
                </option>
              ))}
            </select>
            <button className="icon-btn" disabled={i === 0} onClick={() => moveEffect(effect.id, -1)}>
              ↑
            </button>
            <button className="icon-btn" disabled={i === module.effects.length - 1} onClick={() => moveEffect(effect.id, 1)}>
              ↓
            </button>
            <button className="icon-btn danger" onClick={() => removeEffect(effect.id)}>
              ✕
            </button>
          </div>
          <label className="field slider-field">
            <span>Amount {effect.amount.toFixed(2)}</span>
            <input type="range" min={0} max={1} step={0.01} value={effect.amount} onChange={(e) => updateEffect(effect.id, { amount: Number(e.target.value) })} />
          </label>
          <div className="effect-params">
            {Object.entries(effect.params).map(([key, value]) => (
              <label key={key} className={COLOR_PARAM_KEYS.has(key) ? 'field inline' : 'field slider-field'}>
                <span>{key}</span>
                {COLOR_PARAM_KEYS.has(key) ? (
                  <input
                    type="color"
                    value={hexFromParam(value)}
                    onChange={(e) => updateEffect(effect.id, { params: { ...effect.params, [key]: colorToParam(e.target.value) } })}
                  />
                ) : (
                  <input
                    type="range"
                    min={0}
                    max={key === 'levels' || key === 'bands' ? 16 : key.includes('size') || key === 'distance' || key === 'strength' ? 60 : 2}
                    step={key === 'levels' || key === 'bands' ? 1 : 0.01}
                    value={value}
                    onChange={(e) => updateEffect(effect.id, { params: { ...effect.params, [key]: Number(e.target.value) } })}
                  />
                )}
              </label>
            ))}
          </div>
          <div className="field inline">
            <span>Animate</span>
            <input type="checkbox" checked={effect.animated} onChange={(e) => updateEffect(effect.id, { animated: e.target.checked })} />
          </div>
          {effect.animated && (
            <label className="field slider-field">
              <span>Speed {effect.animationSpeed.toFixed(2)}</span>
              <input type="range" min={0.05} max={3} step={0.05} value={effect.animationSpeed} onChange={(e) => updateEffect(effect.id, { animationSpeed: Number(e.target.value) })} />
            </label>
          )}
        </div>
      ))}
      <button onClick={addEffect}>+ Add effect</button>
    </div>
  );
}
