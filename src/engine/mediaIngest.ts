import { nanoid } from 'nanoid';
import type { MediaAsset } from '../types';

const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']);
const VIDEO_TYPES = new Set(['video/mp4', 'video/webm']);

export function isSupportedMedia(file: File): boolean {
  return IMAGE_TYPES.has(file.type) || VIDEO_TYPES.has(file.type);
}

export function ingestFile(file: File): Promise<MediaAsset> {
  const url = URL.createObjectURL(file);
  if (IMAGE_TYPES.has(file.type)) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ id: nanoid(10), name: file.name, type: 'image', mimeType: file.type, url, width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () => reject(new Error(`Could not read image: ${file.name}`));
      img.src = url;
    });
  }
  if (VIDEO_TYPES.has(file.type)) {
    return new Promise((resolve, reject) => {
      const video = document.createElement('video');
      video.onloadedmetadata = () =>
        resolve({ id: nanoid(10), name: file.name, type: 'video', mimeType: file.type, url, width: video.videoWidth, height: video.videoHeight, duration: video.duration });
      video.onerror = () => reject(new Error(`Could not read video: ${file.name}`));
      video.src = url;
    });
  }
  return Promise.reject(new Error(`Unsupported file type: ${file.type || file.name}`));
}

export async function ingestFiles(files: FileList | File[]): Promise<MediaAsset[]> {
  const list = Array.from(files).filter(isSupportedMedia);
  const results: MediaAsset[] = [];
  for (const file of list) {
    try {
      results.push(await ingestFile(file));
    } catch (e) {
      console.warn(e);
    }
  }
  return results;
}
