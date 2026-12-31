import { beforeEach, describe, expect, it } from 'vitest';
import { keepRenewedLogin, loginNeedsRenewal, newestLogin } from './login';

const KEY = 'keyrush-token';
const DAY = 86_400;
const login = (sub: string, iat: number) => `h.${btoa(JSON.stringify({ sub, iat })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')}.s`;

describe('staying signed in', () => {
  beforeEach(() => localStorage.clear());

  it('uses a renewed login of the same account', () => {
    localStorage.setItem(KEY, login('a', 200));
    expect(newestLogin(login('a', 100))).toBe(login('a', 200));
  });

  it('never uses another account, an older login or a broken one', () => {
    const mine = login('a', 100);
    for (const stored of [login('b', 200), login('a', 50), 'broken']) {
      localStorage.setItem(KEY, stored);
      expect(newestLogin(mine)).toBe(mine);
    }
  });

  it('does not sign someone back in after they signed out or switched account', () => {
    keepRenewedLogin(login('a', 200));
    expect(localStorage.getItem(KEY)).toBeNull();
    localStorage.setItem(KEY, login('b', 100));
    keepRenewedLogin(login('a', 200));
    expect(localStorage.getItem(KEY)).toBe(login('b', 100));
  });

  it('asks for a new login once a day', () => {
    const token = login('a', 10 * DAY);
    localStorage.setItem(KEY, token);
    expect(loginNeedsRenewal(token, 10.5 * DAY * 1000)).toBe(false);
    expect(loginNeedsRenewal(token, 11 * DAY * 1000)).toBe(true);
    keepRenewedLogin(login('a', 11 * DAY));
    expect(loginNeedsRenewal(token, 11.5 * DAY * 1000)).toBe(false);
  });
});
