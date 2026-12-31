import type { AdminOverview } from './api';
import { ordinal } from './RaceRecord';

export type Log = AdminOverview['logs'][number];
export type EventKind = 'test' | 'race' | 'login' | 'signup' | 'other';
export interface VisitEvent { id: string; at: string; kind: EventKind; what: string; wpm: number | null; place: number | null }
export interface Visit { id: string; person: string | null; who: string; events: VisitEvent[]; speeds: number[]; best: number; summary: string }

export function timeAgo(value: string) {
  const seconds = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

/** Events by one person less than this far apart belong to the same visit. */
const GAP_MS = 60 * 60 * 1000;
const ACTIONS = /^(.+?) ((?:finished|saved|signed|created|beat|lost) .+)$/;

const count = (value: number, one: string, many = `${one}s`) => (value === 1 ? one : `${value} ${many}`);
const sentence = (text: string) => text[0].toUpperCase() + text.slice(1);

/** Events saved before names and speeds had their own fields are read back from their sentence. */
export function readLog(log: Log): VisitEvent & { who: string } {
  const known = log.who && log.message.startsWith(`${log.who} `) ? log.who : null;
  const match = known ? null : ACTIONS.exec(log.message);
  const who = known ?? match?.[1] ?? log.who ?? 'Someone';
  let action = known ? log.message.slice(known.length + 1) : match?.[2] ?? log.message;
  let wpm = log.wpm ?? null;
  let kind: EventKind = log.type === 'login' || log.type === 'signup' ? log.type : 'other';
  let place: number | null = null;
  if (log.type === 'run' && action.startsWith('finished ')) {
    const speed = / at (\d+) WPM$/.exec(action);
    if (speed) { wpm ??= Number(speed[1]); action = action.slice(0, speed.index); }
    kind = action.startsWith('finished a race') ? 'race' : 'test';
    place = Number(/in place (\d+)$/.exec(action)?.[1]) || null;
    action = kind === 'race' ? (place ? `race, ${ordinal(place)} place` : 'race')
      : action.replace(/^finished (a |the )?/, '').replace(/^(\d+)s test$/, '$1 second test').replace(/^(\d+)-word test$/, '$1 word test');
  }
  return { id: log.id, at: log.at, kind, what: sentence(action), wpm, place, who };
}

function summarise(events: VisitEvent[]) {
  if (events.length === 1) return events[0].what;
  const of = (kind: EventKind) => events.filter((event) => event.kind === kind);
  const [tests, races] = [of('test').length, of('race')];
  const parts: string[] = [];
  if (tests || races.length) parts.push([tests && count(tests, '1 test', 'tests'), races.length && count(races.length, tests ? 'a race' : '1 race', 'races')].filter(Boolean).join(' and '));
  const place = Math.min(...races.map((race) => race.place ?? Infinity));
  if (Number.isFinite(place)) parts.push(races.length > 1 ? `Best place ${ordinal(place)}` : `Came ${ordinal(place)}`);
  // One more fact at most: a new account matters more than another sign-in.
  const extra = of('signup')[0] ?? of('other')[0] ?? of('login')[0];
  if (extra && parts.length < 2) parts.push(extra.what);
  return parts.join('. ');
}

/** Groups events, newest first, into one entry per visit. */
export function groupVisits(logs: Log[], show: (kind: EventKind) => boolean = () => true): Visit[] {
  const visits: Array<{ key: string; person: string | null; who: string; events: VisitEvent[] }> = [];
  const latest = new Map<string, (typeof visits)[number]>();
  for (const log of logs) {
    const { who, ...event } = readLog(log);
    if (!show(event.kind)) continue;
    // "Someone" could be anyone, so those are never joined together.
    const key = log.person ?? (who === 'Someone' ? log.id : who);
    const open = latest.get(key);
    const last = open?.events[open.events.length - 1];
    if (open && last && Date.parse(last.at) - Date.parse(event.at) <= GAP_MS) { open.events.push(event); continue; }
    const visit = { key, person: log.person ?? null, who, events: [event] };
    latest.set(key, visit);
    visits.push(visit);
  }
  return visits.map(({ key, person, who, events }) => {
    const speeds = events.flatMap((event) => (event.wpm ? [event.wpm] : [])).reverse();
    // Named after its first event, so an opened visit stays open while new events arrive.
    return { id: `${key}-${events[events.length - 1].id}`, person, who, events, speeds, best: Math.max(0, ...speeds), summary: summarise(events) };
  });
}
