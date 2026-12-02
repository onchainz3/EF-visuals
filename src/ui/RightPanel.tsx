import { useState } from 'react';
import { PropertiesPanel } from './PropertiesPanel';
import { LayersPanel } from './LayersPanel';
import { PaletteBar } from './PaletteBar';
import { MediaLibraryPanel } from './MediaLibraryPanel';
import { OverlayPanel } from './OverlayPanel';

type Tab = 'properties' | 'layers' | 'palette' | 'media' | 'overlay';

const TABS: { id: Tab; label: string }[] = [
  { id: 'properties', label: 'Properties' },
  { id: 'layers', label: 'Layers' },
  { id: 'palette', label: 'Palette' },
  { id: 'media', label: 'Media' },
  { id: 'overlay', label: 'Overlay' },
];

export function RightPanel() {
  const [tab, setTab] = useState<Tab>('properties');

  return (
    <aside className="right-panel">
      <div className="tab-row">
        {TABS.map((t) => (
          <button key={t.id} className={`tab${tab === t.id ? ' active' : ''}`} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="tab-content">
        {tab === 'properties' && <PropertiesPanel />}
        {tab === 'layers' && <LayersPanel />}
        {tab === 'palette' && <PaletteBar />}
        {tab === 'media' && <MediaLibraryPanel />}
        {tab === 'overlay' && <OverlayPanel />}
      </div>
    </aside>
  );
}
