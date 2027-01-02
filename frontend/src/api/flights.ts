/**
 * Questions to the server that are on their way. The same one asked twice at once is sent once, and it is stopped when
 * everyone who asked has left. Someone who asks without a signal wants the answer whatever happens.
 */
interface Flight { promise: Promise<unknown>; stop: AbortController; waiting: number; wanted: boolean }

const stopped = () => new DOMException('Nobody is waiting for this any more.', 'AbortError');
export const isStopped = (reason: unknown) => reason instanceof DOMException && reason.name === 'AbortError';

export function createFlights() {
  const flights = new Map<string, Flight>();
  return {
    join<T>(key: string, ask: (signal: AbortSignal) => Promise<T>, signal?: AbortSignal | null): Promise<T> {
      if (signal?.aborted) return Promise.reject(stopped());
      let flight = flights.get(key);
      if (!flight) {
        const stop = new AbortController();
        const created: Flight = { stop, waiting: 0, wanted: false, promise: Promise.resolve() };
        created.promise = ask(stop.signal).finally(() => { if (flights.get(key) === created) flights.delete(key); });
        // Everyone who asked hears about a failure below. When they have all left, nobody needs to.
        created.promise.catch(() => undefined);
        flights.set(key, created);
        flight = created;
      }
      const mine = flight;
      if (!signal) {
        mine.wanted = true;
        return mine.promise as Promise<T>;
      }
      mine.waiting += 1;
      return new Promise<T>((done, fail) => {
        const leave = () => {
          fail(stopped());
          mine.waiting -= 1;
          if (mine.waiting || mine.wanted) return;
          if (flights.get(key) === mine) flights.delete(key);
          mine.stop.abort(stopped());
        };
        signal.addEventListener('abort', leave, { once: true });
        const settled = () => signal.removeEventListener('abort', leave);
        mine.promise.then((value) => { settled(); done(value as T); }, (reason) => { settled(); fail(reason); });
      });
    },
    /** Nobody new joins these. Whoever is waiting already still gets their answer. */
    forget(matches: (key: string) => boolean) {
      for (const key of [...flights.keys()]) if (matches(key)) flights.delete(key);
    },
    /** Stops these for everyone. */
    cancel(matches: (key: string) => boolean) {
      for (const [key, flight] of [...flights]) if (matches(key)) { flights.delete(key); flight.stop.abort(stopped()); }
    },
  };
}
