import { useEffect } from 'react';

/** Looks once straight away and then every `ms`, but not while the tab is out of sight. Nothing is done while `active` is false. */
export function useVisibleInterval(look: (isStopped: () => boolean) => void, ms: number, active: boolean, deps: unknown[]) {
  useEffect(() => {
    if (!active) return;
    let stopped = false;
    const lookIfVisible = () => { if (document.visibilityState === 'visible') look(() => stopped); };
    lookIfVisible();
    const timer = window.setInterval(lookIfVisible, ms);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [active, ms, ...deps]);
}
