/**
 * One read shared by everyone who asks for it. The answer is kept in this server's memory for `keepMs`, and people who
 * arrive while it is being read wait for that same read. Only for data that is the same for every visitor.
 * To move this to Redis later, only this file has to change.
 */
export function shared<T>(keepMs: number, read: () => Promise<T>) {
  let kept: { value: T; until: number } | null = null;
  let reading: Promise<T> | null = null;
  let turn = 0;
  return {
    async get(): Promise<T> {
      if (kept && kept.until > Date.now()) return kept.value;
      if (reading) return reading;
      const mine = turn;
      const started = read().then((value) => {
        // Forgotten while it was being read: what came back may already be out of date.
        if (mine === turn) kept = { value, until: Date.now() + keepMs };
        return value;
      }).finally(() => { if (mine === turn) reading = null; });
      reading = started;
      return started;
    },
    forget() { turn += 1; kept = null; reading = null; },
  };
}
