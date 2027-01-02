/** Hindi text. Its letters are joined, and what looks like one letter is often several key presses. */
export type Language = 'english' | 'hindi';

const DEVANAGARI = /[\u0900-\u097f]/;
export const hasHindi = (text: string) => DEVANAGARI.test(text);

const CONSONANT = '[\\u0915-\\u0939\\u0958-\\u095f\\u0978-\\u097f]\\u093c?';
// Consonants joined by a halant, then the vowel signs and dots that hang on them.
const LETTER = new RegExp(`(?:${CONSONANT}(?:\\u094d${CONSONANT})*\\u094d?|[\\u0904-\\u0914])[\\u0900-\\u0903\\u093a-\\u093c\\u093e-\\u094c\\u094e\\u094f\\u0951-\\u0957\\u0962\\u0963]*|[\\s\\S]`, 'g');

/** The text in pieces that can be drawn on their own. Cutting a Hindi letter in two would break its shape. */
export function drawnLetters(text: string) {
  return hasHindi(text) ? text.match(LETTER) ?? [] : Array.from(text);
}

/**
 * What was typed, written the way the passage is. Hindi keyboards differ: some type Hindi digits, some
 * type a dotted letter as one character, and some add invisible joiners.
 */
export function readTyped(passage: string, typed: string) {
  if (!hasHindi(passage)) return typed;
  return typed
    .replace(/[\u200b-\u200f]/g, '')
    .replace(/[\u0966-\u096f]/g, (digit) => String(digit.charCodeAt(0) - 0x0966))
    .normalize('NFC');
}

const KEY = 'keyrush-test-language';
export function savedLanguage(): Language {
  try { return localStorage.getItem(KEY) === 'hindi' ? 'hindi' : 'english'; } catch { return 'english'; }
}
export function keepLanguage(language: Language) {
  try { localStorage.setItem(KEY, language); } catch { /* It just won't be remembered. */ }
}
