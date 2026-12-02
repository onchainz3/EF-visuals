import { Container, Graphics, Text } from 'pixi.js';
import type { AnnotationKind, Module, OverlaySettings } from '../types';
import { SeededRandom } from './random';

function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return h >>> 0;
}

function visible(settings: OverlaySettings, kind: AnnotationKind): boolean {
  return settings.visibleKinds.includes(kind);
}

const LABEL_STYLE_BASE = { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' };

export function buildOverlay(container: Container, modules: Module[], canvasW: number, canvasH: number, overlay: OverlaySettings) {
  container.removeChildren().forEach((c) => c.destroy({ children: true }));
  if (!overlay.enabled || modules.length === 0) return;

  const color = overlay.color;
  const alpha = overlay.opacity;
  const thickness = Math.max(0.5, overlay.thickness);
  const fontSize = Math.max(8, Math.round(canvasW * 0.0075));

  // ---- construction grid: full-canvas dotted lines ----
  if (visible(overlay, 'constructionGrid')) {
    const divisions = Math.max(2, Math.round(3 + overlay.density * 10));
    const g = new Graphics();
    const stepX = canvasW / divisions;
    const stepY = canvasH / divisions;
    const dash = 4;
    const gap = 6;
    for (let i = 1; i < divisions; i++) {
      const x = i * stepX;
      for (let y = 0; y < canvasH; y += dash + gap) g.rect(x - thickness / 2, y, thickness, dash).fill({ color, alpha: alpha * 0.5 });
      const y = i * stepY;
      for (let x2 = 0; x2 < canvasW; x2 += dash + gap) g.rect(x2, y - thickness / 2, dash, thickness).fill({ color, alpha: alpha * 0.5 });
    }
    container.addChild(g);
  }

  // ---- grid intersection markers ----
  if (visible(overlay, 'gridIntersection')) {
    const divisions = Math.max(2, Math.round(3 + overlay.density * 10));
    const g = new Graphics();
    for (let i = 1; i < divisions; i++) {
      for (let j = 1; j < divisions; j++) {
        const x = (i * canvasW) / divisions;
        const y = (j * canvasH) / divisions;
        g.circle(x, y, 1.2).fill({ color, alpha: alpha * 0.6 });
      }
    }
    container.addChild(g);
  }

  const sorted = [...modules].filter((m) => m.visible).sort((a, b) => a.zIndex - b.zIndex);
  const seed = hashString(sorted.map((m) => m.id).join(',')) || 1;
  const rng = new SeededRandom(seed);

  const connectionChance = 0.15 + overlay.density * 0.6;
  const anchors = sorted.map((m) => ({ x: m.x, y: m.y, cx: m.x + m.w / 2, cy: m.y + m.h / 2, m }));

  // ---- connecting lines (straight + bezier) between module anchors ----
  if (visible(overlay, 'line') || visible(overlay, 'bezier')) {
    const g = new Graphics();
    for (let i = 0; i < anchors.length - 1; i++) {
      if (!rng.bool(connectionChance)) continue;
      const a = anchors[i];
      const b = anchors[rng.int(i + 1, anchors.length - 1)];
      const useBezier = visible(overlay, 'bezier') && (!visible(overlay, 'line') || rng.bool(0.5));
      g.moveTo(a.x, a.y);
      if (useBezier) {
        g.quadraticCurveTo(a.x, b.y, b.x, b.y);
      } else {
        g.lineTo(b.x, b.y);
      }
      g.stroke({ width: thickness, color, alpha: alpha * 0.55 });
    }
    container.addChild(g);
  }

  // ---- per-module annotations ----
  sorted.forEach((m, idx) => {
    if (visible(overlay, 'anchor') || visible(overlay, 'marker')) {
      const g = new Graphics();
      const corners = [
        [m.x, m.y],
        [m.x + m.w, m.y],
        [m.x, m.y + m.h],
        [m.x + m.w, m.y + m.h],
      ];
      corners.forEach(([cx, cy], i) => {
        if (visible(overlay, 'anchor') && i % 2 === 0) g.circle(cx, cy, 2.4).fill({ color, alpha });
        if (visible(overlay, 'marker') && i % 2 === 1) {
          const s = 3.2;
          g.rect(cx - s / 2, cy - s / 2, s, s).stroke({ width: thickness, color, alpha });
        }
      });
      container.addChild(g);
    }

    if (visible(overlay, 'crosshair')) {
      const g = new Graphics();
      const cx = m.x + m.w / 2;
      const cy = m.y + m.h / 2;
      const r = Math.min(10, Math.min(m.w, m.h) * 0.08);
      g.moveTo(cx - r, cy).lineTo(cx + r, cy).stroke({ width: thickness, color, alpha: alpha * 0.8 });
      g.moveTo(cx, cy - r).lineTo(cx, cy + r).stroke({ width: thickness, color, alpha: alpha * 0.8 });
      container.addChild(g);
    }

    if (visible(overlay, 'coordinates')) {
      const t = new Text({ text: `${Math.round(m.x)}, ${Math.round(m.y)}`, style: { ...LABEL_STYLE_BASE, fontSize, fill: color } });
      t.position.set(m.x + 6, m.y + 4);
      t.alpha = alpha;
      container.addChild(t);
    }

    if (visible(overlay, 'moduleId')) {
      const t = new Text({ text: m.id.slice(0, 4).toUpperCase(), style: { ...LABEL_STYLE_BASE, fontSize, fill: color } });
      t.position.set(m.x + 6, m.y + m.h - fontSize - 6);
      t.alpha = alpha * 0.85;
      container.addChild(t);
    }

    if (visible(overlay, 'figureNumber')) {
      const t = new Text({ text: `[ FIG. ${String(idx + 1).padStart(2, '0')} ]`, style: { ...LABEL_STYLE_BASE, fontSize, fill: color } });
      t.position.set(m.x + m.w - t.width - 6, m.y + m.h - fontSize - 6);
      t.alpha = alpha * 0.85;
      container.addChild(t);
    }

    if (visible(overlay, 'label')) {
      const t = new Text({ text: m.name.toUpperCase(), style: { ...LABEL_STYLE_BASE, fontSize: fontSize * 0.9, fill: color } });
      t.position.set(m.x + m.w - t.width - 6, m.y + 4);
      t.alpha = alpha * 0.7;
      container.addChild(t);
    }
  });
}
