import { useEffect, useState } from 'react';
import { leavePresence, sendPresence } from './api';

const HEARTBEAT_MS = 30_000;

export function clientId() {
  // One id per browser, so several open tabs count as one person.
  let id = localStorage.getItem('keyrush-client-id');
  if (!id || !/^[a-z0-9-]{16,64}$/.test(id)) {
    id = crypto.randomUUID();
    localStorage.setItem('keyrush-client-id', id);
  }
  return id;
}

/** Tells the server this tab is open and returns how many people are online, guests included. */
export function usePresence(token: string) {
  const [online, setOnline] = useState<number | null>(null);
  useEffect(() => {
    // A browser driven by a script is not a person.
    if (navigator.webdriver) return;
    const id = clientId();
    let cancelled = false;
    const beat = () => {
      if (document.visibilityState !== 'visible') return;
      sendPresence(token, id).then(({ online: count }) => { if (!cancelled) setOnline(count); }).catch(() => undefined);
    };
    beat();
    const timer = window.setInterval(beat, HEARTBEAT_MS);
    const onVisibility = () => (document.visibilityState === 'visible' ? beat() : leavePresence(id));
    const onLeave = () => leavePresence(id);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onLeave);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onLeave);
    };
  }, [token]);
  return online;
}
