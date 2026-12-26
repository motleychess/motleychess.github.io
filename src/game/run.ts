// The Run: the rounds, the army that lives on, "Take one", the score, what is saved, and every word on its screens.
// No page code.
//
// The screens carry only { seed, round } as their params and look the run up when they open:
//   const run = runAt('run-round', at);                                  // null: this stage is over
//   if (!run) { const to = runHome(at); nav.back(to.name, to.params); } // so show where the run stands now
// Moves go through createMatch(at, ...) in match.ts, the choice after a win through takeOne. For a stage that is over,
// both change nothing. Places marked `sample` keep their run in memory.
import { VALUE, apply, ending, inCheck, allMoves } from '../../kit/src/chess.js';
import { PALETTES, rng } from '../../kit/src/poster.js';
import type { Route } from '../router';
import { createStore, store, type Saved, type Store } from '../store';
import { artOf, boardLook, featured, styleOf, type BoardLook, type Lines, type Look } from './beat';
import { styleOfDay, type Piece, type Style } from './daily';
import { newGame, points, reroll, rerollDay, restore, save, startBoard, type Game, type SavedGame } from './game';
import { drawColours, lostKing, lostPalette } from './palettes';
import { cap, inWords, NAMES, type Cell, type Move } from './puzzle';

export type RunScreen = 'run-start' | 'run-round' | 'run-pick' | 'run-board';
// The params of those four screens. picked: a piece picked up as the board opens; only in a sample.
export interface RunAt { seed: number; round: number; sample?: true; picked?: number }

export interface Run {
  seed: number; // every deal and offer comes from this and the round
  look: Look; // the colours, art and direction of the whole run; the headline is always high
  round: number;
  score: number; // of the rounds won so far
  double: boolean; // this round counts twice, after taking none
  army: string; // the pieces beside the king, strongest first: as this round began or, once it is won, those still alive
  lost: string; // every piece taken in earlier rounds, and in this one once it is won
  game: Game | null; // null once the round is won: time to take one
}
type SavedRun = Omit<Run, 'game'> & { v: 1; game: SavedGame | null };
// A run lost on the board, kept in place of the run until its result has shown (runEndShown), so that Back or a
// reload in the wait before it still leads there (runHome).
interface SavedEnd { v: 1; end: RunEnd }

// --- Armies --------------------------------------------------------------------------------

const ORDER = 'qrbnp'; // strongest first; a bishop goes before a knight
const FULL = 15; // beside the king
const E1 = 60, E8 = 4;
// "King on e1, strongest pieces nearest the king, back row first": d1 f1 c1 g1 b1 h1 a1, then e2 d2 f2 c2 g2 b2 h2 a2.
const PLACES = [59, 61, 58, 62, 57, 63, 56, 52, 51, 53, 50, 54, 49, 55, 48];

const sorted = (pieces: string) => [...pieces].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).join('');
const yours = (board: readonly Cell[]) => sorted(board.filter((p) => p && /[QRBNP]/.test(p)).join('').toLowerCase());

function setOut(army: string): Cell[] {
  const board = Array<Cell>(64).fill(null);
  board[E1] = 'K';
  [...army].forEach((p, i) => { board[PLACES[i]!] = p.toUpperCase(); });
  return board;
}

// "A promoted queen stays a queen", so one that was taken counts as a queen.
const takenIn = (g: Game) => g.line.flatMap(({ move: [, to] }, i) => (i % 2 ? [g.line[i - 1]!.position[to]!.toLowerCase()] : [])).filter((p) => p !== '.').join('');

// An army of 15 gives up its weakest piece for the new one.
const joined = (army: string, piece: Piece) => sorted(army.slice(0, FULL - 1) + piece);

// "20 points in round one, 4 more each round, capped at 75."
export const theirPoints = (round: number): number => Math.min(75, 16 + 4 * round);

// What a round needs is drawn from its own numbers, so nothing depends on what was drawn before.
const numbers = (seed: number, round: number, what: 'army' | 'offer') => rng(seed ^ Math.imul(round * 2 + (what === 'army' ? 0 : 1), 0x9e3779b1));
type Draw = () => number;
const pick = <T>(r: Draw, from: ArrayLike<T>): T => from[Math.floor(r() * from.length)]!;
function shuffle<T>(r: Draw, a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j]!, a[i]!]; }
  return a;
}

// Pieces worth exactly this much. Every value is odd, so an even total takes 14 pieces and an odd one 15.
function worthExactly(r: Draw, total: number): Piece[] {
  const size = total % 2 ? 15 : 14, out: Piece[] = [];
  let over = total - size; // points above a pawn each: a knight or bishop adds 2, a rook 4, a queen 8
  while (out.length < size) {
    const left = size - out.length - 1;
    // Can the others add up to the rest? They make any even number up to 8 each, except 2 less than the most.
    const fits = (p: string) => { const rest = over - (VALUE[p as Piece] - 1); return rest >= 0 && rest <= 8 * left && !(left && rest === 8 * left - 2); };
    // Rich pieces add 4 on average and poor ones 2/3: mixed so that the total comes out by itself.
    const bag = r() < (over / (left + 1) - 2 / 3) / (10 / 3) ? 'nbrrq' : 'ppppnb';
    const p = pick(r, [...bag].filter(fits).join('') || [...ORDER].filter(fits).join('')) as Piece;
    out.push(p);
    over -= VALUE[p] - 1;
  }
  return out;
}

const mateInOne = (b: Cell[]) => (allMoves(b, true) as Move[]).some(([f, t]) => { const n = apply(b, f, t); return inCheck(n, false) && ending(n, false) === 'mate'; });

const TRIES = 300;
// Sets their army up against yours: king on e8, the rest at random. Drawn again until neither king is in check, you have a
// move and there is no mate in one. Should every one of 300 have a mate in one, the first of them has to do. (Only a rook or
// queen on the e-file can give check at the start, so far more than one draw in 300 has none.)
function against(mine: Cell[], r: Draw, total: number): Cell[] {
  let spare: Cell[] | null = null;
  for (let i = 0; i < TRIES || !spare; i++) {
    const them: Cell[] = worthExactly(r, total), board = [...mine];
    while (them.length < 15) them.push(null);
    shuffle(r, them).splice(E8, 0, 'k');
    them.forEach((p, at) => { board[at] = p; });
    if (inCheck(board, false) || inCheck(board, true) || ending(board, true)) continue;
    if (!mateInOne(board)) return board;
    spare ??= board;
  }
  return spare;
}

const begin = (seed: number, round: number, mine: Cell[]) => newGame(against(mine, numbers(seed, round, 'army'), theirPoints(round)), { undo: false });

// "Round one starts with a normal 16-piece random army": the player's side of one of the kit's random deals.
function firstRound(seed: number): Run {
  const { board, piece } = reroll(seed), mine = (board as Cell[]).map((p, i) => (i < 48 ? null : p)), style = styleOfDay(rerollDay(seed), piece);
  const look = { paletteIndex: PALETTES.indexOf(style.palette), flip: style.flip, low: false, art: style.look! };
  return { seed, look, round: 1, score: 0, double: false, army: yours(mine), lost: '', game: begin(seed, 1, mine) };
}

function nextRound(run: Run, piece: Piece | null): Run {
  const round = run.round + 1, army = piece ? joined(run.army, piece) : run.army;
  return { ...run, round, army, double: !piece, game: begin(run.seed, round, setOut(army)) };
}

// "Three different pieces from knight, bishop, rook and queen."
export const offerOf = ({ seed, round }: Pick<Run, 'seed' | 'round'>): Piece[] => shuffle(numbers(seed, round, 'offer'), [...'nbrq'] as Piece[]).slice(0, 3);

// --- Saving --------------------------------------------------------------------------------

const toSaved = ({ game, ...run }: Run): SavedRun => ({ v: 1, ...run, game: game && save(game) });

// The run in this record, or null. Anything damaged counts as none.
function read(record: Pick<Saved, 'run'>): Run | null {
  const raw = record.run.current as Partial<Record<keyof SavedRun, unknown>> | null;
  if (typeof raw !== 'object' || raw === null || raw.v !== 1) return null;
  const { seed, round, score, double, army, lost } = raw as SavedRun, look = raw.look as Partial<Look> | null | undefined;
  if (!Number.isInteger(seed) || seed < 0 || seed >= 2 ** 32 || !Number.isInteger(round) || round < 1 || round > 9999) return null;
  if (!look || !Number.isInteger(look.paletteIndex) || !PALETTES[look.paletteIndex!] || typeof look.flip !== 'boolean') return null;
  if (typeof army !== 'string' || !/^[qrbnp]{1,15}$/.test(army) || army !== sorted(army)) return null;
  if (typeof lost !== 'string' || !/^[qrbnp]*$/.test(lost) || (raw.game && round === 1 && lost)) return null;
  // Every round won counts once, and each but the first may have counted twice.
  const won = raw.game ? round - 1 : round, least = won * (won + 1) / 2;
  if (!Number.isInteger(score) || score < least || score > Math.max(0, 2 * least - 1)) return null;
  if (typeof double !== 'boolean' || (double && (round === 1 || !raw.game))) return null;
  // A run saved before step 10 has no art: stripes, as then (and so tiles for rooks). Runs never saved tiles.
  const run = { seed, look: { paletteIndex: look.paletteIndex!, flip: look.flip, low: false, art: artOf({ art: look.art }) }, round, score, double, army, lost };
  if (raw.game === null) return { ...run, game: null };
  const game = restore(raw.game);
  if (!game || game.end || game.undoAllowed) return null;
  const board = startBoard(game), mine = board.slice(48).join();
  if (board[E8] !== 'k' || board[E1] !== 'K' || board.slice(16, 48).some(Boolean) || /[A-Z]/.test(board.slice(0, 16).join('')) || /[a-z]/.test(mine)) return null;
  if (yours(board) !== army || (round === 1 ? army.length !== FULL : mine !== setOut(army).slice(48).join())) return null;
  return { ...run, game };
}

const scratch = new Map<number, Store>(); // for samples, in memory only: one for each. A sample that has ended starts again
function keep(at: RunAt | undefined, s: Store): Store {
  if (!at?.sample) return s;
  const mine = scratch.get(at.seed) ?? createStore(null);
  scratch.set(at.seed, mine);
  if (!mine.get().run.current) mine.update((d) => { d.run = { current: toSaved(SAMPLE_RUNS.find((x) => x.seed === at.seed) ?? SAMPLE_RUNS[0]!), best: Math.max(9, d.run.best) }; });
  return mine;
}

// The ended run in this record whose result has not shown yet, or null. Anything damaged counts as none.
function readEnd(record: Pick<Saved, 'run'>): RunEnd | null {
  const raw = record.run.current as Partial<SavedEnd> | null;
  if (typeof raw !== 'object' || raw === null || raw.v !== 1 || typeof raw.end !== 'object' || raw.end === null) return null;
  const { look, round, score, best, piece, left, moves } = raw.end as Partial<Record<keyof RunEnd, unknown>>;
  const whole = (n: unknown, least: number) => Number.isInteger(n) && (n as number) >= least;
  const l = look as Partial<Look> | null | undefined, kept = left as { piece?: unknown; n?: unknown } | null;
  if (!l || typeof l !== 'object' || !Number.isInteger(l.paletteIndex) || !PALETTES[l.paletteIndex!] || typeof l.flip !== 'boolean') return null;
  if (!whole(round, 1) || !whole(score, 0) || !whole(best, round as number) || !whole(moves, 0)) return null;
  if (piece !== null && !(typeof piece === 'string' && /^[qrbnpk]$/.test(piece))) return null;
  if (kept !== null && !(typeof kept === 'object' && typeof kept.piece === 'string' && /^[qrbnp]$/.test(kept.piece) && whole(kept.n, 1))) return null;
  return {
    look: { paletteIndex: l.paletteIndex!, flip: l.flip, low: false, art: artOf({ art: l.art }) }, round: round as number, score: score as number,
    best: best as number, piece: piece as RunEnd['piece'], left: kept && { piece: kept.piece as Piece, n: kept.n as number }, moves: moves as number,
  };
}

const placeOf = ({ seed, round }: Pick<Run, 'seed' | 'round'>, at?: RunAt): RunAt => ({ seed, round, ...(at?.sample ? { sample: true } : {}) });

// The run, for a screen that opens on this place. Null when the run is somewhere else by now, or over: go to runHome(at).
export function runAt(screen: RunScreen, at: RunAt, s: Store = store()): Run | null {
  const run = read(keep(at, s).get());
  return run && run.seed === at.seed && run.round === at.round && !run.game === (screen === 'run-pick') ? run : null;
}

// Where the run stands: its poster, "Take one", or run-end for a run lost whose result has not shown yet (Back or a
// reload in the wait before it). With no run it deals one and saves it at once. For the Run tab and
// "New run" (without `at`), and for a screen that finds its stage over (with its own params, so a sample stays a sample).
export function runHome(at?: RunAt, s: Store = store(), seed = Math.floor(Math.random() * 2 ** 32)): Route {
  const mine = keep(at, s);
  const end = readEnd(mine.get());
  if (end) return { name: 'run-end', params: end }; // lost, and the result has not shown yet
  let run = read(mine.get());
  if (!run) {
    const dealt = firstRound(seed);
    mine.update((d) => { if (!read(d)) d.run.current = toSaved(dealt); });
    run = read(mine.get()) ?? dealt;
  }
  return { name: !run.game ? 'run-pick' : run.round === 1 ? 'run-start' : 'run-round', params: placeOf(run, at) };
}

// The board of the round whose poster this is.
export const boardRoute = (at: RunAt): Route => ({ name: 'run-board', params: placeOf(at, at) });

// For match.ts. Saves after a move or a reply. A win is saved together with the step to "Take one", and the end of a run
// together with its best round. False, and nothing saved, when this round is over by now (in another tab, or before Back).
export function saveRun(run: Run, game: Game, at: RunAt, s: Store = store()): boolean {
  const won = game.end?.result === 'won';
  const next = toSaved(won ? { ...run, score: run.score + run.round * (run.double ? 2 : 1), double: false, army: yours(game.board), lost: run.lost + takenIn(game), game: null } : { ...run, game });
  let saved = false;
  keep(at, s).update((d) => {
    const now = d.run.current as Partial<SavedRun> | null;
    saved = now?.seed === run.seed && now.round === run.round && !!now.game;
    if (!saved) return;
    if (game.end && !won) {
      d.run.best = Math.max(d.run.best, run.round);
      d.run.current = at.sample ? null : ({ v: 1, end: endOf(run, game, d.run.best) } satisfies SavedEnd);
    } else d.run.current = next;
  });
  return saved;
}

// Takes one of the three, or none (null), and deals the next round. Returns the poster to go to, with nav.back.
// A choice for a stage that is over changes nothing, and leads to where the run stands.
export function takeOne(at: RunAt, piece: Piece | null, s: Store = store()): Route {
  keep(at, s).update((d) => {
    const run = read(d);
    if (!run || run.game || run.seed !== at.seed || run.round !== at.round || (piece && !offerOf(run).includes(piece))) return;
    d.run.current = toSaved(nextRound(run, piece));
  });
  return runHome(at, s);
}

// The params of run-end: everything it shows, as the saved run is gone by then.
export interface RunEnd {
  look: Look;
  round: number; score: number;
  best: number; // the highest round reached, this run included
  piece: Piece | 'k' | null; // gave mate; null on a draw
  left: { piece: Piece; n: number } | null; // the featured piece among the survivors; null when only the king stands
  moves: number; // in the last round; it picks the picture of a draw
  resigned?: true; // the player gave up: their king stands over yours
}

function endOf(run: Run, game: Game, best: number): RunEnd {
  const left = yours(game.board);
  return { look: run.look, round: run.round, score: run.score, best, piece: game.end!.piece, left: left ? featured(left) : null, moves: game.moves };
}

// For match.ts: where a round that has just ended (and is saved) leads.
export function runResult(run: Run, game: Game, at: RunAt, s: Store = store()): Route {
  if (!game.end) throw new Error('Not finished');
  if (game.end.result === 'won') return { name: 'run-pick', params: placeOf(run, at) };
  return { name: 'run-end', params: endOf(run, game, Math.max(run.round, keep(at, s).get().run.best)) };
}

// run-end has shown this result: the ended run is forgotten, so the Run tab and "New run" deal a new one.
export function runEndShown(p: RunEnd, s: Store = store()): void {
  const shown = JSON.stringify(readEnd({ run: { current: { v: 1, end: p }, best: 0 } }));
  if (JSON.stringify(readEnd(s.get())) === shown) s.update((d) => { if (JSON.stringify(readEnd(d)) === shown) d.run.current = null; });
}

// Resign: the round counts as lost, and the run ends there as after any loss, with its best round saved. Null, and
// nothing changed, when this round is over by now (in another tab, or before Back): go to runHome(at).
export function resignRun(at: RunAt, s: Store = store()): Route | null {
  let end: RunEnd | null = null;
  keep(at, s).update((d) => {
    const run = read(d);
    if (!run?.game || run.seed !== at.seed || run.round !== at.round) return;
    d.run.current = null;
    d.run.best = Math.max(d.run.best, run.round);
    const left = yours(run.game.board);
    end = { look: run.look, round: run.round, score: run.score, best: d.run.best, piece: 'k', left: left ? featured(left) : null, moves: run.game.moves, resigned: true };
  });
  return end && { name: 'run-end', params: end };
}

// --- Words ---------------------------------------------------------------------------------

const TITLE = 'The Run';
const some = ({ piece, n }: { piece: Piece; n: number }) => `${inWords(n)} ${NAMES[piece]}${n > 1 ? 's' : ''}`;
// "Round fifteen", then "Round 16", as no longer words are measured for the headline.
const numberOf = (n: number) => (n > 15 ? String(n) : inWords(n));
const roundName = (n: number) => `round ${numberOf(n)}`;

export interface RoundView {
  lines: Lines; // "Round one" or "Four left"
  left: string; right: string; // the date row of run-round; run-start has the mode row instead
  main: string; // the button, which leads to boardRoute
  piece: Piece; n: number; style: Style; // the poster
  board: Cell[]; // both armies as the round begins, for the strips
  lost: Piece[]; // to show after your living pieces, strongest first; with them and the king 16 at most
}
// run-start and run-round. run: from runAt
export function roundView(run: Run): RoundView {
  const { game, round, army } = run, { piece, n } = featured(army);
  return {
    lines: round === 1 ? ['Round', 'one'] : [cap(inWords(n)), 'left'],
    left: TITLE, right: cap(roundName(round)) + (run.double ? ', double' : ''),
    main: game!.line.length ? 'Carry on' : round === 1 ? 'Start the run' : `Play ${roundName(round)}`,
    piece, n, style: styleOf(run), board: startBoard(game!),
    lost: [...sorted(run.lost)].slice(0, FULL - army.length) as Piece[],
  };
}

export interface PickView {
  lines: Lines; left: string; right: string;
  offers: { piece: Piece; name: string }[]; // three, left to right; each button calls takeOne(at, piece)
  note: string;
  none: string; // the button that calls takeOne(at, null)
  style: Style;
}
export function pickView(run: Run): PickView {
  const { army, round } = run, star = featured(army), last = army.at(-1)!, next = roundName(round + 1);
  return {
    lines: ['Take', 'one'], left: TITLE, right: `${cap(roundName(round))} won`,
    offers: offerOf(run).map((piece) => ({ piece, name: cap(NAMES[piece]!) })),
    note: army.length < FULL ? `It joins your ${star.n > 1 ? some(star) : NAMES[star.piece]} for ${next}.`
      : `It takes ${army.at(-2) === last ? 'a' : 'your'} ${NAMES[last]}’s place for ${next}.`,
    none: 'Take none, score double', style: styleOf(run),
  };
}

export interface RunBoardView extends BoardLook { note: Lines }
// game: the match's, which moves on; run: from runAt, as the board opened.
export function runBoardView(game: Game, selected: number | null, run: Run): RunBoardView {
  const p = points(game.board);
  return { ...boardLook(game, selected, styleOf(run).palette, featured(run.army).piece), note: [cap(roundName(run.round)), `${p.you} to ${p.them}`] };
}

export interface EndView {
  lines: Lines; left: string; right: string;
  note: string[]; // one string per line
  style: Style; // the loss colours, for the whole screen
  art: { piece: Piece | 'k'; fill: string; king: string } | null; // the mating piece and your fallen king; null on a draw
  draw: [yours: string, theirs: string, moves: number] | null; // drawPicture(...draw); null after a mate
  main: string; // "New run": runHome()
  second: string; // "Share": runCard(endView(p), location.href)
  round: string; score: number; // "round seven", for the shared message
}
export function endView({ look, round, score, best, piece, left, moves, resigned }: RunEnd): EndView {
  const P = styleOf({ look }).palette, L = lostPalette(P), far = round > 15;
  const how = resigned ? 'You resigned' : piece ? `${piece === 'k' ? 'The' : 'A'} ${NAMES[piece]} finished it` : 'A draw ended it';
  return {
    lines: far ? ['Got', 'there'] : ['Fell at', inWords(round)], left: TITLE, right: `Best: ${numberOf(best)}`,
    // "Got there" does not name the round, so the note does, and says less, to stay on two lines.
    note: far ? [`${cap(roundName(round))}, score ${score}.`, `${how}.`] : [`Score ${score}. ${how}, with ${left ? `${some(left)} still` : 'only your king'} standing.`],
    style: { palette: L, flip: look.flip, low: true },
    art: piece && { piece, fill: L.inks[0]!, king: lostKing(P) },
    draw: piece ? null : [...drawColours(P, true), moves],
    main: 'New run', second: 'Share', round: roundName(round), score,
  };
}

// --- Sample data for /?screen=<name>, matching design/screens/ --------------------------------

const VERMILION: Look = { paletteIndex: 3, flip: false, low: false, art: 'stripes' };
const game = (theirs: string, mine: string) => newGame([...theirs, ...'.'.repeat(32), ...mine].map((c) => (c === '.' ? null : c)), { undo: false });
const LOST = 'bbnnnnnppp';
// The seeds only tell the samples apart, except the one of "Take one": it offers a rook, a bishop and a queen.
const SAMPLE_RUNS: Run[] = [
  { seed: 1, look: VERMILION, round: 1, score: 0, double: false, army: 'rbbnnnnnnnnnppp', lost: '', game: game('pnppkpbp' + 'pppnpp.p', 'NNPNBNPN' + 'NPNBKNRN') },
  { seed: 2, look: VERMILION, round: 5, score: 10, double: false, army: 'rnnnn', lost: LOST, game: game('rnbqkb.r' + 'pppppppp', '........' + '.NNRKNN.') },
  { seed: 32, look: VERMILION, round: 4, score: 10, double: false, army: 'nnnn', lost: LOST, game: null },
];
const place = (i: number): RunAt => placeOf(SAMPLE_RUNS[i]!, { ...SAMPLE_RUNS[i]!, sample: true });

export const SAMPLES = {
  'run-start': place(0),
  'run-round': place(1),
  'run-pick': place(2),
  'run-board': { ...place(1), picked: 57 } as RunAt, // the knight on b1
  'run-end': { look: VERMILION, round: 7, score: 26, best: 9, piece: 'r', left: { piece: 'n', n: 2 }, moves: 31 } as RunEnd,
};
