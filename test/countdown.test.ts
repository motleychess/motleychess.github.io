import { expect, test } from 'vitest';
import { timeWords, untilChange, untilNext, MINUTE } from '../src/ui/countdown';

test('"Next in 7 h 12 min": hours and minutes, rounded up, no seconds', () => {
  expect(timeWords(432 * MINUTE)).toBe('7 h 12 min');
  expect(timeWords(431 * MINUTE + 1)).toBe('7 h 12 min');
  expect(timeWords(12 * MINUTE)).toBe('12 min');
  expect(timeWords(59 * MINUTE + 30_000)).toBe('1 h');
  expect(timeWords(1000)).toBe('1 min');
  expect(timeWords(0)).toBe('1 min');
  expect(timeWords(24 * 60 * MINUTE)).toBe('24 h');
});
test('the next puzzle comes at the next local midnight', () => {
  expect(untilNext(new Date(2027, 0, 9, 16, 48))).toBe(432 * MINUTE);
  expect(untilNext(new Date(2027, 0, 9, 23, 59, 30))).toBe(30_000);
  expect(untilNext(new Date(2027, 0, 10, 0, 0, 0))).toBe(24 * 60 * MINUTE);
});
test('the words change each minute, just after the minute shown has gone', () => {
  const ms = 432 * MINUTE - 5000, next = ms - untilChange(ms);
  expect(timeWords(ms)).toBe('7 h 12 min');
  expect(timeWords(next)).toBe('7 h 11 min');
  expect(untilChange(ms)).toBeLessThanOrEqual(MINUTE + 20);
});
