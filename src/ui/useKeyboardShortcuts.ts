import { useEffect } from 'react';
import { useStore } from '../store/useStore';

function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable || el.tagName === 'SELECT';
}

export function useKeyboardShortcuts() {
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (isTypingTarget(e.target)) return;
      const store = useStore.getState();
      const mod = e.metaKey || e.ctrlKey;

      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) store.redo();
        else store.undo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        store.redo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        if (store.selection.length) store.duplicateModules(store.selection);
        return;
      }
      if (mod && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        store.select(store.project.modules.map((m) => m.id));
        return;
      }
      if ((e.key === 'Backspace' || e.key === 'Delete') && store.selection.length) {
        e.preventDefault();
        store.deleteModules(store.selection);
        return;
      }
      if (e.key.startsWith('Arrow') && store.selection.length) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        const selected = store.project.modules.filter((m) => store.selection.includes(m.id) && !m.locked);
        store.updateModules(selected.map((m) => ({ id: m.id, patch: { x: m.x + dx, y: m.y + dy } })));
        return;
      }
      if (e.key === 'Escape') {
        store.clearSelection();
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
