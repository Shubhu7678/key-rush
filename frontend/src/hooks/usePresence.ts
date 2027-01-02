import { useEffect, useRef, useState } from 'react';
import { leavePresence, sendPresence } from '../api';
import { useBusyNow } from '../lib/busy';

const HEARTBEAT_MS = 30_000;
/** A tab behind another one still counts for this long. After that it is one somebody forgot about. */
const HIDDEN_MS = 10 * 60_000;
/** Going back and forth between tabs is not reported again this soon. */
const JUST_TOLD_MS = 10_000;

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
  const busy = useBusyNow();
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const beatNow = useRef<() => void>(() => undefined);
  useEffect(() => {
    // A browser driven by a script is not a person.
    if (navigator.webdriver) return;
    const id = clientId();
    let cancelled = false;
    let seenAt = 0;
    let hiddenSince = document.visibilityState === 'visible' ? 0 : Date.now();
    const beat = () => {
      const hidden = document.visibilityState !== 'visible';
      if (hidden && Date.now() - hiddenSince > HIDDEN_MS) return;
      seenAt = hidden ? 0 : Date.now();
      sendPresence(token, id, busyRef.current, hidden).then(({ online: count }) => { if (!cancelled) setOnline(count); }).catch(() => undefined);
    };
    beat();
    beatNow.current = beat;
    const timer = window.setInterval(beat, HEARTBEAT_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') { hiddenSince = 0; if (Date.now() - seenAt > JUST_TOLD_MS) beat(); } else hiddenSince = Date.now();
    };
    const onLeave = () => leavePresence(id);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onLeave);
    return () => {
      cancelled = true;
      beatNow.current = () => undefined;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onLeave);
    };
  }, [token]);
  // Tell the others when a test or race starts or ends. The short wait skips a run that is restarted at once.
  const told = useRef(busy);
  useEffect(() => {
    if (told.current === busy) return;
    const timer = window.setTimeout(() => { told.current = busy; beatNow.current(); }, 500);
    return () => window.clearTimeout(timer);
  }, [busy]);
  return online;
}
