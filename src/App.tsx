import { useEffect, useState } from 'react';
import { useStore, initDemoProject } from './store/useStore';
import { TopBar } from './ui/TopBar';
import { LeftRail } from './ui/LeftRail';
import { CompositionCanvas } from './ui/CompositionCanvas';
import { RightPanel } from './ui/RightPanel';
import { ExportDialog } from './ui/ExportDialog';
import { ProjectsDialog } from './ui/ProjectsDialog';
import { useKeyboardShortcuts } from './ui/useKeyboardShortcuts';

export default function App() {
  const hydrated = useStore((s) => s.hydrated);
  const [showExport, setShowExport] = useState(false);
  const [showProjects, setShowProjects] = useState(false);

  useKeyboardShortcuts();

  useEffect(() => {
    if (!hydrated) initDemoProject();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="app-shell">
      <TopBar onExportClick={() => setShowExport(true)} onOpenClick={() => setShowProjects(true)} />
      <div className="app-body">
        <LeftRail />
        <CompositionCanvas />
        <RightPanel />
      </div>
      {showExport && <ExportDialog onClose={() => setShowExport(false)} />}
      {showProjects && <ProjectsDialog onClose={() => setShowProjects(false)} />}
    </div>
  );
}
