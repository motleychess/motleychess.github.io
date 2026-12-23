import { expect, test } from 'vitest';
import { apply, ending, mateInTwo, parse, reply } from '../kit/src/chess.js';
import { decodeDeal, encodeDeal } from '../kit/src/link.js';
import { compose, dealOfTheDay, styleOfTheDay } from '../kit/src/poster.js';
import { check, clues } from '../kit/src/hidden.js';
import daily from '../kit/data/puzzles.json';
import sundays from '../kit/data/sundays.json';

test('the first daily puzzle has exactly the stored answer', () => {
  const p = daily.puzzles[0]!;
  expect(mateInTwo(parse(p.board))).toEqual([[p.from, p.to]]);
});
test('the opponent gives the same reply to the same position', () => {
  const p = daily.puzzles[0]!, b = apply(parse(p.board), p.from, p.to);
  expect(ending(b, false)).toBe('');
  expect(reply(b)).toEqual(reply([...b]));
});
test('a dare survives the link', () => {
  const dare = { board: dealOfTheDay(daily.firstDay).board, moves: 24, paletteIndex: 0, flip: true, low: false, tiles: false, name: 'Sam' };
  for (const tiles of [false, true]) expect(decodeDeal(encodeDeal({ ...dare, tiles }))).toEqual({ ...dare, tiles });
  expect(decodeDeal('#d=1.nonsense')).toBeNull();
});
test('the poster shows one shape per pawn', () => {
  expect(compose('p', 7, styleOfTheDay(daily.firstDay))).toHaveLength(7);
});
test('pieces block each other in Hidden army', () => {
  expect(clues({ 0: 'r', 2: 'n' }, 4, 1)).toEqual([0, 1, 1, 0]);
  const s = sundays.puzzles[0]!;
  expect(check(s, {}, s.open).won).toBe(false);
});
