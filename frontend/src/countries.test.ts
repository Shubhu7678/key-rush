import { describe, expect, it } from 'vitest';
import { countryFlag, countries, detectCountry } from './countries';

describe('countries', () => {
  it('prefers the time zone over the browser language', () => {
    expect(detectCountry('Asia/Kolkata', ['en-US'])).toBe('IN');
    expect(detectCountry('Etc/UTC', ['fr-CA', 'en'])).toBe('CA');
    expect(detectCountry('Etc/UTC', ['en'])).toBeNull();
  });

  it('builds flags and a full sorted list', () => {
    expect(countryFlag('IN')).toBe('🇮🇳');
    expect(countries.length).toBeGreaterThan(240);
    expect(countries.find((country) => country.code === 'IN')?.name).toBe('India');
  });
});
