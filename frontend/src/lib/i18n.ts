import { createElement, Fragment, type ReactNode } from 'react';
import type { Language } from './hindi';

/**
 * The language of the app itself: menus, buttons and messages. It is separate from the language somebody types in.
 * The English text is the key, so the code stays readable and English needs no list of its own.
 */
const KEY = 'keyrush-app-language';

function saved(): Language {
  try { return localStorage.getItem(KEY) === 'hindi' ? 'hindi' : 'english'; } catch { return 'english'; }
}

export const appLanguage = saved();

/** For dates, times and country names. English keeps the format of the reader's own device. */
export const LOCALE = appLanguage === 'hindi' ? 'hi-IN' : undefined;

let words: Record<string, string> = {};
export function setWords(list: Record<string, string>) { words = list; }

/** Saves the choice and starts the app again, so that every text is read anew. */
export function changeAppLanguage(language: Language) {
  try { localStorage.setItem(KEY, language); } catch { return; }
  window.location.reload();
}

type Part = string | number | boolean | null | undefined;
const shown = (part: Part) => (part === null || part === undefined || typeof part === 'boolean' ? '' : String(part));

/** A text in the app's language. {0}, {1} and so on are filled in, in the order the sentence needs them. */
export function t(text: string, ...parts: Part[]) {
  const found = words[text] ?? text;
  return parts.length ? found.replace(/\{(\d+)\}/g, (_, index) => shown(parts[Number(index)])) : found;
}

/** The same, for a sentence with links or bold words inside. */
export function tx(text: string, ...parts: ReactNode[]) {
  const pieces = (words[text] ?? text).split(/\{(\d+)\}/);
  return createElement(Fragment, null, ...pieces.map((piece, index) => (index % 2 ? parts[Number(piece)] : piece)));
}

/** Messages of the server that carry a name or a number. */
const SERVER_PATTERNS: Array<[RegExp, string]> = [
  [/^This room is full\. (\d+) people can race together\.$/, 'This room is full. {0} people can race together.'],
  [/^You can have up to (\d+) friends and open requests\.$/, 'You can have up to {0} friends and open requests.'],
  [/^Only (.+) can start the race\.$/, 'Only {0} can start the race.'],
  [/^(.+) just went offline\.$/, '{0} just went offline.'],
  [/^(.+) can’t race right now\. Try again in a minute\.$/, '{0} can’t race right now. Try again in a minute.'],
];

/** The server always answers in English. */
export function serverText(message: string) {
  if (words[message]) return words[message];
  for (const [pattern, text] of SERVER_PATTERNS) {
    const match = pattern.exec(message);
    if (match) return t(text, match[1]);
  }
  return message;
}
