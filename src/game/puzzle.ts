// The Daily puzzle: white to play, mate in two. Pure state plus saving; no page code.
//
// Flow: 'first' -> (right first move) 'reply' -> (opponent answers) 'finish' -> (any mate) 'solved'.
// A wrong move at 'first' or 'finish' slides back: the board stays as it was, `wrong` names the move,
// and the try counts. The tries shown on the result are the wrong moves plus the one that worked.
// After three wrong tries the player may ask to be shown the answer: 'first' or 'finish' -> 'shown', which is final.
import { apply, isWhite, movesFrom, parse, reply as opponentReply, ending } from '../../kit/src/chess.js';
import { pictureStyle, puzzleOf, today, type DailyPuzzle, type Piece } from './daily';
import { createStore, store, type DayResult, type Saved, type Store } from '../store';

export type Cell = string | null;
export type Move = [from: number, to: number];
export type Phase = 'first' | 'reply' | 'finish' | 'solved' | 'shown';

export interface PuzzleState {
  day: number;
  puzzle: DailyPuzzle;
  board: Cell[]; // the position on screen now
  phase: Phase;
  tries: number; // wrong moves so far, plus one once solved (not once shown)
  last: Move | null; // the last move on the board (for the 2 px rings)
  wrong: Move | null; // the move that has just slid back, until the next move
  first: Move | null; // the right first move, once played
  answer: Move | null; // the opponent's reply, once played
  mate: Move | null; // the mating move, once played
}

export const square = (i: number) => 'abcdefgh'[i % 8]! + (8 - Math.floor(i / 8));
export const NAMES: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

const fresh = (day: number, puzzle: DailyPuzzle): PuzzleState => ({
  day, puzzle, board: parse(puzzle.board), phase: 'first', tries: 0, last: null, wrong: null, first: null, answer: null, mate: null,
});

// The opponent's reply after the right first move. The kit's reply is repeatable, so every phone sees the same one.
export const replyTo = (board: Cell[]): Move => opponentReply(board) as Move;

// The position at the start of a day, or where a saved day left off.
export function start(day: number, s: Store = store()): PuzzleState {
  const p = puzzleOf(day);
  if (p.kind !== 'daily') throw new Error('Day ' + day + ' is a Sunday');
  const st = fresh(day, p);
  const saved = s.get().daily[String(day)];
  if (!saved) return st;
  st.tries = saved.tries;
  if (saved.solved) return solvedState(st, saved.mate);
  if (saved.shown) return shownState(st);
  if (saved.found) return afterFirst(st);
  return st;
}

export const isSolved = (day: number, s: Store = store()): boolean => !!s.get().daily[String(day)]?.solved;

// Plays the right first move and the reply, as when a day is reopened after the first move was found.
function afterFirst(st: PuzzleState): PuzzleState {
  const first: Move = [st.puzzle.from, st.puzzle.to];
  const b1 = apply(st.board, ...first) as Cell[];
  const answer = replyTo(b1);
  return { ...st, board: apply(b1, ...answer) as Cell[], phase: 'finish', first, answer, last: answer };
}

// A solved day reopened: the final position, with the saved mate (or the first one the kit finds).
function solvedState(st: PuzzleState, saved?: Move): PuzzleState {
  const f = afterFirst(st), all = mates(f.board);
  const mate = all.find((m) => saved && m[0] === saved[0] && m[1] === saved[1]) ?? all[0]!;
  return { ...f, board: apply(f.board, ...mate) as Cell[], phase: 'solved', last: mate, mate };
}

// A shown day: the final position, with the mate a solved day without a saved one would show.
function shownState(st: PuzzleState): PuzzleState {
  return { ...solvedState(st), phase: 'shown', tries: st.tries, wrong: null };
}

const mates = (b: Cell[]): Move[] => {
  const out: Move[] = [];
  b.forEach((p, i) => { if (p && isWhite(p)) for (const t of movesFrom(b, i)) if (ending(apply(b, i, t), false) === 'mate') out.push([i, t]); });
  return out;
};

// Squares the player may pick up: their own pieces, while it is their move.
export const canSelect = (st: PuzzleState, i: number) =>
  (st.phase === 'first' || st.phase === 'finish') && !!st.board[i] && isWhite(st.board[i]!) && movesFrom(st.board, i).length > 0;

export const targets = (st: PuzzleState, from: number): number[] => (canSelect(st, from) ? movesFrom(st.board, from) : []);

export type Outcome = 'wrong' | 'right' | 'mate' | 'illegal';

// The player moves. Returns the new state and what happened. Saves as it goes.
export function play(st: PuzzleState, from: number, to: number, s: Store = store()): { state: PuzzleState; outcome: Outcome } {
  if (!targets(st, from).includes(to)) return { state: st, outcome: 'illegal' };
  st = catchUp(st, s);
  if (st.phase === 'first') {
    if (from === st.puzzle.from && to === st.puzzle.to) {
      const state: PuzzleState = { ...st, board: apply(st.board, from, to) as Cell[], phase: 'reply', first: [from, to], last: [from, to], wrong: null };
      save(state, s);
      return { state, outcome: 'right' };
    }
    const state = { ...st, tries: st.tries + 1, wrong: [from, to] as Move };
    save(state, s);
    return { state, outcome: 'wrong' };
  }
  // phase 'finish': any mating move is accepted.
  const next = apply(st.board, from, to) as Cell[];
  if (ending(next, false) === 'mate') {
    const state: PuzzleState = { ...st, board: next, phase: 'solved', tries: st.tries + 1, last: [from, to], mate: [from, to], wrong: null };
    save(state, s);
    return { state, outcome: 'mate' };
  }
  const state = { ...st, tries: st.tries + 1, wrong: [from, to] as Move };
  save(state, s);
  return { state, outcome: 'wrong' };
}

// The opponent answers the right first move. The screen waits 500 ms before calling this.
export function answer(st: PuzzleState): PuzzleState {
  if (st.phase !== 'reply') return st;
  const a = replyTo(st.board);
  return { ...st, board: apply(st.board, ...a) as Cell[], phase: 'finish', answer: a, last: a, wrong: null };
}

// "Start again": back to the puzzle's first position. Tries are kept; they are never refunded.
export function restart(st: PuzzleState, s: Store = store()): PuzzleState {
  if (st.phase === 'solved' || st.phase === 'shown') return st;
  const state = { ...fresh(st.day, st.puzzle), tries: catchUp(st, s).tries };
  save(state, s, true);
  return state;
}

// --- Show me (weekdays only) -------------------------------------------------------------

export const SHOW_AFTER = 3; // wrong tries

// Whether "Show me" is offered: three wrong tries, while it is the player's move, on a day neither solved nor shown.
export const canShow = (st: PuzzleState) => (st.phase === 'first' || st.phase === 'finish') && st.tries >= SHOW_AFTER;

// "Show me": saves the day as shown, and returns the moves still to play from where the player is (the right first
// move unless it was found, the reply, then the mate) and the final state, phase 'shown'.
// If another tab solved the day first it stays solved: line is empty and state is the solved day (phase 'solved').
// If another tab showed it first, the line is played out all the same.
export function show(st: PuzzleState, s: Store = store()): { line: Move[]; state: PuzzleState } {
  if (!canShow(st)) return { line: [], state: st };
  const key = String(st.day), now = today();
  s.update((d) => {
    const before = d.daily[key];
    if (before?.solved) return;
    d.daily[key] = { tries: Math.max(st.tries, before?.tries ?? 0), solved: false, shown: true, started: before?.started ?? now };
  });
  const state = start(st.day, s);
  if (state.phase !== 'shown') return { line: [], state };
  const line: Move[] = st.phase === 'first' ? [state.first!, state.answer!, state.mate!] : [state.mate!];
  return { line, state };
}

export const isShown = (day: number, s: Store = store()): boolean => !!s.get().daily[String(day)]?.shown;

// --- The one-line hint on the Daily board, until the first move ---------------------------------

export const helpSeen = (s: Store = store()): boolean => s.get().seen.help;
export const markHelpSeen = (s: Store = store()): void => { if (!helpSeen(s)) s.update((d) => { d.seen.help = true; }); };

// The piece that moved in a move, as it stands after the move (a promoted pawn is a queen).
export const pieceOf = (st: PuzzleState, m: Move | null): Piece | 'k' | null => {
  if (!m) return null;
  const p = st.board[m[1]] ?? st.board[m[0]];
  return p ? (p.toLowerCase() as Piece | 'k') : null;
};

// --- Saving and the streak -------------------------------------------------------------

// Another tab may have counted tries on this day since this one last looked. Carry on from the higher count.
function catchUp(st: PuzzleState, s: Store): PuzzleState {
  const saved = s.get().daily[String(st.day)];
  return saved && !saved.solved && saved.tries > st.tries ? { ...st, tries: saved.tries } : st;
}

// The record may hold newer progress from another tab: a solved or shown day stays as it is, tries never go down,
// and a found first move is forgotten only by "Start again".
function save(st: PuzzleState, s: Store, forgetFound = false) {
  const key = String(st.day), solved = st.phase === 'solved', now = today();
  s.update((d) => {
    const before = d.daily[key];
    if (before?.solved || before?.shown) return;
    const found = st.phase === 'finish' || st.phase === 'reply' || (before?.found && !forgetFound);
    const r: DayResult = { tries: Math.max(st.tries, before?.tries ?? 0), solved };
    if (found && !solved) r.found = true;
    if (solved && st.mate) r.mate = [st.mate[0], st.mate[1]];
    dated(d, st.day, r, now);
  });
}

// Saves a day's record, weekday or Sunday, with the day it was started and whether its solving counts.
// A day counts if it was started on its own date and solved before the end of the next day. `now`: today().
export function dated(d: Saved, day: number, r: DayResult, now: number) {
  const before = d.daily[String(day)];
  r.started = before?.started ?? now;
  if (r.solved && r.started === day && now <= day + 1) r.counts = true;
  d.daily[String(day)] = r;
  if (r.solved) d.streak.best = Math.max(d.streak.best, streakOf(d, now));
}

// The streak on a given day: counted days in a row, back from that day. Shown days are skipped, as if not there.
// Today is skipped while it is not counted, and so is a day that can still count (started on its date, not yet
// solved, and today is that day or the next). Any other day breaks it.
export function streakOf(d: Readonly<Saved>, now: number): number {
  let n = 0;
  for (let day = now; ; day--) {
    const r = d.daily[String(day)];
    if (r?.solved && r.counts) n++;
    else if (r?.shown || day === now || (r && !r.solved && r.started === day && now <= day + 1)) continue;
    else return n;
  }
}

export const streakNow = (day = today(), s: Store = store()): number => streakOf(s.get(), day);


// --- Words --------------------------------------------------------------------------------

const ORDINAL = ['First', 'Second', 'Third', 'Fourth', 'Fifth'];
// "Second try", "Got there", or "Shown it" for a day whose answer was shown.
export const resultHeadline = (tries: number, shown?: boolean): [string, string] =>
  (shown ? ['Shown', 'it'] : tries <= 5 ? [ORDINAL[Math.max(1, tries) - 1]!, 'try'] : ['Got', 'there']);

const NUMBER = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
// Words up to twenty, then digits: "seventeen", "21".
export const inWords = (n: number) => NUMBER[n] ?? String(n);
export const cap = (t: string) => t[0]!.toUpperCase() + t.slice(1);

// "One try so far." on the wrong-move screen.
export const triesSoFar = (n: number) => `${cap(inWords(n))} ${n === 1 ? 'try' : 'tries'} so far.`;

// "Queen to f6, then a knight gives mate." Always "a", as there may be two of a piece, except the one king.
export function solvedNote(firstPiece: string, firstTo: number, matePiece: string): string {
  return `${cap(NAMES[firstPiece]!)} to ${square(firstTo)}, then ${matePiece === 'k' ? 'the' : 'a'} ${NAMES[matePiece]!} gives mate.`;
}

// "Streak: six days." or "Streak: one day." Nothing when there is no streak, as after solving a past day.
export const streakNote = (n: number) => (n > 0 ? `Streak: ${inWords(n)} ${n === 1 ? 'day' : 'days'}.` : '');

// What the result screen needs. Carried as screen params, so /?screen=daily-solved works without saved data.
// sample: opened with ?screen=, in the colours of its picture (daily.ts pictureStyle).
// shown: the answer was shown (resultHeadline(tries, true) is "Shown it"); tries are then the wrong ones only.
export interface SolvedParams { day: number; tries: number; firstPiece: string; firstTo: number; matePiece: string; streak: number; sample?: true; shown?: true }

// For a solved day, or a shown one.
export function solvedParams(st: PuzzleState, s: Store = store()): SolvedParams {
  if ((st.phase !== 'solved' && st.phase !== 'shown') || !st.first || !st.mate) throw new Error('Not solved');
  const b0 = parse(st.puzzle.board);
  return {
    day: st.day, tries: st.tries,
    firstPiece: b0[st.first[0]]!.toLowerCase(), firstTo: st.first[1],
    matePiece: st.board[st.mate[1]]!.toLowerCase(), streak: streakNow(today(), s),
    ...(st.phase === 'shown' && { shown: true as const }),
  };
}

// --- Sample data for /?screen=<name>, matching design/screens/ (Saturday 9 January 2027) ----------

export const SAMPLE_DAY = 20827;
// daily-help: the board on a first visit. daily-show: after three wrong tries, with Show me. (No pictures in design/screens/.)
export type BoardSample = 'daily-board' | 'daily-selected' | 'daily-wrong' | 'daily-finish' | 'daily-help' | 'daily-show';

// Built in a throwaway store, so opening a sample never touches saved progress.
export function sample(name: BoardSample): { state: PuzzleState; selected: number | null } {
  const mem = createStore(null);
  let st = start(SAMPLE_DAY, mem);
  st = { ...st, puzzle: { ...st.puzzle, style: pictureStyle(SAMPLE_DAY, st.puzzle.piece) } }; // the colours of its picture
  if (name === 'daily-selected') return { state: st, selected: 5 }; // the queen on f8
  if (name === 'daily-wrong') return { state: play(st, 5, 40, mem).state, selected: null }; // queen to a3, one try
  if (name === 'daily-show') { for (let i = 0; i < SHOW_AFTER; i++) st = play(st, 5, 40, mem).state; return { state: st, selected: null }; } // three tries
  if (name === 'daily-finish') {
    st = play(st, 5, 21, mem).state; // queen to f6, right
    return { state: answer(st), selected: null }; // rook c8 to b8
  }
  return { state: st, selected: null };
}

export const SAMPLE_SOLVED: SolvedParams = { day: SAMPLE_DAY, tries: 2, firstPiece: 'q', firstTo: 21, matePiece: 'n', streak: 6, sample: true };
// daily-shown: the answer shown after three wrong tries (no picture in design/screens/).
export const SAMPLE_SHOWN: SolvedParams = { ...SAMPLE_SOLVED, tries: 3, shown: true };
