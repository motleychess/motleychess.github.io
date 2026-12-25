import { expect, test } from 'vitest';
import { dateLine, FIRST_DAY, isSunday, puzzleOf, today } from '../src/game/daily';

test('1 January 2027 is day 20819', () => {
  expect(FIRST_DAY).toBe(20819);
  expect(today(new Date(2027, 0, 1, 0, 0, 1))).toBe(20819);
  expect(today(new Date(2027, 0, 1, 23, 59, 59))).toBe(20819);
  expect(today(new Date(2027, 0, 2, 0, 0, 0))).toBe(20820);
});
test('before launch the site shows the first puzzle', () => {
  expect(today(new Date(2026, 11, 22))).toBe(20819);
});
test('the date line reads like the poster', () => {
  expect(dateLine(20819)).toBe('Friday 1 January');
  expect(dateLine(20827)).toBe('Saturday 9 January');
});
test('Sundays use their own file, starting on 3 January 2027', () => {
  expect(isSunday(20821)).toBe(true);
  expect(isSunday(20820)).toBe(false);
  const s = puzzleOf(20821);
  expect(s.kind).toBe('sunday');
});
// The pictures show Green, from before step 10's day rule, which may change past posters.
test('9 January 2027 is six knights, in Mint on tiles', () => {
  const p = puzzleOf(20827);
  if (p.kind !== 'daily') throw new Error('expected a daily');
  expect([p.piece, p.n, p.style.palette.name, p.style.look]).toEqual(['n', 6, 'Mint', 'tiles']);
});
test('every day of 2027 and the days after it have a puzzle', () => {
  for (let d = FIRST_DAY; d < FIRST_DAY + 400; d++) expect(puzzleOf(d)).toBeTruthy();
});
