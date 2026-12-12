export type Hand = 'left' | 'right';

export interface KeyHint {
  key: string;
  finger: string;
  hand: Hand | null;
  shift: boolean;
}

export const keyboardRows = ['1234567890', 'qwertyuiop', "asdfghjkl;'", 'zxcvbnm,./'];

const fingerKeys: Array<[Hand, string, string]> = [
  ['left', 'little finger', '1qaz'],
  ['left', 'ring finger', '2wsx'],
  ['left', 'middle finger', '3edc'],
  ['left', 'index finger', '45rtfgvb'],
  ['right', 'index finger', '67yuhjnm'],
  ['right', 'middle finger', '8ik,'],
  ['right', 'ring finger', '9ol.'],
  ['right', 'little finger', "0p;/'"],
];

const shifted: Record<string, string> = { '!': '1', '?': '/', ':': ';', '"': "'" };

export function getKeyHint(character: string): KeyHint | null {
  if (character === ' ') return { key: ' ', finger: 'thumb', hand: null, shift: false };
  const key = shifted[character] ?? character.toLowerCase();
  const match = fingerKeys.find(([, , keys]) => keys.includes(key));
  if (!key || !match) return null;
  return { key, hand: match[0], finger: match[1], shift: key !== character };
}
