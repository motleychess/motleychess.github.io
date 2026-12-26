// Beat my deal: deals, dares, what is saved, which result follows, and every word on its screens. No page code.
//
// The screens carry { deal, dare? } as their params. Whether that game is in progress is looked up when it is needed
// (inProgress), so a poster reached with Back is never out of date. A deal marked `sample` keeps its game in memory.
import { dealOfTheDay, headline, LOOKS, PALETTES } from '../../kit/src/poster.js';
import type { Route } from '../router';
import { createStore, store, type Saved, type Store } from '../store';
import { styleOfDay, today, type LookName, type Piece, type Style } from './daily';
import {
  answer, checkOn, lastMove, lastPiece, multiplier, newGame, play, points, reroll, rerollDay, restore, save, ticket,
  type End, type Game, type SavedGame,
} from './game';
import { decodeDare, encodeDare, LINK_VERSION } from './link';
import { lostKing, lostPalette, themIsBg, wonPalette } from './palettes';
import { cap, inWords, NAMES, type Cell, type Move } from './puzzle';
import { siteUrl } from './share';

export type Lines = [string, string];

// art: one of the kit's LOOKS; without it, stripes (and so tiles for rooks). Saved before step 10, a deal had tiles?: boolean.
export interface Look { paletteIndex: number; flip: boolean; low: boolean; art?: LookName }
export interface Deal {
  armies: string; // 32 letters as in a link: ranks 8, 7 (theirs), then 2, 1 (yours), all lower case
  look: Look;
  piece: Piece; // the featured piece
  n: number; // and how many of it you have
  day?: number; // the day whose shared deal this is
  sample?: true; // opened with ?screen=: never saved
}
export interface Dare { name: string; moves: number } // the sender's name ('' for none) and the count to beat
// The params of beat-poster, beat-board and dare-open. show: a position from the pictures, for the board only.
export interface Table { deal: Deal; dare?: Dare; show?: BoardSample }

// --- Deals ---------------------------------------------------------------------------------

const WEIGHT: [Piece, number][] = [['q', 1.6], ['r', 1.1], ['n', 1], ['b', 1], ['p', 0.5]];

// "Multiply each piece's count by its weight and take the highest."
export function featured(yours: string): { piece: Piece; n: number } {
  let best = { piece: 'p' as Piece, n: 0 }, high = 0;
  for (const [piece, w] of WEIGHT) {
    const n = yours.split(piece).length - 1;
    if (n * w > high) { high = n * w; best = { piece, n }; }
  }
  return best;
}

export const boardOf = ({ armies }: Pick<Deal, 'armies'>): Cell[] =>
  [...armies.slice(0, 16), ...Array<Cell>(32).fill(null), ...armies.slice(16).toUpperCase()];
export const styleOf = ({ look }: { look: Look }): Style => {
  const art = look.art ?? 'stripes';
  return { palette: PALETTES[look.paletteIndex]!, flip: look.flip, low: look.low, look: art, tiles: art === 'tiles' };
};
// The art of a saved or sent look: its own, or tiles or stripes as saved before there were more.
export const artOf = (look: { art?: unknown; tiles?: unknown }): LookName =>
  (LOOKS as readonly unknown[]).includes(look.art) ? (look.art as LookName) : look.tiles === true ? 'tiles' : 'stripes';

const MOST = 12; // SPEC: a poster shows 1 to 12 pieces
const KINGS = /^[pnbrq]{4}k[pnbrq]{23}k[pnbrq]{3}$/;

// Null unless these armies can be played and drawn.
function makeDeal(armies: unknown, look: (Partial<Look> & { tiles?: unknown }) | undefined, day?: number): Deal | null {
  if (typeof armies !== 'string' || !KINGS.test(armies)) return null;
  if (!look || !Number.isInteger(look.paletteIndex) || !PALETTES[look.paletteIndex!] || typeof look.flip !== 'boolean' || typeof look.low !== 'boolean') return null;
  const { piece, n } = featured(armies.slice(16));
  if (n > MOST) return null;
  try { newGame(boardOf({ armies })); } catch { return null; }
  const { paletteIndex, flip, low } = look as Look;
  return { armies, look: { paletteIndex, flip, low, art: artOf(look) }, piece, n, ...(day === undefined ? {} : { day }) };
}

// The kit's armies, in the colours and look of the day rule (daily.ts styleOfDay) for that day.
function fromKit(d: ReturnType<typeof dealOfTheDay>, styleDay: number, day?: number): Deal {
  const armies = [...d.board.slice(0, 16), ...d.board.slice(48)].join('').toLowerCase(), style = styleOfDay(styleDay, d.piece);
  return makeDeal(armies, { paletteIndex: PALETTES.indexOf(style.palette), flip: style.flip, low: style.low, art: style.look! }, day)!;
}
export const dealOfDay = (day: number): Deal => fromKit(dealOfTheDay(day), day, day);
// A reroll: its look has the day rule's odds, every look equally (rooks never striped) and every set.
export const freshDeal = (seed = Math.floor(Math.random() * 2 ** 32)): Deal => fromKit(reroll(seed), rerollDay(seed));

// --- The saved game ------------------------------------------------------------------------

interface Session { game: SavedGame; deal: Deal; dare?: Dare }
// A game that has ended is kept, as how it ended, until its result has shown (resultShown). So a board opened for it
// again, by Forward after a Back in the wait before the result, goes to the result (endedRoute), not a new game.
interface Ended { deal: Deal; dare?: Dare; end: { result: End['result']; piece: End['piece']; moves: number } }

let scratch: Store | null = null; // for samples, in memory only
const keep = (deal: Deal, s: Store) => (deal.sample ? (scratch ??= createStore(null)) : s);

const isDare = (x: unknown): x is Dare => {
  const d = x as Partial<Dare> | null;
  return typeof d === 'object' && d !== null && typeof d.name === 'string' && d.name === cleanName(d.name) && Number.isInteger(d.moves) && d.moves! >= 1 && d.moves! <= 99;
};

// The one game in progress, or null. Anything damaged counts as none.
export function savedMatch(s: Store = store()): { game: Game; deal: Deal; dare?: Dare } | null {
  const raw = s.get().beat.game as Partial<Session> | null;
  if (typeof raw !== 'object' || raw === null) return null;
  const { day } = raw.deal ?? {};
  if (day !== undefined && !Number.isInteger(day)) return null;
  const deal = makeDeal(raw.deal?.armies, raw.deal?.look, day), game = restore(raw.game);
  if (!deal || !game || game.end || game.moves < 1 || game.start !== newGame(boardOf(deal)).start) return null;
  if (raw.dare === undefined) return game.undoAllowed ? { game, deal } : null;
  return isDare(raw.dare) && !game.undoAllowed ? { game, deal, dare: { name: raw.dare.name, moves: raw.dare.moves } } : null;
}

// Whether this deal, with this dare or none, is the game in progress. Then its poster says "Carry on".
export function inProgress({ deal, dare }: Table, s: Store = store()): Game | null {
  const m = savedMatch(keep(deal, s));
  return m && m.deal.armies === deal.armies && m.dare?.name === dare?.name && m.dare?.moves === dare?.moves ? m.game : null;
}

// Saves after a move, a reply or an undo. A game that has ended is kept only as how it ended, until its result shows,
// and a win keeps its best count.
export function saveMatch(game: Game, { deal, dare }: Table, s: Store = store()): void {
  keep(deal, s).update((d) => {
    const { end } = game, also = dare ? { dare } : {};
    d.beat.game = end ? { deal, ...also, end: { result: end.result, piece: end.piece, moves: game.moves } } satisfies Ended : { game: save(game), deal, ...also } satisfies Session;
    if (game.end?.result === 'won') d.beat.best[deal.armies] = Math.min(game.moves, d.beat.best[deal.armies] ?? Infinity);
  });
}

// The result of the game on this table that has ended, while that result has not shown yet; otherwise null.
export const endedRoute = (t: Table, s: Store = store()) => endedIn(keep(t.deal, s).get(), t);
function endedIn(record: Pick<Saved, 'beat'>, t: Table): { name: ResultName; params: Result } | null {
  const raw = record.beat.game as Partial<Ended> | null;
  if (typeof raw !== 'object' || raw === null || typeof raw.end !== 'object' || raw.end === null) return null;
  const { result, piece, moves } = raw.end as Partial<Record<keyof Ended['end'], unknown>>;
  if (raw.deal?.armies !== t.deal.armies || (raw.dare === undefined ? !!t.dare : !isDare(raw.dare) || raw.dare.name !== t.dare?.name || raw.dare.moves !== t.dare.moves)) return null;
  if (!(result === 'won' || result === 'lost' || result === 'draw') || !Number.isInteger(moves) || (moves as number) < 1) return null;
  if (result === 'draw' ? piece !== null : !(typeof piece === 'string' && /^[qrbnpk]$/.test(piece))) return null;
  return routeOf({ result, piece: piece as End['piece'] }, moves as number, t);
}

// The result of the game on this table has shown: the game is forgotten, so its board starts a new one.
export function resultShown(t: Table, s: Store = store()): void {
  const at = keep(t.deal, s);
  if (endedRoute(t, at)) at.update((d) => { if (endedIn(d, t)) d.beat.game = null; });
}

// The game on this board: the one in progress, or a new one. Undo is off when answering a dare.
export const openGame = (t: Table, s: Store = store()): Game => inProgress(t, s) ?? newGame(boardOf(t.deal), { undo: !t.dare });

// Whether an action would end the game in progress, so it needs a second tap.
// - 'next': Reroll or New deal (nextDeal) on this table's poster or result. True while this table's game is in
//   progress, as the player is leaving it. False on any other poster, and after the game has ended.
// - 'move': the first move on this table's board, which replaces the saved game (saveMatch). True while a game on
//   another deal, or the same deal with another dare or none, is in progress. False once this board is the game.
export function endsGame(t: Table, action: 'next' | 'move', s: Store = store()): boolean {
  if (inProgress(t, s)) return action === 'next';
  return action === 'move' && savedMatch(keep(t.deal, s)) !== null;
}

// A confirmed Reroll or New deal: the game in progress is given up, so the next deal does not ask again. A win's best
// count is kept. s: for a sample deal, pass its deal (as saveMatch keeps a sample's game apart).
export function endMatch(s: Store = store(), deal?: Deal): void {
  const at = deal ? keep(deal, s) : s;
  if (at.get().beat.game !== null) at.update((d) => { d.beat.game = null; });
}

// --- Where to go ---------------------------------------------------------------------------

const table = ({ deal, dare }: Table): Table => (dare ? { deal, dare } : { deal });
export const posterRoute = (t: Table): Route => ({ name: t.dare ? 'dare-open' : 'beat-poster', params: table(t) });
export const boardRoute = (t: Table): Route => ({ name: 'beat-board', params: table(t) });

// The Beat tab: the game in progress, or today's deal.
export function beatHome(s: Store = store(), day = today()): Route {
  return posterRoute(savedMatch(s) ?? { deal: dealOfDay(day) });
}
// "Play today's deal"
export const todaysRoute = (day = today()): Route => posterRoute({ deal: dealOfDay(day) });

// Reroll and New deal. From a game in progress on another deal it leads to today's first, and otherwise to a fresh one.
export function nextDeal(t: Table, s: Store = store(), day = today()): Route {
  const todays = dealOfDay(day);
  return posterRoute({ deal: t.deal.armies !== todays.armies && inProgress(t, s) ? todays : freshDeal() });
}

// --- Dare links ----------------------------------------------------------------------------

// As much of a name as a link holds: 12 characters, counted as the kit does (an emoji is one or more), none cut in half.
export function shortName(name: string): string {
  const whole = typeof Intl.Segmenter === 'function' ? Array.from(new Intl.Segmenter().segment(name), (s) => s.segment) : [...name];
  let out = '', room = 12;
  for (const c of whole) {
    room -= [...c].length;
    if (room < 0) break;
    out += c;
  }
  return out;
}
// Line breaks and other control characters become a space, and half an emoji, which no link can hold, is dropped.
// A name with nothing to see in it is no name.
export function cleanName(name: string): string {
  const out = shortName(name.replace(/\p{Cs}/gu, '').replace(/[\p{Cc}\u2028\u2029]+/gu, ' ').trim()).trim();
  return /[^\p{Cf}\p{Z}\p{Default_Ignorable_Code_Point}\u2800]/u.test(out) ? out : '';
}

// The message and the address, for the dare sheet. href: location.href
export function dareMessage({ deal, moves, name, href }: { deal: Deal; moves: number; name: string; href: string }): { text: string; url: string } {
  const hash = encodeDare({ board: boardOf(deal), moves, ...deal.look, art: artOf(deal.look) });
  // The kit ends the name at a full stop but leaves the ones inside it as they are, so "J.R." would break the link.
  const n = encodeURIComponent(cleanName(name)).replaceAll('.', '%2E');
  return { text: `I won this deal in ${count(moves)}. Can you beat it?`, url: siteUrl(href) + hash + n };
}

export interface Broken { why: 'broken' | 'version' }

// What an address opens: dare-open or dare-broken, or null when its hash is not a dare.
export function linkRoute(hash: string): Route | null {
  if (!hash.startsWith('#d')) return null;
  const broken = (why: Broken['why']): Route => ({ name: 'dare-broken', params: { why } satisfies Broken });
  const version = /^#d=(\d+)\./.exec(hash)?.[1];
  if (version && +version !== LINK_VERSION) return broken('version'); // version 1 (before step 10) included
  // Without a name a link ends in a full stop, which chat apps often leave out.
  const d = decodeDare(hash.split('.').length === 4 ? hash + '.' : hash);
  const deal = d && makeDeal([...d.board.slice(0, 16), ...d.board.slice(48)].join('').toLowerCase(), d);
  if (!deal || d.moves > 99) return broken('broken');
  return posterRoute({ deal, dare: { name: cleanName(d.name), moves: d.moves } });
}

// --- Words ---------------------------------------------------------------------------------

const count = (n: number) => `${n} ${n === 1 ? 'move' : 'moves'}`;
const dareOf = (d: Dare) => `${d.name || 'A friend'}’s dare`;
export const timesOf = (deal: Deal): string => multiplier(boardOf(deal)) + '×'; // "1.6×"

export interface PosterView {
  lines: Lines; // "Eight pawns" or "Beat 24"
  main: string; // "Play for 1.6×", "Take the dare" or "Carry on"
  left: string; right: string; // the date row of dare-open; empty on beat-poster, which has the mode row
}
export function posterView(t: Table, s: Store = store()): PosterView {
  const { deal, dare } = t, going = inProgress(t, s) !== null;
  return dare
    ? { lines: ['Beat', String(dare.moves)], main: going ? 'Carry on' : 'Take the dare', left: `${dare.name || 'A friend'} dares you`, right: 'Same armies' }
    : { lines: headline(deal.piece, deal.n) as Lines, main: going ? 'Carry on' : `Play for ${timesOf(deal)}`, left: '', right: '' };
}

// The top of a board, the same in Beat my deal and The Run.
export interface BoardLook {
  lines: Lines;
  art: { piece: Piece | 'k'; fill: string }; // the large piece at the top right
}
// first: the piece to show before any move
export function boardLook(g: Game, selected: number | null, P: Style['palette'], first: Piece): BoardLook {
  const picked = selected === null ? null : (g.board[selected]?.toLowerCase() as Piece | 'k' | undefined) ?? null;
  const lines: Lines = g.end ? (g.end.reason === 'mate' ? ['Check', 'mate'] : ['Nobody', 'wins'])
    : picked ? [cap(NAMES[picked]!), 'to move'] : checkOn(g) === 'you' ? ['Check', 'on you'] : g.turn === 'you' ? ['Your', 'move'] : ['Their', 'turn'];
  const theirs = !picked && !!lastMove(g) && g.line.length % 2 === 0;
  // In Black the opponent's colour is the background, so their piece takes the front piece's, as on loss screens.
  return { lines, art: { piece: picked ?? lastPiece(g) ?? first, fill: !theirs ? P.inks[1]! : themIsBg(P) ? P.inks[0]! : P.them } };
}

export interface BoardView extends BoardLook {
  screen: BoardSample; // for data-screen
  note: Lines;
}
export function boardView(g: Game, selected: number | null, { deal, dare }: Table): BoardView {
  const p = points(g.board), move = `Move ${g.moves + (g.turn === 'you' && !g.end ? 1 : 0)}`;
  return {
    screen: checkOn(g) === 'you' ? 'beat-check' : 'beat-board', ...boardLook(g, selected, styleOf(deal).palette, deal.piece),
    note: [`${p.you} to ${p.them}`, dare ? `${move}. Beat ${dare.moves}.` : move],
  };
}

// The sheet over beat-won and dare-won.
export const sheetView = (moves: number) => ({ title: 'Dare a friend', note: `They get the same armies, the same side and ${count(moves)} to beat.` });

// --- Results -------------------------------------------------------------------------------

export type ResultName = 'beat-won' | 'beat-lost' | 'beat-draw' | 'dare-won' | 'dare-even' | 'dare-lost';
export interface Result { deal: Deal; dare?: Dare; moves: number; piece: Piece | 'k' | null } // piece: gave mate; null on a draw

// The screen a finished game leads to. A dare that is lost or drawn on the board gets the usual poster.
export function resultRoute(g: Game, t: Table): { name: ResultName; params: Result } {
  if (!g.end) throw new Error('Not finished');
  return routeOf(g.end, g.moves, t);
}
function routeOf({ result, piece }: Pick<End, 'result' | 'piece'>, moves: number, t: Table): { name: ResultName; params: Result } {
  const params = { ...table(t), moves, piece };
  if (result !== 'won') return { name: result === 'lost' ? 'beat-lost' : 'beat-draw', params };
  if (!t.dare) return { name: 'beat-won', params };
  const gap = t.dare.moves - moves;
  return { name: gap > 0 ? 'dare-won' : gap ? 'dare-lost' : 'dare-even', params };
}

// send: open the dare sheet. again: boardRoute of the same deal and dare. next: nextDeal.
export interface Choice { text: string; does: 'send' | 'again' | 'next' }
export interface ResultView {
  lines: Lines;
  left: string; right: string; // the date row
  note: string[]; // one string per line
  style: Style; // the colours of the whole screen, and the look of the dare results' poster art
  art: { piece: Piece | 'k'; fill: string; king: string } | null; // beat-won and beat-lost: the mating piece and the fallen king
  main: Choice; second: Choice;
}
// "Beat by fifteen", then "Beat by 16": longer words would make the headline small.
const gapWords = (n: number) => (n > 15 ? String(n) : inWords(n));
const GOT_THERE: Lines = ['Got', 'there'];

export function resultView(name: ResultName, { deal, dare, moves, piece }: Result): ResultView {
  const P = styleOf(deal).palette, L = name.endsWith('-lost') ? lostPalette(P) : name === 'dare-won' ? wonPalette(P) : P;
  const again: Choice = { text: 'Try again', does: 'again' }, next: Choice = { text: 'New deal', does: 'next' };
  const same: Choice = { text: 'Same deal', does: 'again' };
  const base = {
    left: dare ? dareOf(dare) : 'Beat my deal', right: `${timesOf(deal)} deal`,
    style: { ...styleOf(deal), palette: L, low: true }, art: null,
    // On your own deal the new one is the main button; on a dare, trying again is.
    ...(dare ? { main: again, second: next } : { main: next, second: same }),
  };
  const took = dare ? [`You took ${count(moves)}.`, `${dare.name || 'Your friend'} took ${dare.moves}.`] : [];
  const gap = dare ? Math.abs(dare.moves - moves) : 0;
  switch (name) {
    case 'beat-won': {
      const art = { piece: piece ?? 'q', fill: L.inks[1]!, king: L.inks[0]! } as const;
      if (moves > 99) return { ...base, lines: GOT_THERE, art, note: [`You won in ${count(moves)}. Dares stop at 99.`] };
      return { ...base, lines: ['Won in', String(moves)], art, note: ['Think someone can do it faster? Send them the same armies.'], main: { text: 'Dare a friend', does: 'send' }, second: next };
    }
    case 'beat-lost':
      return { ...base, lines: ['Lost to', 'a ' + NAMES[piece ?? 'q']], art: { piece: piece ?? 'q', fill: L.inks[0]!, king: lostKing(P) }, note: [`You lasted ${count(moves)}. Same armies, another try?`] };
    case 'beat-draw':
      return { ...base, lines: ['Nobody', 'wins'], note: [`A draw after ${count(moves)}. ${dare ? 'Same armies, another try?' : 'Only wins can be sent as a dare.'}`] };
    case 'dare-won':
      return { ...base, lines: ['Beat by', gapWords(gap)], right: 'Dare won', note: took, main: { text: 'Send it back', does: 'send' } };
    case 'dare-even':
      return { ...base, lines: ['Dead', 'even'], right: 'A tie', note: [`You both took ${count(moves)}.`] };
    case 'dare-lost':
      return { ...base, lines: gap > 98 ? GOT_THERE : ['Missed', 'by ' + gapWords(gap)], right: 'Dare lost', note: took };
  }
}

// No deal can be read from a broken link, so it is always Cobalt, as in its picture.
export const brokenView = ({ why }: Broken) => ({
  lines: ['Broken', 'link'] as Lines, left: 'Beat my deal',
  note: [why === 'version' ? 'This dare comes from another version of the game. Ask for a new link, or play today’s deal.'
    : 'Part of this dare is missing. Ask for it again, or play today’s deal.'],
  main: 'Play today’s deal', // todaysRoute
  palette: lostPalette(PALETTES[0]!), // the king is inks[0]
});

// --- Sample data for /?screen=<name>, matching design/screens/ --------------------------------

export type BoardSample = 'beat-board' | 'beat-check';
const SAMPLE_DEAL: Deal = {
  ...makeDeal('pnrbkqrb' + 'prrnbqrr' + 'bpppnrrp' + 'pbqpkprp', { paletteIndex: 0, flip: true, low: false })!, sample: true,
};
const SAM: Dare = { name: 'Sam', moves: 24 };
const mine = (moves: number, piece: Result['piece']): Result => ({ deal: SAMPLE_DEAL, moves, piece });
const dared = (moves: number): Result => ({ ...mine(moves, 'q'), dare: SAM });

export const SAMPLES = {
  'beat-poster': { deal: SAMPLE_DEAL } as Table,
  'beat-board': { deal: SAMPLE_DEAL, show: 'beat-board' } as Table,
  'beat-check': { deal: SAMPLE_DEAL, show: 'beat-check' } as Table,
  'beat-won': mine(24, 'q'),
  'beat-dare': { ...mine(24, 'q'), sheet: 'Sam' } as Result & { sheet: string }, // beat-won with the sheet open and this name in it
  'beat-lost': mine(31, 'r'),
  'beat-draw': mine(40, null),
  'dare-open': { deal: SAMPLE_DEAL, dare: SAM } as Table,
  'dare-won': dared(21),
  'dare-even': dared(24),
  'dare-lost': dared(26),
  'dare-broken': { why: 'broken' } as Broken,
};

// Four moves each from the sample deal that lead to beat-check's picture: from, to.
const TO_CHECK: Move[] = [[48, 13], [14, 13], [54, 6], [13, 53], [6, 5], [11, 5], [60, 53], [15, 55]];
export function sampleBoard(name: BoardSample): { game: Game; selected: number | null } {
  let game = newGame(boardOf(SAMPLE_DEAL));
  if (name === 'beat-board') return { game, selected: 48 }; // the bishop on a2
  for (const m of TO_CHECK) game = game.turn === 'you' ? play(game, ...m) : answer(game, ticket(game), m);
  return { game, selected: null };
}
