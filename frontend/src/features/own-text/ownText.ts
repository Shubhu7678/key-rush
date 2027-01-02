const KEY = 'keyrush-own-text';
export const OWN_MOST = 3000;
export const OWN_LEAST = 20;

/** Turns what was pasted into something a keyboard can type: straight quotes, plain dashes, no invisible characters. */
export function typeable(text: string) {
  return text
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u2018\u2019\u201a\u2032]/g, "'")
    .replace(/[\u201c\u201d\u201e\u2033]/g, '"')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '-')
    .replace(/\t/g, '  ')
    .replace(/[\u00a0\u2000-\u200a\u202f]/g, ' ')
    .replace(/[\u200b-\u200f\u2028\u2029\ufeff\u00ad]/g, '')
    .replace(/[ ]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, OWN_MOST)
    .trimEnd();
}

/** The spaces a new line starts with are filled in, as an editor does. */
export function withIndent(passage: string, before: string, after: string) {
  if (after.length <= before.length || !after.endsWith('\n') || passage[after.length - 1] !== '\n') return after;
  let next = after;
  while (passage[next.length] === ' ') next += ' ';
  return next;
}

export function readOwnText() {
  try { return localStorage.getItem(KEY) ?? ''; } catch { return ''; }
}
export function keepOwnText(text: string) {
  try { localStorage.setItem(KEY, text); } catch { /* It just won't be there next time. */ }
}
