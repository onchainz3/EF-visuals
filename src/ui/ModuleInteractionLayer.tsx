import { useRef } from 'react';
import { useStore } from '../store/useStore';
import type { Module } from '../types';
import type { ViewTransform } from '../engine/viewTransform';

type HandleDir = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

const HANDLES: HandleDir[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

const HANDLE_CURSOR: Record<HandleDir, string> = {
  n: 'ns-resize',
  s: 'ns-resize',
  e: 'ew-resize',
  w: 'ew-resize',
  ne: 'nesw-resize',
  sw: 'nesw-resize',
  nw: 'nwse-resize',
  se: 'nwse-resize',
};

const MIN_SIZE = 12;

interface DragOrigin {
  pointerId: number;
  startX: number;
  startY: number;
  origins: { id: string; x: number; y: number; w: number; h: number }[];
  firstMove: boolean;
}

export function ModuleInteractionLayer({ transform }: { transform: ViewTransform }) {
  const modules = useStore((s) => s.project.modules);
  const selection = useStore((s) => s.selection);
  const toggleSelect = useStore((s) => s.toggleSelect);
  const select = useStore((s) => s.select);
  const updateModules = useStore((s) => s.updateModules);

  const dragRef = useRef<DragOrigin | null>(null);
  const resizeRef = useRef<(DragOrigin & { dir: HandleDir; moduleId: string }) | null>(null);

  function beginMove(e: React.PointerEvent, module: Module) {
    if (module.locked) return;
    e.stopPropagation();
    const additive = e.shiftKey || e.metaKey || e.ctrlKey;
    let nextSelection = selection;
    if (!selection.includes(module.id)) {
      nextSelection = additive ? [...selection, module.id] : [module.id];
      select(nextSelection);
    } else if (additive) {
      toggleSelect(module.id, true);
      nextSelection = selection.filter((id) => id !== module.id);
    }

    const ids = nextSelection.includes(module.id) ? nextSelection : [module.id];
    const originModules = modules.filter((m) => ids.includes(m.id) && !m.locked);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origins: originModules.map((m) => ({ id: m.id, x: m.x, y: m.y, w: m.w, h: m.h })),
      firstMove: true,
    };
    (e.target as Element).setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: React.PointerEvent) {
    if (resizeRef.current && resizeRef.current.pointerId === e.pointerId) {
      const r = resizeRef.current;
      const dx = (e.clientX - r.startX) / transform.scale;
      const dy = (e.clientY - r.startY) / transform.scale;
      const o = r.origins[0];
      let { x, y, w, h } = o;
      if (r.dir.includes('e')) w = Math.max(MIN_SIZE, o.w + dx);
      if (r.dir.includes('s')) h = Math.max(MIN_SIZE, o.h + dy);
      if (r.dir.includes('w')) {
        w = Math.max(MIN_SIZE, o.w - dx);
        x = o.x + (o.w - w);
      }
      if (r.dir.includes('n')) {
        h = Math.max(MIN_SIZE, o.h - dy);
        y = o.y + (o.h - h);
      }
      updateModules([{ id: r.moduleId, patch: { x, y, w, h } }], { commit: r.firstMove });
      r.firstMove = false;
      return;
    }

    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = (e.clientX - d.startX) / transform.scale;
    const dy = (e.clientY - d.startY) / transform.scale;
    updateModules(
      d.origins.map((o) => ({ id: o.id, patch: { x: o.x + dx, y: o.y + dy } })),
      { commit: d.firstMove },
    );
    d.firstMove = false;
  }

  function onPointerUp() {
    dragRef.current = null;
    resizeRef.current = null;
  }

  function beginResize(e: React.PointerEvent, module: Module, dir: HandleDir) {
    e.stopPropagation();
    resizeRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origins: [{ id: module.id, x: module.x, y: module.y, w: module.w, h: module.h }],
      firstMove: true,
      dir,
      moduleId: module.id,
    };
    (e.target as Element).setPointerCapture(e.pointerId);
  }

  return (
    <div
      className="interaction-layer"
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) select([]);
      }}
    >
      {[...modules]
        .sort((a, b) => a.zIndex - b.zIndex)
        .map((module) => {
          const isSelected = selection.includes(module.id);
          return (
            <div
              key={module.id}
              data-module-id={module.id}
              className={`module-hit${isSelected ? ' selected' : ''}${module.locked ? ' locked' : ''}`}
              style={{
                left: module.x,
                top: module.y,
                width: module.w,
                height: module.h,
                transform: `rotate(${module.rotation}deg)`,
                zIndex: Math.round(module.zIndex) + 1000,
              }}
              onPointerDown={(e) => beginMove(e, module)}
            >
              {isSelected && selection.length === 1 && !module.locked && (
                <>
                  {HANDLES.map((dir) => (
                    <div
                      key={dir}
                      className={`handle handle-${dir}`}
                      style={{ cursor: HANDLE_CURSOR[dir] }}
                      onPointerDown={(e) => beginResize(e, module, dir)}
                    />
                  ))}
                </>
              )}
            </div>
          );
        })}
    </div>
  );
}
