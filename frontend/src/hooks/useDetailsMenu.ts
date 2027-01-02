import { useCallback, useEffect, useRef } from 'react';

/** A <details> stays open until its summary is clicked again. This closes it the way a menu closes: a press outside it, or Escape. */
export function useDetailsMenu() {
  const menu = useRef<HTMLDetailsElement>(null);
  const close = useCallback(() => { if (menu.current) menu.current.open = false; }, []);
  useEffect(() => {
    const closeOutside = (event: Event) => {
      if (!menu.current?.open) return;
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !menu.current.contains(event.target as Node)) close();
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOutside);
    return () => { document.removeEventListener('pointerdown', closeOutside); document.removeEventListener('keydown', closeOutside); };
  }, [close]);
  return { menu, close };
}
