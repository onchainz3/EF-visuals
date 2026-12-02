import { useEffect, useState } from 'react';
import { useStore } from '../store/useStore';
import { deleteProjectFromDB, listSavedProjects, loadProjectFromDB } from '../persistence/db';

export function ProjectsDialog({ onClose }: { onClose: () => void }) {
  const loadProject = useStore((s) => s.loadProject);
  const [projects, setProjects] = useState<{ id: string; name: string; updatedAt: number }[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    listSavedProjects().then(setProjects);
  }, []);

  async function openProject(id: string) {
    setBusyId(id);
    const record = await loadProjectFromDB(id);
    if (record) loadProject(record.project, record.media);
    setBusyId(null);
    onClose();
  }

  async function removeProject(id: string) {
    await deleteProjectFromDB(id);
    setProjects((prev) => prev.filter((p) => p.id !== id));
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="panel-heading">Saved compositions</div>
        {projects.length === 0 && <p className="hint">Nothing saved locally yet. Use "Save" in the top bar first.</p>}
        <div className="saved-list">
          {projects.map((p) => (
            <div key={p.id} className="saved-row">
              <div>
                <div>{p.name}</div>
                <div className="hint">{new Date(p.updatedAt).toLocaleString()}</div>
              </div>
              <div className="tool-grid">
                <button disabled={busyId === p.id} onClick={() => openProject(p.id)}>
                  Open
                </button>
                <button className="danger" onClick={() => removeProject(p.id)}>
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
        <button onClick={onClose}>Close</button>
      </div>
    </div>
  );
}
