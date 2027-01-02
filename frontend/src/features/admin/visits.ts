import type { AdminOverview } from '../../api';
import { ordinal, plural, shortDate } from '../../lib/format';
import { t } from '../../lib/i18n';

export type Log = AdminOverview['logs'][number];
export type EventKind = 'test' | 'race' | 'login' | 'signup' | 'other';
export interface VisitEvent { id: string; at: string; kind: EventKind; what: string; wpm: number | null; place: number | null }
export interface ActiveDay { date: string; label: string; summary: string; best: number; events: VisitEvent[] }
/** Everything one person did lately. `speeds` runs from oldest to newest; the days and their events from newest to oldest. */
export interface ActivePerson { id: string; person: string | null; who: string; at: string; days: ActiveDay[]; speeds: number[]; best: number; average: number; summary: string }

export function timeAgo(value: string) {
  const seconds = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return t('just now');
  if (seconds < 3600) return t('{0}m ago', Math.floor(seconds / 60));
  if (seconds < 86400) return t('{0}h ago', Math.floor(seconds / 3600));
  return shortDate(value);
}

const ACTIONS = /^(.+?) ((?:finished|saved|signed|created|beat|lost) .+)$/;

const count = (value: number, one: string, many = `${one}s`) => (value === 1 ? t(one) : `${value} ${t(many)}`);
const sentence = (text: string) => text[0].toUpperCase() + text.slice(1);

/** The sentences the server keeps about what somebody did, which are always in English. */
const KNOWN: Array<[RegExp, (...found: string[]) => string]> = [
  [/^(\d+)s test$/, (seconds) => t('{0} second test', seconds)],
  [/^(\d+)-word test$/, (words) => t('{0} word test', words)],
  [/^typed their own text at (\d+) WPM$/, (wpm) => t('typed their own text at {0} WPM', wpm)],
  [/^created a (\d+) WPM challenge$/, (wpm) => t('created a {0} WPM challenge', wpm)],
  [/^beat (.+)'s challenge$/, (name) => t("beat {0}'s challenge", name)],
  [/^lost to (.+)'s challenge$/, (name) => t("lost to {0}'s challenge", name)],
  [/^saved (\d+) (?:guest|late) runs? to their account$/, (runs) => t('saved {0} to their account', plural(Number(runs), 'run'))],
];
function actionText(action: string) {
  for (const [pattern, text] of KNOWN) {
    const found = pattern.exec(action);
    if (found) return text(...found.slice(1));
  }
  return t(action);
}

/** Events saved before names and speeds had their own fields are read back from their sentence. */
export function readLog(log: Log): VisitEvent & { who: string } {
  const known = log.who && log.message.startsWith(`${log.who} `) ? log.who : null;
  const match = known ? null : ACTIONS.exec(log.message);
  const name = known ?? match?.[1] ?? log.who ?? 'Someone';
  const guest = /^Guest ([0-9a-f]{4})$/.exec(name);
  const who = guest ? t('Guest {0}', guest[1]) : name === 'Someone' ? t('Someone') : name;
  let action = known ? log.message.slice(known.length + 1) : match?.[2] ?? log.message;
  let wpm = log.wpm ?? null;
  let kind: EventKind = log.type === 'login' || log.type === 'signup' ? log.type : 'other';
  let place: number | null = null;
  if (log.type === 'run' && action.startsWith('finished ')) {
    const speed = / at (\d+) WPM$/.exec(action);
    if (speed) { wpm ??= Number(speed[1]); action = action.slice(0, speed.index); }
    kind = action.startsWith('finished a race') ? 'race' : 'test';
    place = Number(/in place (\d+)$/.exec(action)?.[1]) || null;
    action = kind === 'race' ? (place ? t('race, {0} place', ordinal(place)) : t('race'))
      : actionText(action.replace(/^finished (an? |the )?/, ''));
  } else action = actionText(action);
  return { id: log.id, at: log.at, kind, what: sentence(action), wpm, place, who };
}

const bestOf = (events: VisitEvent[]) => Math.max(0, ...events.map((event) => event.wpm ?? 0));

/** Such as "24 tests, 2 races". Sign-ins are only counted when there is nothing else to tell. */
function summarise(events: VisitEvent[]) {
  const of = (...kinds: EventKind[]) => events.filter((event) => kinds.includes(event.kind));
  const [tests, races, signups, logins, others] = [of('test').length, of('race').length, of('signup'), of('login'), of('other')];
  const parts = [tests && count(tests, '1 test', 'tests'), races && count(races, '1 race', 'races'), signups.length && t('new account')].filter(Boolean);
  if (parts.length) return sentence(parts.join(', '));
  if (others.length) return others.length === 1 ? others[0].what : t('{0} other events', others.length);
  return logins.length === 1 ? logins[0].what : t('{0} sign-ins', logins.length);
}

/** The day it was for whoever is looking. */
const dayOf = (date: Date) => `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;

function byDay(events: VisitEvent[], now: Date): ActiveDay[] {
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const days = new Map<string, VisitEvent[]>();
  for (const event of events) {
    const date = dayOf(new Date(event.at));
    days.set(date, [...(days.get(date) ?? []), event]);
  }
  return [...days].map(([date, own]) => ({
    date,
    label: date === dayOf(now) ? t('Today') : date === dayOf(yesterday) ? t('Yesterday') : shortDate(own[0].at),
    summary: summarise(own),
    best: bestOf(own),
    events: own,
  }));
}

/** One entry per person, whoever did something last first. Visitors without a name share one. */
export function groupPeople(logs: Log[], show: (kind: EventKind) => boolean = () => true, now = new Date()): ActivePerson[] {
  const people = new Map<string, { person: string | null; who: string; events: VisitEvent[] }>();
  for (const log of logs) {
    const { who, ...event } = readLog(log);
    if (!show(event.kind)) continue;
    const key = log.person ?? who;
    const known = people.get(key);
    if (known) known.events.push(event);
    else people.set(key, { person: log.person ?? null, who: !log.person && who === t('Someone') ? t('Unnamed visitors') : who, events: [event] });
  }
  return [...people].map(([id, { person, who, events }]) => {
    const speeds = events.flatMap((event) => (event.wpm ? [event.wpm] : [])).reverse();
    const average = speeds.length ? Math.round(speeds.reduce((sum, wpm) => sum + wpm, 0) / speeds.length) : 0;
    return { id, person, who, at: events[0].at, days: byDay(events, now), speeds, best: bestOf(events), average, summary: summarise(events) };
  });
}
