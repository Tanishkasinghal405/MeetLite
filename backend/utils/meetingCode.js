import { randomInt } from 'node:crypto';

// No i, l or o: they are easy to confuse when a code is read aloud.
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz';
export const CODE_PATTERN = /^[a-hjkmnp-z]{3}-[a-hjkmnp-z]{4}-[a-hjkmnp-z]{3}$/;

const block = (length) =>
  Array.from({ length }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

export const generateMeetingCode = () => `${block(3)}-${block(4)}-${block(3)}`;

/** Accepts "ABC-DEFG-HJK", "abcdefghjk" or a full meeting link. */
export function normalizeCode(input = '') {
  const last = String(input).trim().toLowerCase().split(/[?#]/)[0].replace(/\/+$/, '').split('/').pop();
  const letters = last.replace(/[^a-z]/g, '');
  return letters.length === 10
    ? `${letters.slice(0, 3)}-${letters.slice(3, 7)}-${letters.slice(7)}`
    : last;
}
