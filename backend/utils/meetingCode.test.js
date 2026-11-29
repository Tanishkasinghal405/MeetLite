import test from 'node:test';
import assert from 'node:assert/strict';
import { generateMeetingCode, normalizeCode, CODE_PATTERN } from './meetingCode.js';

test('generated codes match the pattern and do not repeat', () => {
  const codes = new Set(Array.from({ length: 5000 }, generateMeetingCode));
  assert.equal(codes.size, 5000);
  for (const code of codes) assert.match(code, CODE_PATTERN);
});

test('normalizeCode accepts common input formats', () => {
  for (const input of ['ABC-DEFG-HJK', ' abcdefghjk ', 'http://localhost:5173/room/abc-defg-hjk/?x=1']) {
    assert.equal(normalizeCode(input), 'abc-defg-hjk');
  }
});
