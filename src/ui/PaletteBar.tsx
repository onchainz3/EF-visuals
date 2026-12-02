import { useState } from 'react';
import { nanoid } from 'nanoid';
import { useStore } from '../store/useStore';

export function PaletteBar() {
  const palettes = useStore((s) => s.project.palettes);
  const activeId = useStore((s) => s.project.activePaletteId);
  const setActivePalette = useStore((s) => s.setActivePalette);
  const updatePalette = useStore((s) => s.updatePalette);
  const addPalette = useStore((s) => s.addPalette);
  const toggleColorLock = useStore((s) => s.toggleColorLock);
  const [hexImport, setHexImport] = useState('');

  const active = palettes.find((p) => p.id === activeId) ?? palettes[0];

  function randomiseUnlocked() {
    if (!active) return;
    const colors = active.colors.map((c, i) => (active.lockedIndices.includes(i) ? c : `hsl(${Math.floor(Math.random() * 360)} 70% 55%)`));
    updatePalette(active.id, { colors });
  }

  function importHex() {
    const hexes = hexImport
      .split(/[\s,]+/)
      .map((h) => h.trim())
      .filter((h) => /^#?[0-9a-f]{3,8}$/i.test(h))
      .map((h) => (h.startsWith('#') ? h : `#${h}`));
    if (!hexes.length) return;
    addPalette({ id: nanoid(8), name: 'Imported', colors: hexes, lockedIndices: [], builtin: false });
    setHexImport('');
  }

  return (
    <div className="palette-bar">
      <div className="palette-list">
        {palettes.map((p) => (
          <button key={p.id} className={`palette-chip${p.id === activeId ? ' active' : ''}`} onClick={() => setActivePalette(p.id)}>
            <span className="swatch-row">
              {p.colors.slice(0, 5).map((c, i) => (
                <i key={i} style={{ background: c }} />
              ))}
            </span>
            <span>{p.name}</span>
          </button>
        ))}
      </div>

      {active && (
        <div className="palette-editor">
          <div className="panel-heading">{active.name}</div>
          <div className="swatch-edit-row">
            {active.colors.map((c, i) => (
              <div key={i} className="swatch-edit">
                <input
                  type="color"
                  value={c}
                  onChange={(e) => {
                    const colors = active.colors.map((col, idx) => (idx === i ? e.target.value : col));
                    updatePalette(active.id, { colors });
                  }}
                />
                <button
                  className={`lock-toggle${active.lockedIndices.includes(i) ? ' locked' : ''}`}
                  onClick={() => toggleColorLock(active.id, i)}
                  title="Lock colour"
                >
                  {active.lockedIndices.includes(i) ? '🔒' : '🔓'}
                </button>
              </div>
            ))}
            <button onClick={() => updatePalette(active.id, { colors: [...active.colors, '#ffffff'] })}>+</button>
          </div>
          <button onClick={randomiseUnlocked}>Randomise unlocked colours</button>
        </div>
      )}

      <div className="hex-import">
        <input placeholder="#2E6BFF, #9CFF2E, ..." value={hexImport} onChange={(e) => setHexImport(e.target.value)} />
        <button onClick={importHex}>Import palette</button>
      </div>
    </div>
  );
}
