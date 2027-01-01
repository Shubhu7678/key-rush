import { describe, expect, it, vi } from 'vitest';
import { createFlights, isStopped } from './flights';

function setup() {
  const sent: AbortSignal[] = [];
  let answer: (value: string) => void = () => undefined;
  const ask = vi.fn((signal: AbortSignal) => new Promise<string>((done, fail) => {
    sent.push(signal);
    answer = done;
    signal.addEventListener('abort', () => fail(signal.reason));
  }));
  return { flights: createFlights(), ask, sent, answer: (value: string) => answer(value) };
}

describe('requests on their way', () => {
  it('sends the same question once', async () => {
    const { flights, ask, answer } = setup();
    const both = [flights.join('a', ask), flights.join('a', ask, new AbortController().signal)];
    answer('yes');
    expect(await Promise.all(both)).toEqual(['yes', 'yes']);
    expect(ask).toHaveBeenCalledTimes(1);
    void flights.join('a', ask);
    expect(ask).toHaveBeenCalledTimes(2);
  });
  it('stops only when the last one leaves', async () => {
    const { flights, ask, sent, answer } = setup();
    const [one, two] = [new AbortController(), new AbortController()];
    const first = flights.join('a', ask, one.signal);
    const second = flights.join('a', ask, two.signal);
    one.abort();
    expect(isStopped(await first.catch((reason) => reason))).toBe(true);
    expect(sent[0].aborted).toBe(false);
    answer('yes');
    expect(await second).toBe('yes');
    two.abort();
    expect(sent[0].aborted).toBe(false);
  });
  it('asks again after a question was stopped', async () => {
    const { flights, ask, sent, answer } = setup();
    const one = new AbortController();
    const first = flights.join('a', ask, one.signal);
    one.abort();
    await first.catch(() => undefined);
    expect(sent[0].aborted).toBe(true);
    const again = flights.join('a', ask, new AbortController().signal);
    answer('new');
    expect(await again).toBe('new');
  });
  it('never stops what someone wants in any case', async () => {
    const { flights, ask, sent, answer } = setup();
    const wanted = flights.join('a', ask);
    const one = new AbortController();
    flights.join('a', ask, one.signal).catch(() => undefined);
    one.abort();
    expect(sent[0].aborted).toBe(false);
    answer('yes');
    expect(await wanted).toBe('yes');
  });
  it('can stop everything of one account', async () => {
    const { flights, ask, sent } = setup();
    const mine = flights.join('GET me /a', ask);
    flights.cancel((key) => key.startsWith('GET me '));
    expect(isStopped(await mine.catch((reason) => reason))).toBe(true);
    expect(sent[0].aborted).toBe(true);
  });
});
