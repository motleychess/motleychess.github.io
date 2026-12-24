// The Sunday special, Hidden army: find the pieces on a 6 x 6 board. Pure state plus saving; no page code.
//
// A tap is first read as what the player meant, from the board they see: open, place, pick up or check.
// That is then done to the latest saved hunt, so two tabs add to each other's work. If another tab has made it
// impossible, nothing happens and nothing is charged; the returned state shows the latest hunt.
import { armyOf, check, clues, look, SIZE } from '../../kit/src/hidden.js';
import { puzzleOf, styleOfDay, today, type Piece, type SundayPuzzle } from './daily';
import { cap, countStreak, inWords, NAMES, streakNote, streakNow } from './puzzle';
import { createStore, store, type DayResult, type Store } from '../store';

export type HuntPiece = Piece | 'k';
export type Lines = [string, string];

// slot: the piece's place in the army, which is also its place in the tray.
export interface Placement { at: number; slot: number; woken: boolean }

export type HuntEvent =
  | { kind: 'start' } // a new hunt, a reload, or a piece put down again
  | { kind: 'opened'; at: number; n: number }
  | { kind: 'picked'; piece: HuntPiece }
  | { kind: 'placed'; at: number; piece: HuntPiece }
  | { kind: 'woke'; at: number; piece: HuntPiece; before: number } // before: total looks without the three extra
  | { kind: 'all'; at: number | null; woke: HuntPiece | null } // the last piece was placed, or woken; at is null after a reload
  | { kind: 'wrong' } // also after a reload, while nothing has changed since the wrong check
  | { kind: 'solved' };

interface Hunt {
  looks: number; // total: opened squares, three extra for each woken piece, one for each wrong check
  opened: number[]; // squares the player opened that hold a number (not the four that start open)
  placed: Placement[]; // placed and woken pieces, oldest first
  wrongChecks: number;
  checked: boolean; // this army was checked and is wrong, and nothing has changed since: checking again is free
  solved: boolean;
  known: boolean; // false when the hunt behind a solved day was lost, so the result cannot say who woke
}

export interface HuntState extends Hunt {
  day: number;
  puzzle: SundayPuzzle;
  picked: number | null; // the picked-up tray slot. Not saved
  red: number[]; // open squares whose number does not fit, until the next action
  event: HuntEvent; // what happened last
}

export type HuntOutcome = 'opened' | 'woke' | 'picked' | 'put-down' | 'placed' | 'wrong' | 'solved' | 'none';
export interface HuntResult { state: HuntState; outcome: HuntOutcome }

const WAKE_EXTRA = 3;
const letter = (p: SundayPuzzle, slot: number) => p.pieces[slot] as HuntPiece;
const isOpen = (p: SundayPuzzle, h: Hunt, at: number) => p.open.includes(at) || h.opened.includes(at);
const pieceAt = (h: Hunt, at: number) => h.placed.find((x) => x.at === at);
const slotFree = (h: Hunt, slot: number) => !h.placed.some((x) => x.slot === slot);
const complete = (p: SundayPuzzle, h: Hunt) => h.placed.length === p.pieces.length;
const boardOf = (p: SundayPuzzle, placed: Placement[]): Record<number, string> => Object.fromEntries(placed.map((x) => [x.at, letter(p, x.slot)]));

// The kit's answer for an army: right, or which open numbers do not fit.
const verdict = (p: SundayPuzzle, h: Hunt, placed = h.placed) => check(p, boardOf(p, placed), [...p.open, ...h.opened]);

// A slot for this kind of piece that is still in the tray: the wanted one if possible.
function freeSlot(p: SundayPuzzle, h: Hunt, kind: string, wanted = -1): number | null {
  if (wanted >= 0 && slotFree(h, wanted)) return wanted;
  const i = [...p.pieces].findIndex((t, slot) => t === kind && slotFree(h, slot));
  return i < 0 ? null : i;
}

// --- Saving -------------------------------------------------------------------------------

const blank = (looks = 0): Hunt => ({ looks, opened: [], placed: [], wrongChecks: 0, checked: false, solved: false, known: true });

// The saved hunt, if it is possible for this puzzle. Otherwise a fresh board that keeps the looks already counted.
function load(p: SundayPuzzle, saved?: DayResult): Hunt {
  if (!saved) return blank();
  const h = saved.hunt, army = armyOf(p) as Record<number, string>;
  if (h) {
    const placed = h.placed.map(([at, slot]) => ({ at, slot, woken: h.woken.includes(at) }));
    const possible =
      h.open.every((at) => !p.open.includes(at) && !army[at]) &&
      placed.every((x) => x.slot < p.pieces.length && !p.open.includes(x.at) && (!x.woken || army[x.at] === letter(p, x.slot))) &&
      (!saved.solved || check(p, boardOf(p, placed), []).won);
    if (possible) {
      const least = h.open.length + h.woken.length * (1 + WAKE_EXTRA) + h.wrong;
      const hunt: Hunt = { looks: Math.max(saved.tries, least), opened: [...h.open], placed, wrongChecks: h.wrong, checked: false, solved: saved.solved, known: true };
      // The mark is believed only if it can be true. On the right army it would block the check that solves the day.
      hunt.checked = !!h.checked && !hunt.solved && h.wrong > 0 && complete(p, hunt) && !verdict(p, hunt).won;
      return hunt;
    }
  }
  if (!saved.solved) return blank(saved.tries);
  return { ...blank(saved.tries), placed: p.at.map((at, slot) => ({ at, slot, woken: false })), solved: true, known: false };
}

const record = (h: Hunt): DayResult => ({
  tries: h.looks,
  solved: h.solved,
  hunt: {
    open: h.opened, placed: h.placed.map((x) => [x.at, x.slot]), woken: h.placed.filter((x) => x.woken).map((x) => x.at), wrong: h.wrongChecks,
    ...(h.checked && { checked: true as const }),
  },
});

// --- Actions ------------------------------------------------------------------------------

type Intent =
  | { do: 'open'; at: number }
  | { do: 'place'; at: number; slot: number }
  | { do: 'lift'; at: number }
  | { do: 'check'; seen: Placement[] }; // the arrangement the player is looking at

const arrangement = (p: SundayPuzzle, placed: Placement[]) => placed.map((x) => x.at + letter(p, x.slot)).sort().join();

interface Change { hunt: Hunt; event: HuntEvent; outcome: HuntOutcome; picked: number | null; red: number[] }

// Does one thing to a hunt, or returns null if it cannot be done. Never changes the hunt it is given.
function change(p: SundayPuzzle, h: Hunt, i: Intent): Change | null {
  if (h.solved) return null;
  const done = (hunt: Partial<Hunt>, event: HuntEvent, outcome: HuntOutcome, more: Partial<Change> = {}): Change =>
    ({ hunt: { ...h, checked: false, ...hunt }, event, outcome, picked: null, red: [], ...more });

  if (i.do === 'check') {
    const r = verdict(p, h, i.seen);
    // The right answer counts even if another tab has moved a piece since. A wrong one is charged only if it is still there.
    if (r.won) return done({ solved: true, placed: i.seen.map((x) => ({ ...x, woken: !!pieceAt(h, x.at)?.woken })) }, { kind: 'solved' }, 'solved');
    if (h.checked || arrangement(p, h.placed) !== arrangement(p, i.seen)) return null;
    return done({ looks: h.looks + 1, wrongChecks: h.wrongChecks + 1, checked: true }, { kind: 'wrong' }, 'wrong', { red: r.wrong });
  }

  if (i.do === 'lift') {
    const x = pieceAt(h, i.at);
    if (!x || x.woken) return null;
    return done({ placed: h.placed.filter((y) => y !== x) }, { kind: 'picked', piece: letter(p, x.slot) }, 'picked', { picked: x.slot });
  }

  if (isOpen(p, h, i.at) || pieceAt(h, i.at)) return null;

  if (i.do === 'place') {
    const piece = letter(p, i.slot), slot = freeSlot(p, h, piece, i.slot);
    if (slot === null) return null;
    const placed = [...h.placed, { at: i.at, slot, woken: false }];
    return done({ placed }, complete(p, { ...h, placed }) ? { kind: 'all', at: i.at, woke: null } : { kind: 'placed', at: i.at, piece }, 'placed');
  }

  const seen = look(p, i.at) as number | HuntPiece, before = h.looks + 1;
  if (typeof seen === 'number') return done({ looks: before, opened: [...h.opened, i.at] }, { kind: 'opened', at: i.at, n: seen }, 'opened');
  // Woken. With none of its kind left in the tray, the last one placed on a guess goes back and gives up its slot.
  let rest = h.placed, slot = freeSlot(p, h, seen);
  if (slot === null) {
    const guess = h.placed.filter((x) => !x.woken && letter(p, x.slot) === seen).at(-1)!;
    rest = h.placed.filter((x) => x !== guess);
    slot = guess.slot;
  }
  const placed = [...rest, { at: i.at, slot, woken: true }];
  return done({ looks: before + WAKE_EXTRA, placed },
    complete(p, { ...h, placed }) ? { kind: 'all', at: i.at, woke: seen } : { kind: 'woke', at: i.at, piece: seen, before }, 'woke');
}

// What a hunt shows when nothing has just happened: after a reload, news from another tab, or a piece put down.
function resting(p: SundayPuzzle, h: Hunt): Pick<HuntState, 'event' | 'red'> {
  if (h.checked) return { event: { kind: 'wrong' }, red: verdict(p, h).wrong };
  return { event: h.solved ? { kind: 'solved' } : complete(p, h) ? { kind: 'all', at: null, woke: null } : { kind: 'start' }, red: [] };
}

// The hunt for a Sunday, new or where it was left. `puzzle` is given only by the samples and tests.
export function start(day: number, s: Store = store(), puzzle = puzzleOf(day)): HuntState {
  if (puzzle.kind !== 'sunday') throw new Error('Day ' + day + ' is not a Sunday');
  const h = load(puzzle, s.get().daily[String(day)]);
  return { ...h, day, puzzle, picked: null, ...resting(puzzle, h) };
}

// Brings a state up to date with what other tabs saved. Returns the same object when nothing changed.
export function catchUp(st: HuntState, s: Store = store()): HuntState {
  const p = st.puzzle, h = load(p, s.get().daily[String(st.day)]);
  if (JSON.stringify(record(h)) === JSON.stringify(record(st))) return st;
  const picked = !h.solved && st.picked !== null && slotFree(h, st.picked) ? st.picked : null;
  return { ...st, ...h, picked, ...(picked === null ? resting(p, h) : { red: [], event: { kind: 'picked', piece: letter(p, picked) } }) };
}

const none = (st: HuntState, s: Store): HuntResult => ({ state: catchUp(st, s), outcome: 'none' });

function act(st: HuntState, intent: Intent, s: Store): HuntResult {
  const key = String(st.day), onItsDate = st.day === today();
  const last: { change: Change | null } = { change: null };
  s.update((d) => { // may run again later on a newer record
    const c = (last.change = change(st.puzzle, load(st.puzzle, d.daily[key]), intent));
    if (!c) return;
    d.daily[key] = record(c.hunt);
    if (c.hunt.solved && onItsDate) countStreak(d, st.day);
  });
  const c = last.change;
  if (!c) return none(st, s);
  return { state: { ...st, ...c.hunt, picked: c.picked, red: c.red, event: c.event }, outcome: c.outcome };
}

// A tap on the board: places the picked-up piece, picks up a placed one, or opens a closed square.
export function tapSquare(st: HuntState, at: number, s: Store = store()): HuntResult {
  if (st.solved || !Number.isInteger(at) || at < 0 || at >= SIZE * SIZE || isOpen(st.puzzle, st, at)) return none(st, s);
  const here = pieceAt(st, at);
  if (st.picked !== null) return here ? none(st, s) : act(st, { do: 'place', at, slot: st.picked }, s);
  if (here) return here.woken ? none(st, s) : act(st, { do: 'lift', at }, s);
  return act(st, { do: 'open', at }, s);
}

// A tap on the tray: picks a piece up, swaps to another, or puts the picked one down. Placed pieces do nothing here.
export function tapTray(st: HuntState, slot: number, s: Store = store()): HuntResult {
  const now = catchUp(st, s);
  if (now.solved || !st.puzzle.pieces[slot] || !slotFree(now, slot)) return { state: now, outcome: 'none' };
  if (st.picked === slot) return { state: { ...now, picked: null, ...resting(now.puzzle, now) }, outcome: 'put-down' };
  return { state: { ...now, picked: slot, red: [], event: { kind: 'picked', piece: letter(now.puzzle, slot) } }, outcome: 'picked' };
}

export const canCheck = (st: HuntState) => !st.solved && complete(st.puzzle, st);

// Checking the same wrong army again is free and does nothing, even if another tab has changed the hunt meanwhile.
export const checkHunt = (st: HuntState, s: Store = store()): HuntResult =>
  (canCheck(st) && !st.checked ? act(st, { do: 'check', seen: st.placed }, s) : none(st, s));

// --- What to draw ---------------------------------------------------------------------------

export type HuntCell =
  | { kind: 'closed' }
  | { kind: 'number'; n: number; red: boolean; last: boolean } // last: opened by the latest action (yellow in the picture)
  | { kind: 'piece'; piece: HuntPiece; woken: boolean; last: boolean }; // last: placed or woken by the latest action

export function cells(st: HuntState): HuntCell[] {
  const n = clues(armyOf(st.puzzle)), last = 'at' in st.event ? st.event.at : null;
  return Array.from({ length: SIZE * SIZE }, (_, at): HuntCell => {
    const x = pieceAt(st, at);
    if (x) return { kind: 'piece', piece: letter(st.puzzle, x.slot), woken: x.woken, last: at === last };
    return isOpen(st.puzzle, st, at) ? { kind: 'number', n: n[at]!, red: st.red.includes(at), last: at === last } : { kind: 'closed' };
  });
}

export interface TraySlot { piece: HuntPiece; state: 'free' | 'picked' | 'placed' | 'woken' }
export const tray = (st: HuntState): TraySlot[] =>
  [...st.puzzle.pieces].map((t, slot) => {
    const x = st.placed.find((y) => y.slot === slot);
    return { piece: t as HuntPiece, state: x ? (x.woken ? 'woken' : 'placed') : st.picked === slot ? 'picked' : 'free' };
  });

// The large number or piece beside the headline. After a wrong check: the last piece placed on a guess, as in the picture.
export function figure(st: HuntState): { number: number } | { piece: HuntPiece } {
  const e = st.event;
  if (e.kind === 'opened') return { number: e.n };
  if (e.kind === 'picked' || e.kind === 'placed' || e.kind === 'woke') return { piece: e.piece };
  if (e.kind === 'wrong') return { piece: letter(st.puzzle, st.placed.filter((x) => !x.woken).at(-1)!.slot) };
  return { number: st.puzzle.pieces.length };
}

// --- The first-time rules screen ----------------------------------------------------------------

export const rulesSeen = (s: Store = store()): boolean => s.get().seen.rules;
export const markRulesSeen = (s: Store = store()): void => s.update((d) => { d.seen.rules = true; });

// --- Words ------------------------------------------------------------------------------------

const looksText = (n: number) => `${cap(inWords(n))} ${n === 1 ? 'look' : 'looks'}`;
const countOf = (pieces: string, t: string) => pieces.split(t).length - 1;
const joined = (l: string[]) => (l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l.at(-1) : l.join(''));
// "the rook", or "a knight" when the army has more than one.
const named = (pieces: string, t: string) => `${countOf(pieces, t) > 1 ? 'a' : 'the'} ${NAMES[t]!}`;

// "A queen, a rook and two knights"
export const armyInWords = (pieces: string): string =>
  cap(joined([...new Set(pieces)].map((t) => { const n = countOf(pieces, t); return n > 1 ? `${inWords(n)} ${NAMES[t]!}s` : `a ${NAMES[t]!}`; })));

export function huntHeadline(st: HuntState): Lines {
  const e = st.event;
  switch (e.kind) {
    case 'start': return ['Open a', 'square'];
    case 'opened': return e.n === 0 ? ['Nobody', 'attacks'] : [cap(inWords(e.n)), e.n === 1 ? 'attacks' : 'attack'];
    case 'picked': return [cap(NAMES[e.piece]!), 'to place'];
    case 'placed': return [cap(NAMES[e.piece]!), 'placed'];
    case 'woke': { // the long names stand alone on the second line, so they never push the figure smaller
      const [the, name] = named(st.puzzle.pieces, e.piece).split(' ') as [string, string];
      return e.piece === 'r' ? ['Woke', `${the} ${name}`] : [`Woke ${the}`, name];
    }
    case 'all': return [`All ${inWords(st.puzzle.pieces.length)}`, 'placed'];
    case 'wrong': return ['Not', 'quite'];
    case 'solved': return foundHeadline(st.looks);
  }
}

// One string per line.
export function huntNote(st: HuntState): string[] {
  const e = st.event, looks = looksText(st.looks), size = st.puzzle.pieces.length;
  switch (e.kind) {
    case 'start': return [`${cap(inWords(size))} hidden.`, st.looks ? looks + '.' : 'No looks yet.'];
    case 'opened': return [looks]; // no full stop, as in the picture
    case 'picked': return [looks + '.', 'Tap a closed square.'];
    case 'placed': return [looks + '.', `${cap(inWords(size - st.placed.length))} to go.`];
    case 'woke': return [looksText(e.before) + ',', `plus ${inWords(WAKE_EXTRA)}.`];
    // Waking the last piece still says so, and shows the full total, so its cost is never hidden.
    case 'all': return e.woke ? [`You woke ${named(st.puzzle.pieces, e.woke)}.`, `${looks}. Sure?`] : [looks + '.', 'Sure?'];
    case 'wrong': return ['One extra look.', st.red.length ? 'Red numbers don’t fit.' : 'Every number fits.'];
    case 'solved': return [looks + '.'];
  }
}

// The keys in kit/data/headlines.json run from one to 60. No looks at all is possible by luck and has no key either.
export const foundHeadline = (looks: number): Lines =>
  (looks < 1 || looks > 60 ? ['Got', 'there'] : ['Found in', inWords(looks)]);

// What the result screen needs. Carried as screen params, so /?screen=sunday-found works without saved data.
export interface FoundParams {
  day: number;
  pieces: string; // for the poster: sundayArt({ pieces }, artDay, true)
  artDay: number; // the day itself, except in the samples
  looks: number;
  par: number;
  woken: string | null; // letters of the woken pieces; null when a damaged save lost them
  wrongChecks: number;
  streak: number; // 0 for none
}

export function foundParams(st: HuntState, s: Store = store()): FoundParams {
  if (!st.solved) throw new Error('Not solved');
  const woken = st.placed.filter((x) => x.woken).sort((a, b) => a.slot - b.slot).map((x) => letter(st.puzzle, x.slot)).join('');
  return {
    day: st.day, pieces: st.puzzle.pieces, artDay: st.day, looks: st.looks, par: st.puzzle.par,
    woken: st.known ? woken : null, wrongChecks: st.wrongChecks, streak: streakNow(today(), s),
  };
}

// "the rook", "both knights", "the queen and a knight", "all but the queen", "all four". Kept short, to fit two lines.
function wokenWords(pieces: string, woken: string): string {
  if (woken.length === pieces.length) return `all ${inWords(pieces.length)}`;
  if (woken.length > 2 && woken.length === pieces.length - 1) {
    return `all but ${named(pieces, [...pieces].find((t) => countOf(woken, t) < countOf(pieces, t))!)}`;
  }
  const parts = [...new Set(woken)].map((t) => {
    const n = countOf(woken, t);
    return n === 1 ? named(pieces, t) : `${n === 2 && countOf(pieces, t) === 2 ? 'both' : inWords(n)} ${NAMES[t]!}s`;
  });
  return joined(parts).replace(/^(the \w+) and the /, '$1 and ');
}

const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${inWords(n)} times`);

// Whether a note fits two lines of 38 characters: 354 px at 19 px.
function fits(note: string): boolean {
  let lines = 1, used = 0;
  for (const w of note.split(' ')) {
    if (used && used + 1 + w.length > 38) { lines++; used = 0; }
    used += (used ? 1 : 0) + w.length;
  }
  return lines <= 2;
}

// One string per paragraph line. Over par it is a single string, which wraps to two lines at 19 px.
export function foundNote(r: FoundParams): string[] {
  if (r.looks <= r.par) {
    const looks = looksText(r.looks);
    const who = r.woken === null ? '' : !r.woken ? ', and nobody woken'
      : new Set(r.woken).size === 2 && r.woken.length === 2 ? `, ${[...r.woken].map((t) => NAMES[t]!).join(' and ')} woken`
      : `, and ${wokenWords(r.pieces, r.woken)} woken`;
    const streak = streakNote(r.streak);
    return [`${looks}${who}.`, `Par was ${inWords(r.par)}.${streak && ' ' + streak}`];
  }
  const over = `${cap(inWords(r.looks - r.par))} over par.`, n = r.wrongChecks;
  if (!r.woken) return [over + (n ? ` You guessed wrong ${times(n)}.` : r.woken === null ? '' : ' Nobody woken, no wrong guesses.')];
  const who = wokenWords(r.pieces, r.woken);
  if (!n) return [`${over} You woke ${who}.`];
  // Long ones are said more briefly, so that they still fit.
  const full = `${over} You woke ${who} and guessed wrong ${times(n)}.`;
  const guesses = `${cap(inWords(n))} wrong ${n === 1 ? 'guess' : 'guesses'}.`;
  const short = `${over} You woke ${who}. ${guesses}`;
  return [n <= 2 && fits(full) ? full : fits(short) ? short : `${over} Woke ${who}. ${guesses}`];
}

// --- Sample data for /?screen=sunday-*, matching design/screens/ ---------------------------------

// The pictures use a made-up puzzle, not the one for 10 January 2027.
export const SAMPLE_SUNDAY = 20828;
export const SAMPLE_PUZZLE: SundayPuzzle = { kind: 'sunday', day: SAMPLE_SUNDAY, pieces: 'qrnn', at: [9, 25, 13, 28], open: [0, 14, 23, 32], par: 10, style: styleOfDay(SAMPLE_SUNDAY) };
// No order of these pieces gives the pictured poster on day 20828; the art for this day number does.
export const SAMPLE_ART_DAY = 21014;

export type HuntSample = 'sunday-start' | 'sunday-open' | 'sunday-pick' | 'sunday-place' | 'sunday-woke' | 'sunday-all' | 'sunday-wrong';

// Built by real taps in a throwaway store, returned with it so the sample can be played on without touching saved progress.
export function huntSample(name: HuntSample): { state: HuntState; store: Store } {
  const mem = createStore(null);
  let st = start(SAMPLE_SUNDAY, mem, SAMPLE_PUZZLE);
  const open = (...l: number[]) => { for (const at of l) st = tapSquare(st, at, mem).state; };
  const put = (slot: number, at: number) => { st = tapSquare(tapTray(st, slot, mem).state, at, mem).state; };
  const now = (state = st) => ({ state, store: mem });
  if (name === 'sunday-start') return now();
  open(7, 16, 21, 34);
  if (name === 'sunday-open') return now();
  open(3, 10);
  if (name === 'sunday-pick') return now(tapTray(st, 0, mem).state);
  put(0, 9);
  put(2, 13);
  if (name === 'sunday-place') return now();
  if (name === 'sunday-woke') return now(tapSquare(st, 25, mem).state);
  open(5, 18, 33);
  put(1, 25);
  put(3, name === 'sunday-wrong' ? 27 : 28);
  return now(name === 'sunday-wrong' ? checkHunt(st, mem).state : st);
}

const SAMPLE_RESULT = { day: SAMPLE_SUNDAY, pieces: SAMPLE_PUZZLE.pieces, artDay: SAMPLE_ART_DAY, par: SAMPLE_PUZZLE.par, streak: 7 };
export const SAMPLE_FOUND: FoundParams = { ...SAMPLE_RESULT, looks: 9, woken: '', wrongChecks: 0 };
export const SAMPLE_OVER_PAR: FoundParams = { ...SAMPLE_RESULT, looks: 16, woken: 'r', wrongChecks: 1 };
