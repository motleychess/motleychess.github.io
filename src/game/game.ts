// A full game: Beat my deal, and later the rounds of The Run. Pure state: no page code, no saving, no clock.
//
// The player is white and moves first. The opponent's reply comes from elsewhere and is added separately:
//   const t = ticket(g), move = await opponent.ask(g.board);  // ...the screen waits 500 ms...
//   g = answer(g, t, move);                                    // g itself when the reply is no longer wanted
// Every function returns a new game, or the very same object when nothing happened.
import { apply, ending, inCheck, movesFrom, parse, points as pointsOf } from '../../kit/src/chess.js';
import { dealOfTheDay } from '../../kit/src/poster.js';
import { OPPONENT_VERSION } from '../opponent/opponent';
import type { Piece } from './daily';
import type { Cell, Move } from './puzzle';

export type Side = 'you' | 'them';
export type Reason = 'mate' | 'stalemate' | 'fifty' | 'repetition';
export interface End {
  result: 'won' | 'lost' | 'draw';
  reason: Reason;
  piece: Piece | 'k' | null; // on a mate, the piece that made the last move; a promoted pawn is a queen. Null on a draw
}
export interface Ply {
  move: Move;
  position: string; // the board after it, 64 letters, '.' = empty
  quiet: number; // moves by either side since the last capture or pawn move, this one included
}
export interface Game {
  readonly start: string; // the deal, 64 letters
  readonly undoAllowed: boolean; // false when answering a dare
  readonly moves: number; // moves the player has made, undone ones included
  readonly line: readonly Ply[]; // the moves that stand, oldest first
  readonly board: Cell[];
  readonly turn: Side;
  readonly end: End | null;
}

const text = (board: readonly Cell[]) => board.map((p) => p ?? '.').join('');

// 64 squares, one king each, and the opponent not already in check (the player is about to move).
const playable = (s: unknown): s is string =>
  typeof s === 'string' && /^[pnbrqkPNBRQK.]{64}$/.test(s) && s.split('K').length === 2 && s.split('k').length === 2 && !inCheck(parse(s), false);

export function newGame(board: readonly Cell[], { undo: undoAllowed = true } = {}): Game {
  const start = text(board);
  if (!playable(start)) throw new Error('Not a playable board: ' + start);
  return build(start, undoAllowed, 0, []);
}

function build(start: string, undoAllowed: boolean, moves: number, line: readonly Ply[]): Game {
  const board = parse(line.at(-1)?.position ?? start) as Cell[];
  return { start, undoAllowed, moves, line, board, turn: line.length % 2 ? 'them' : 'you', end: endOf(start, line, board) };
}

// Mate comes before the draws: a mating 100th move wins.
function endOf(start: string, line: readonly Ply[], board: Cell[]): End | null {
  const yourTurn = line.length % 2 === 0, now = ending(board, yourTurn), last = line.at(-1);
  if (now === 'mate') return { result: yourTurn ? 'lost' : 'won', reason: 'mate', piece: last ? pieceAt(board, last.move[1]) : null };
  const reason = now === 'draw' ? 'stalemate' : drawnBy(start, line);
  return reason && { result: 'draw', reason, piece: null };
}

// No castling and no en passant, so a position is the board and the side to move, which is every second entry.
function drawnBy(start: string, line: readonly Ply[]): Reason | null {
  const last = line.at(-1);
  if (!last) return null;
  if (last.quiet >= 100) return 'fifty';
  let seen = line.length % 2 === 0 && start === last.position ? 1 : 0;
  for (let i = line.length - 1; i >= 0; i -= 2) if (line[i]!.position === last.position) seen++;
  return seen >= 3 ? 'repetition' : null;
}

function plyOf(board: Cell[], [from, to]: Move, quietBefore: number): Ply {
  const resets = board[to] !== null || board[from]!.toLowerCase() === 'p';
  return { move: [from, to], position: text(apply(board, from, to) as Cell[]), quiet: resets ? 0 : quietBefore + 1 };
}

const added = (g: Game, move: Move, moves: number) =>
  build(g.start, g.undoAllowed, moves, [...g.line, plyOf(g.board, move, g.line.at(-1)?.quiet ?? 0)]);

const isSquare = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < 64;
const owns = (board: Cell[], side: Side, i: number) => {
  const p = board[i];
  return !!p && (p === p.toUpperCase()) === (side === 'you');
};
const legal = (board: Cell[], side: Side, from: number, to: number) => owns(board, side, from) && (movesFrom(board, from) as number[]).includes(to);

// --- Playing ------------------------------------------------------------------------------

// Where the player's piece on this square may go. Empty when it is not theirs, not their turn, or the game is over.
export const targets = (g: Game, from: number): number[] => (!g.end && g.turn === 'you' && owns(g.board, 'you', from) ? movesFrom(g.board, from) : []);

export const play = (g: Game, from: number, to: number): Game => (targets(g, from).includes(to) ? added(g, [from, to], g.moves + 1) : g);

// Names the reply the game is waiting for, or null when it waits for none. The move count never goes down,
// so no two requests in a game share a ticket. A ticket from another game can only match on the very same
// board, where the reply is the same move.
export const ticket = (g: Game): string | null => (!g.end && g.turn === 'them' ? g.moves + ':' + text(g.board) : null);

// Adds the opponent's move. A late, repeated, stale, missing or illegal one changes nothing.
export function answer(g: Game, asked: string | null, move: Move | null): Game {
  if (!move || asked === null || asked !== ticket(g) || !legal(g.board, 'them', move[0], move[1])) return g;
  return added(g, move, g.moves);
}

// Undo ends with the game: the result posters offer none.
export const canUndo = (g: Game): boolean => g.undoAllowed && !g.end && g.line.length > 0;

// Takes back the player's last move and the reply to it, if there was one yet. The move still counts.
export const undo = (g: Game): Game =>
  (canUndo(g) ? build(g.start, g.undoAllowed, g.moves, g.line.slice(0, g.turn === 'them' ? -1 : -2)) : g);

// --- For the screens ------------------------------------------------------------------------

const pieceAt = (board: Cell[], i: number) => (board[i]?.toLowerCase() ?? null) as Piece | 'k' | null;

export const lastMove = (g: Game): Move | null => g.line.at(-1)?.move ?? null;
export const lastPiece = (g: Game): Piece | 'k' | null => { const m = lastMove(g); return m && pieceAt(g.board, m[1]); };
// Whose king is attacked. 'you' is "Check on you"; 'them' is for the screen reader.
export const checkOn = (g: Game): Side | null => (inCheck(g.board, g.turn === 'you') ? g.turn : null);

export const points = (board: readonly Cell[]): Record<Side, number> => ({ you: pointsOf(board, true), them: pointsOf(board, false) });

// "1.6" for "Play for 1.6×": their points divided by yours, from the board the game starts on. Halves round up.
export function multiplier(start: readonly Cell[]): string {
  const p = points(start);
  return (Math.round((p.them * 10) / p.you) / 10).toFixed(1);
}
// "Only wins can be sent", and a win in more than 99 moves reads "Got there" and cannot be.
export const canSend = (g: Game): boolean => g.end?.result === 'won' && g.moves <= 99;
export const startBoard = (g: Game): Cell[] => parse(g.start) as Cell[];

// --- Saving ---------------------------------------------------------------------------------

export interface SavedGame {
  v: 1;
  opponent: number; // the OPPONENT_VERSION when it was saved
  start: string;
  line: number[]; // the moves that stand, each from * 64 + to
  moves: number;
  undo: boolean;
}

const knownOpponent = (v: unknown) => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= OPPONENT_VERSION;

export const save = (g: Game): SavedGame =>
  ({ v: 1, opponent: OPPONENT_VERSION, start: g.start, line: g.line.map(({ move: [from, to] }) => from * 64 + to), moves: g.moves, undo: g.undoAllowed });

// Plays the saved moves again. Null for anything damaged or impossible. A game begun against an older opponent
// goes on against the current one, and is saved with the current version from then on.
export function restore(raw: unknown): Game | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const s = raw as Partial<Record<keyof SavedGame, unknown>>;
  if (s.v !== 1 || !knownOpponent(s.opponent) || typeof s.undo !== 'boolean' || !Array.isArray(s.line) || !playable(s.start)) return null;
  const line: Ply[] = [];
  let board = parse(s.start) as Cell[];
  for (const code of s.line as unknown[]) {
    // A legal move from here also proves the game had not ended in mate or stalemate.
    const from = Math.floor((code as number) / 64), to = (code as number) % 64;
    if (!Number.isInteger(code) || !isSquare(from) || !isSquare(to)) return null;
    if (drawnBy(s.start, line) || !legal(board, line.length % 2 ? 'them' : 'you', from, to)) return null;
    line.push(plyOf(board, [from, to], line.at(-1)?.quiet ?? 0));
    board = parse(line.at(-1)!.position) as Cell[];
  }
  const standing = Math.ceil(line.length / 2);
  if (!Number.isSafeInteger(s.moves) || (s.undo ? (s.moves as number) < standing : s.moves !== standing)) return null;
  return build(s.start, s.undo, s.moves as number, line);
}

// --- Reroll -----------------------------------------------------------------------------------

// A fresh deal from a whole-number seed. It is the kit's deal for a day far in the future (after the year 2243), so it
// keeps the kit's balance and never repeats a real day's deal. The seed also stands in for the day in styleOfTheDay,
// so about one deal in three has tiles.
export const rerollDay = (seed: number): number => 100000 + (seed >>> 0);
export const reroll = (seed: number): ReturnType<typeof dealOfTheDay> => dealOfTheDay(rerollDay(seed));

// Which of the three pictures a draw gets: 0, 1 or 2. From the number of moves alone, so the same draw always looks the same.
export const drawLook = (moves: number): number => moves % 3;
