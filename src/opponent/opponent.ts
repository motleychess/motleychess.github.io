// How the opponent chooses its reply. The worker and the page both call `choose`, so where it runs never matters.
import { reply } from '../../kit/src/chess.js';
import type { Cell, Move } from '../game/puzzle';
import { best } from './search';

// The 1 in a dare link, "#d=1.": the opponent's rules are part of the challenge. RAISE THIS WHENEVER ANY REPLY CHANGES,
// together with the number in the link (kit/src/link.js, which needs approval), and tell players
// when a link comes from an older version. test/opponent.test.ts pins the replies and fails if one changes.
export const OPPONENT_VERSION = 1;

// 'beat' looks one move ahead. 'run' is The Run's stronger opponent (search.ts): no dare depends on it, so it may change
// without raising the version.
// A level may use only the board: no clock, no Math.random, and a search limited by depth.
export type Level = 'beat' | 'run';
const LEVELS: Record<Level, (board: Cell[]) => Move | null> = {
  beat: (board) => reply(board) as Move | null,
  run: (board) => best(board),
};

// The opponent's move on this board, or null when it has none.
export const choose = (board: Cell[], level: Level = 'beat'): Move | null => LEVELS[level](board);
