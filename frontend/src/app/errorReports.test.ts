import { describe, expect, it } from 'vitest';
import { RequestError } from '../api';
import { isWorthReporting } from './errorReports';

describe('which problems are reported', () => {
  it('reports real mistakes in the app', () => {
    expect(isWorthReporting(new TypeError("Cannot read properties of undefined (reading 'wpm')"))).toBe(true);
    expect(isWorthReporting('something odd')).toBe(true);
  });
  it('leaves out lost connections and answers from the server', () => {
    expect(isWorthReporting(new TypeError('Failed to fetch'))).toBe(false);
    expect(isWorthReporting(new TypeError('Load failed'))).toBe(false);
    expect(isWorthReporting(new RequestError('Too many requests.', 429))).toBe(false);
  });
  it('leaves out browser extensions and noise', () => {
    const extension = new Error('x is not defined');
    extension.stack = 'Error at chrome-extension://abc/content.js:1:1';
    expect(isWorthReporting(extension)).toBe(false);
    expect(isWorthReporting('Script error.')).toBe(false);
    expect(isWorthReporting('ResizeObserver loop completed with undelivered notifications.')).toBe(false);
    expect(isWorthReporting(undefined)).toBe(false);
  });
});
