import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { MediaAsset, Project } from '../types';

interface FieldDB extends DBSchema {
  projects: {
    key: string;
    value: { project: Project; mediaMeta: Omit<MediaAsset, 'url'>[] };
  };
  mediaBlobs: {
    key: string;
    value: Blob;
  };
}

let dbPromise: Promise<IDBPDatabase<FieldDB>> | null = null;

function getDB() {
  if (!dbPromise) {
    dbPromise = openDB<FieldDB>('field-studio', 1, {
      upgrade(db) {
        db.createObjectStore('projects');
        db.createObjectStore('mediaBlobs');
      },
    });
  }
  return dbPromise;
}

export async function saveProjectToDB(project: Project, media: Record<string, MediaAsset>) {
  const db = await getDB();
  const assets = Object.values(media);

  // Find which blobs are already stored first (fast, all-IDB transaction).
  const existingIds = new Set<string>();
  {
    const readTx = db.transaction('mediaBlobs', 'readonly');
    for (const asset of assets) {
      if (await readTx.store.get(asset.id)) existingIds.add(asset.id);
    }
    await readTx.done;
  }

  // Fetch any missing blobs OUTSIDE a transaction — fetch() is slow enough
  // that IndexedDB would auto-commit (and error) an open transaction around it.
  const toStore: [string, Blob][] = [];
  for (const asset of assets) {
    if (!existingIds.has(asset.id)) {
      const blob = await fetch(asset.url).then((r) => r.blob());
      toStore.push([asset.id, blob]);
    }
  }

  const mediaMeta: Omit<MediaAsset, 'url'>[] = assets.map((a) => ({
    id: a.id,
    name: a.name,
    type: a.type,
    mimeType: a.mimeType,
    width: a.width,
    height: a.height,
    duration: a.duration,
  }));

  const writeTx = db.transaction(['projects', 'mediaBlobs'], 'readwrite');
  for (const [id, blob] of toStore) {
    writeTx.objectStore('mediaBlobs').put(blob, id);
  }
  writeTx.objectStore('projects').put({ project, mediaMeta }, project.id);
  await writeTx.done;
}

export async function loadProjectFromDB(id: string): Promise<{ project: Project; media: Record<string, MediaAsset> } | null> {
  const db = await getDB();
  const record = await db.get('projects', id);
  if (!record) return null;

  const media: Record<string, MediaAsset> = {};
  for (const meta of record.mediaMeta) {
    const blob = await db.get('mediaBlobs', meta.id);
    if (!blob) continue;
    media[meta.id] = { ...meta, url: URL.createObjectURL(blob) };
  }
  return { project: record.project, media };
}

export async function listSavedProjects(): Promise<{ id: string; name: string; updatedAt: number }[]> {
  const db = await getDB();
  const keys = await db.getAllKeys('projects');
  const out: { id: string; name: string; updatedAt: number }[] = [];
  for (const key of keys) {
    const record = await db.get('projects', key);
    if (record) out.push({ id: record.project.id, name: record.project.name, updatedAt: record.project.updatedAt });
  }
  return out.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function deleteProjectFromDB(id: string) {
  const db = await getDB();
  await db.delete('projects', id);
}
