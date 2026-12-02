export interface ViewTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
}

export function fitCanvas(containerW: number, containerH: number, canvasW: number, canvasH: number, padding = 32): ViewTransform {
  const availW = Math.max(1, containerW - padding * 2);
  const availH = Math.max(1, containerH - padding * 2);
  const scale = Math.min(availW / canvasW, availH / canvasH, 1.5);
  const offsetX = (containerW - canvasW * scale) / 2;
  const offsetY = (containerH - canvasH * scale) / 2;
  return { scale, offsetX, offsetY };
}

export function worldToScreen(x: number, y: number, t: ViewTransform) {
  return { x: t.offsetX + x * t.scale, y: t.offsetY + y * t.scale };
}

export function screenToWorld(x: number, y: number, t: ViewTransform) {
  return { x: (x - t.offsetX) / t.scale, y: (y - t.offsetY) / t.scale };
}
