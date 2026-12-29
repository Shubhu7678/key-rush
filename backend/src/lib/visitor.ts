import type { Request } from 'express';

const header = (request: Request, name: string) => String(request.headers[name] ?? '');

/** Test browsers, link previews, crawlers and the pictures Vercel takes of each new deployment: not people. */
export function isAutomated(request: Request) {
  return /headless|bot\b|crawler|spider|screenshot|lighthouse|preview/i.test(header(request, 'user-agent'));
}

/**
 * Roughly where and on what someone is visiting. The IP address is never read or stored: Vercel turns it
 * into a country and city before the request gets here. Elsewhere the browser's own guess is used.
 */
export function describeVisitor(request: Request, guessedCountry?: unknown) {
  const agent = header(request, 'user-agent');
  const device = /iPhone/.test(agent) ? 'iPhone' : /iPad/.test(agent) ? 'iPad' : /Android/.test(agent) ? 'Android'
    : /Windows/.test(agent) ? 'Windows' : /Macintosh|Mac OS X/.test(agent) ? 'Mac' : /CrOS/.test(agent) ? 'Chromebook' : /Linux/.test(agent) ? 'Linux' : '';
  const browser = /Edg(e|A|iOS)?\//.test(agent) ? 'Edge' : /OPR\//.test(agent) ? 'Opera' : /SamsungBrowser\//.test(agent) ? 'Samsung Internet'
    : /Firefox\/|FxiOS\//.test(agent) ? 'Firefox' : /Chrome\/|CriOS\//.test(agent) ? 'Chrome' : /Safari\//.test(agent) ? 'Safari' : '';
  const country = [header(request, 'x-vercel-ip-country'), String(guessedCountry ?? '')].find((code) => /^[A-Z]{2}$/.test(code)) ?? '';
  let city = '';
  try {
    city = decodeURIComponent(header(request, 'x-vercel-ip-city')).slice(0, 60);
  } catch {
    // A malformed header is not worth failing a heartbeat over.
  }
  return { country, city, device, browser };
}
