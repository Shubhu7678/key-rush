/** Thrown instead of asking a service that has just failed several times in a row. */
export class Resting extends Error {
  constructor(service: string) { super(`${service} is not answering, so it is left alone for a moment`); this.name = 'Resting'; }
}

/**
 * Stops asking an outside service that keeps failing, so nobody waits for an answer that will not come. After `restMs`
 * one more try decides: if it works everything is normal again, otherwise it rests once more.
 * Each server instance notices this for itself.
 */
export function steady(service: string, { after = 3, restMs = 60_000 } = {}) {
  let failures = 0;
  let until = 0;
  return {
    resting: () => Date.now() < until,
    /** `isOutage` tells a service that is down from one that answered "no", such as a wrong address. */
    async run<T>(job: () => Promise<T>, isOutage: (error: unknown) => boolean): Promise<T> {
      if (Date.now() < until) throw new Resting(service);
      try {
        const value = await job();
        failures = 0;
        return value;
      } catch (error) {
        failures = isOutage(error) ? failures + 1 : 0;
        if (failures >= after) {
          until = Date.now() + restMs;
          console.warn(`${service} failed ${failures} times in a row. Not asked again for ${Math.round(restMs / 1000)} seconds.`);
        }
        throw error;
      }
    },
  };
}
