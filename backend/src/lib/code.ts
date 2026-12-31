import { randomInt } from 'node:crypto';

/** Letters and numbers that cannot be mistaken for each other: no 0/o, no 1/l/i. */
const ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';
export const newCode = (length: number) => Array.from({ length }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
