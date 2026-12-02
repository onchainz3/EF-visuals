import { useRef, useState } from 'react';
import { useStore } from '../store/useStore';
import { ingestFiles } from '../engine/mediaIngest';
import { randomMediaFill } from '../engine/moduleFactory';
import { SeededRandom } from '../engine/random';

export function MediaLibraryPanel() {
  const media = useStore((s) => s.media);
  const addMedia = useStore((s) => s.addMedia);
  const removeMedia = useStore((s) => s.removeMedia);
  const selection = useStore((s) => s.selection);
  const updateModule = useStore((s) => s.updateModule);
  const updateModules = useStore((s) => s.updateModules);
  const modules = useStore((s) => s.project.modules);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFiles(files: FileList | File[]) {
    const assets = await ingestFiles(files);
    assets.forEach(addMedia);
  }

  function assignToSelection(mediaId: string, kind: 'image' | 'video') {
    if (!selection.length) return;
    updateModules(
      selection.map((id) => ({
        id,
        patch: {
          fill:
            kind === 'video'
              ? { kind: 'video' as const, mediaId, crop: { x: 0, y: 0, w: 1, h: 1 }, playbackRate: 1, startOffset: 0, loop: true, direction: 1 as const, muted: true }
              : { kind: 'image' as const, mediaId, crop: { x: 0, y: 0, w: 1, h: 1 } },
        },
      })),
    );
  }

  function distributeRandomly() {
    const assets = Object.values(media);
    if (!assets.length) return;
    const imageIds = assets.filter((a) => a.type === 'image').map((a) => a.id);
    const videoIds = assets.filter((a) => a.type === 'video').map((a) => a.id);
    const rng = new SeededRandom(Date.now() % 1_000_000);
    const targets = selection.length ? selection : modules.map((m) => m.id);
    targets.forEach((id) => {
      const useVideo = videoIds.length && rng.bool(0.25);
      const fill = useVideo ? randomMediaFill(rng, videoIds, 'video') : randomMediaFill(rng, imageIds, 'image');
      if (fill) updateModule(id, { fill }, { commit: false });
    });
  }

  return (
    <div className="media-panel">
      <div
        className={`dropzone${dragOver ? ' over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          handleFiles(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
      >
        Drop images / videos here, or click to browse
        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          accept="image/png,image/jpeg,image/webp,image/svg+xml,video/mp4,video/webm"
          onChange={(e) => e.target.files && handleFiles(e.target.files)}
        />
      </div>

      {Object.keys(media).length > 0 && (
        <button className="primary" onClick={distributeRandomly}>
          Distribute across {selection.length ? 'selected' : 'all'} modules
        </button>
      )}

      <div className="media-grid">
        {Object.values(media).map((asset) => (
          <div key={asset.id} className="media-thumb" title={asset.name} onClick={() => assignToSelection(asset.id, asset.type)}>
            {asset.type === 'image' ? <img src={asset.url} alt={asset.name} /> : <video src={asset.url} muted loop autoPlay playsInline />}
            <button
              className="icon-btn danger media-remove"
              onClick={(e) => {
                e.stopPropagation();
                removeMedia(asset.id);
              }}
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
