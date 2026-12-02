import { useEffect, useReducer, useRef, useState } from 'react';
import { useStore } from '../store/useStore';
import { FieldRenderer } from '../engine/pixiRenderer';
import { fitCanvas } from '../engine/viewTransform';
import { ModuleInteractionLayer } from './ModuleInteractionLayer';
import { activeRenderer } from '../engine/activeRenderer';

export function CompositionCanvas() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<FieldRenderer | null>(null);
  const [containerSize, setContainerSize] = useState({ w: 0, h: 0 });
  const [, forceTick] = useReducer((x: number) => x + 1, 0);

  const project = useStore((s) => s.project);
  const media = useStore((s) => s.media);
  const palette = project.palettes.find((p) => p.id === project.activePaletteId) ?? null;

  useEffect(() => {
    let disposed = false;
    const host = canvasHostRef.current;
    const renderer = new FieldRenderer();
    rendererRef.current = renderer;
    renderer.init(project.canvas).then(() => {
      if (disposed) {
        renderer.destroy();
        return;
      }
      // project.canvas may have changed (e.g. the demo project finished
      // loading) between this effect's mount and Pixi actually finishing its
      // own async init — resync against the live store state now.
      renderer.resizeCanvas(useStore.getState().project.canvas);
      host?.appendChild(renderer.canvasElement);
      activeRenderer.current = renderer;
      renderer.setOnMediaReady(() => forceTick());
      renderer.app.ticker.add(() => {
        renderer.tickGenerators(useStore.getState().project.modules, palette);
      });
      forceTick();
    });
    return () => {
      disposed = true;
      rendererRef.current = null;
      if (activeRenderer.current === renderer) activeRenderer.current = null;
      if (renderer.ready && renderer.canvasElement?.parentNode === host) {
        host?.removeChild(renderer.canvasElement);
      }
      renderer.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    rendererRef.current?.resizeCanvas(project.canvas);
  }, [project.canvas.width, project.canvas.height, project.canvas.backgroundColor]);

  useEffect(() => {
    rendererRef.current?.sync(project.modules, media, palette, project.overlay);
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect;
      setContainerSize({ w: r.width, h: r.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const transform = fitCanvas(containerSize.w, containerSize.h, project.canvas.width, project.canvas.height);

  return (
    <div ref={containerRef} className="canvas-viewport">
      <div
        className="canvas-stage"
        style={{
          width: project.canvas.width,
          height: project.canvas.height,
          transform: `translate(${transform.offsetX}px, ${transform.offsetY}px) scale(${transform.scale})`,
        }}
      >
        <div ref={canvasHostRef} className="canvas-host" />
        <ModuleInteractionLayer transform={transform} />
      </div>
    </div>
  );
}
