/** What someone is in the middle of. A race wins when they have two devices open. */
export type Busy = 'race' | 'test' | null;

export const busyWith = (values: unknown[]): Busy => (values.includes('race') ? 'race' : values.includes('test') ? 'test' : null);
