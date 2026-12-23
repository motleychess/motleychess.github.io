// The Run's opponent. It looks at every move four or five moves deep (its own, the reply, its own, and so on), and misses
// no mate there.
//
// The reply depends on the board alone. Every score is a whole number, and among equally good moves the first in board
// order wins (by "from" square, then by "to", a8 to h1). The order in which moves are tried, and what alpha-beta skips,
// change only the speed, never the reply. Nothing is remembered from one call to the next.
//
// The kit's move generator copies the board for every move, which is too slow here, so this file has its own. The rules are
// the kit's: no castling, no en passant, always a queen, a double step only from the second row.
// test/search.test.ts proves that both give the same moves.
import { VALUE } from '../../kit/src/chess.js';
import type { Cell, Move } from '../game/puzzle';

// Squares are row * 16 + column, so `sq & 136` is non-zero exactly when a square is off the board.
// Pieces are type | side << 3. Side 0 is white (the player), side 1 is the opponent.
const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
const LETTERS = '.pnbrqk';
const CENTS = [...LETTERS].map((c) => (VALUE as Record<string, number>)[c]! * 100 || 0);
CENTS[KING] = 10000; // only when counting exchanges: a king is never given up
const RAYS = [16, -16, 1, -1, 17, 15, -15, -17]; // the first four are a rook's, the last four a bishop's
const JUMPS = [33, 31, 18, 14, -33, -31, -18, -14];
const MATE = 1_000_000;
const MOST = 512; // moves in one position: more than sixteen queens can have

const slides = (type: number, ray: number) => type === QUEEN || type === (ray < 4 ? ROOK : BISHOP);

// From one square to another, by difference + 128: the ray that joins them plus one, or 0. And whether a knight does.
const JOINS = new Int8Array(256), HOPS = new Uint8Array(256);
RAYS.forEach((d, ray) => { for (let k = 1; k < 8; k++) JOINS[128 + d * k] = ray + 1; });
JUMPS.forEach((d) => { HOPS[128 + d] = 1; });

// What a piece is worth on its square: material, and a little for coming out, for the centre and for pawns going forward.
const central = (sq: number) => { const x = sq & 7, y = sq >> 4; return Math.min(x, 7 - x) + Math.min(y, 7 - y); }; // 0 to 6
const forward = (sq: number, side: number) => (side ? sq >> 4 : 7 - (sq >> 4)); // rows from its own back row
const PAWN_FORWARD = [0, 6, 12, 20, 34, 60, 110, 0];
const WORTH = new Int32Array(16 * 128);
for (let side = 0; side < 2; side++) for (let sq = 0; sq < 128; sq++) {
  if (sq & 136) continue;
  const c = central(sq), f = forward(sq, side), out = f > 0 ? 10 : 0, file = Math.min(sq & 7, 7 - (sq & 7));
  const at = [0, PAWN_FORWARD[f]! + (f > 1 ? file * 3 : 0), c * 6 + out, c * 3 + out, file * 2 + (f === 6 ? 20 : 0), c * 2, 0];
  for (let type = PAWN; type <= KING; type++) WORTH[((type | side << 3) << 7) + sq] = (type === KING ? 0 : CENTS[type]!) + at[type]!;
}

// The position. `load` sets all of it, so one call leaves nothing for the next.
const at = new Uint8Array(128); // the piece on each square, 0 when empty
const list = new Uint8Array(128); // each side's squares, from side << 6
const slot = new Uint8Array(128); // where in `list` a square stands
const count = new Int32Array(2), king = new Int32Array(2);
const worth = new Int32Array(2), big = new Int32Array(2); // WORTH added up; material without pawns

function load(board: readonly Cell[]) {
  at.fill(0);
  count.fill(0); king.fill(0); worth.fill(0); big.fill(0);
  board.forEach((letter, i) => {
    if (!letter) return;
    const type = LETTERS.indexOf(letter.toLowerCase()), side = letter === letter.toLowerCase() ? 1 : 0;
    const sq = i + (i & 56), p = type | side << 3;
    at[sq] = p;
    slot[sq] = (side << 6) + count[side]!++;
    list[slot[sq]!] = sq;
    worth[side]! += WORTH[(p << 7) + sq]!;
    if (type === KING) king[side] = sq;
    else if (type !== PAWN) big[side]! += CENTS[type]!;
  });
}

// A move is from | to << 7 | the piece taken << 14 | promotion << 18.
function make(m: number) {
  const from = m & 127, to = m >> 7 & 127, taken = m >> 14 & 15, p = at[from]!, side = p >> 3, them = side ^ 1;
  if (taken) {
    const s = slot[to]!, last = list[(them << 6) + --count[them]!]!;
    list[s] = last; slot[last] = s;
    worth[them]! -= WORTH[(taken << 7) + to]!;
    if ((taken & 7) !== PAWN) big[them]! -= CENTS[taken & 7]!;
  }
  const now = m >> 18 ? QUEEN | side << 3 : p;
  if (m >> 18) big[side]! += CENTS[QUEEN]!;
  at[from] = 0; at[to] = now;
  slot[to] = slot[from]!; list[slot[to]!] = to;
  worth[side]! += WORTH[(now << 7) + to]! - WORTH[(p << 7) + from]!;
  if ((p & 7) === KING) king[side] = to;
}
// `s`: what slot[to] held before the move, which is where the taken piece stood in the list.
function unmake(m: number, s: number) {
  const from = m & 127, to = m >> 7 & 127, taken = m >> 14 & 15, now = at[to]!, side = now >> 3, them = side ^ 1;
  const p = m >> 18 ? PAWN | side << 3 : now;
  if (m >> 18) big[side]! -= CENTS[QUEEN]!;
  worth[side]! += WORTH[(p << 7) + from]! - WORTH[(now << 7) + to]!;
  slot[from] = slot[to]!; list[slot[from]!] = from;
  at[from] = p; at[to] = taken;
  if ((p & 7) === KING) king[side] = from;
  if (taken) {
    const end = (them << 6) + count[them]!++, last = list[s]!;
    list[end] = last; slot[last] = end;
    list[s] = to; slot[to] = s;
    worth[them]! += WORTH[(taken << 7) + to]!;
    if ((taken & 7) !== PAWN) big[them]! += CENTS[taken & 7]!;
  }
}

// Writes the moves of a side, including those that leave its own king attacked, and returns how many. Those of all its
// pieces, or only of the ones from `i` up to `end` in the list.
function generate(side: number, out: Int32Array, i = side << 6, end = i + count[side]!) {
  let n = 0;
  for (; i < end; i++) {
    const from = list[i]!, type = at[from]! & 7;
    if (type === PAWN) {
      const d = side ? 16 : -16, last = side ? 7 : 0, one = from + d;
      if (one & 136) continue;
      const queen = one >> 4 === last ? 1 << 18 : 0;
      if (!at[one]) {
        out[n++] = from | one << 7 | queen;
        if (from >> 4 === (side ? 1 : 6) && !at[one + d]) out[n++] = from | (one + d) << 7;
      }
      for (let to = one - 1; to <= one + 1; to += 2) {
        if (!(to & 136) && at[to] && at[to]! >> 3 !== side) out[n++] = from | to << 7 | at[to]! << 14 | queen;
      }
    } else if (type === KNIGHT || type === KING) {
      const steps = type === KNIGHT ? JUMPS : RAYS;
      for (let k = 0; k < 8; k++) {
        const to = from + steps[k]!;
        if (!(to & 136) && (!at[to] || at[to]! >> 3 !== side)) out[n++] = from | to << 7 | at[to]! << 14;
      }
    } else {
      for (let k = type === BISHOP ? 4 : 0, stop = type === ROOK ? 4 : 8; k < stop; k++) {
        const d = RAYS[k]!;
        for (let to = from + d; !(to & 136); to += d) {
          const q = at[to]!;
          if (!q || q >> 3 !== side) out[n++] = from | to << 7 | q << 14;
          if (q) break;
        }
      }
    }
  }
  return n;
}

// The cheapest piece of `side` that attacks a square, as its square, or -1.
function cheapest(sq: number, side: number) {
  const back = sq + (side ? -16 : 16), own = side << 3;
  if (!(back - 1 & 136) && at[back - 1] === (PAWN | own)) return back - 1;
  if (!(back + 1 & 136) && at[back + 1] === (PAWN | own)) return back + 1;
  for (let k = 0; k < 8; k++) {
    const s = sq + JUMPS[k]!;
    if (!(s & 136) && at[s] === (KNIGHT | own)) return s;
  }
  let found = -1, type = 7;
  for (let k = 0; k < 8; k++) {
    const d = RAYS[k]!;
    let s = sq + d;
    while (!(s & 136) && !at[s]) s += d;
    if (s & 136) continue;
    const p = at[s]!, t = p & 7;
    if (p >> 3 === side && t < type && (slides(t, k) || (t === KING && s === sq + d))) { found = s; type = t; }
  }
  return found;
}
const attacked = (sq: number, side: number) => cheapest(sq, side) >= 0;

// The first piece seen from a king along one ray, if it attacks that king from there.
function opened(from: number, k: number, side: number) {
  const ray = JOINS[from - k + 128]!;
  if (!ray) return false;
  const d = RAYS[ray - 1]!;
  let s = k + d;
  while (!(s & 136) && !at[s]) s += d;
  return !(s & 136) && at[s]! >> 3 === side && slides(at[s]! & 7, ray - 1);
}
// After a move: did it leave its own king attacked? `was`: that king was in check before.
function illegal(m: number, side: number, was: boolean) {
  const k = king[side]!;
  return was || k === (m >> 7 & 127) ? attacked(k, side ^ 1) : opened(m & 127, k, side ^ 1);
}
// After a move: does it give check?
function checks(m: number, side: number) {
  const k = king[side ^ 1]!, to = m >> 7 & 127, type = at[to]! & 7;
  if (type === KNIGHT ? HOPS[to - k + 128]! > 0
    : type === PAWN ? k === to + (side ? 15 : -15) || k === to + (side ? 17 : -17)
      : type !== KING && opened(to, k, side)) return true;
  return opened(m & 127, k, side);
}

const spare = new Int32Array(MOST);
function canMove(side: number, inCheck: boolean) {
  for (let i = side << 6, end = i + count[side]!; i < end; i++) { // piece by piece: the first one usually can
    for (let j = 0, n = generate(side, spare, i, i + 1); j < n; j++) {
      const m = spare[j]!, s = slot[m >> 7 & 127]!;
      make(m);
      const bad = illegal(m, side, inCheck);
      unmake(m, s);
      if (!bad) return true;
    }
  }
  return false;
}

// What `side` wins by taking on a square, both sides always taking with their cheapest piece and stopping when it is bad.
function exchange(sq: number, side: number): number {
  const from = cheapest(sq, side);
  if (from < 0) return 0;
  const p = at[from]!, taken = at[sq]!;
  at[from] = 0; at[sq] = p;
  const won = CENTS[taken & 7]! - exchange(sq, side ^ 1);
  at[from] = p; at[sq] = taken;
  return won > 0 ? won : 0;
}

// The king keeps back while the other side has pieces, then comes out. A bare king is driven to the edge, with ours near.
const BARE = 300, FEW = 1300;
function kings(side: number) {
  const mine = king[side]!, theirs = king[side ^ 1]!, left = big[side ^ 1]!;
  let v = left > FEW ? forward(mine, side) * -15 : central(mine) * 5;
  if (left <= BARE && big[side]! >= left + 400) {
    const dx = Math.abs((mine & 7) - (theirs & 7)), dy = Math.abs((mine >> 4) - (theirs >> 4));
    v += (6 - central(theirs)) * 20 + (14 - dx - dy) * 8;
  }
  return v;
}
const judge = (side: number) => worth[side]! - worth[side ^ 1]! + kings(side) - kings(side ^ 1);

const DEEPEST = 8;
const moves = Array.from({ length: DEEPEST }, () => new Int32Array(MOST));
const order = Array.from({ length: DEEPEST }, () => new Int32Array(MOST));
const killer = new Int32Array(DEEPEST * 2); // quiet moves that were good at this depth: tried early
const history = new Int32Array(16 * 128);

// After `side` moved at the last depth: mate and stalemate exactly, otherwise the judgement less what the other side can win.
// Anything at or under `alpha` may be returned as soon as it is known to be there.
function leaf(side: number, check: boolean, alpha: number, ply: number) {
  const them = side ^ 1;
  if (!canMove(them, check)) return check ? MATE - ply - 1 : 0;
  const v = judge(side);
  let lost = 0;
  for (let i = side << 6, end = i + count[side]!; i < end && v - lost > alpha; i++) {
    const sq = list[i]!, type = at[sq]! & 7;
    if (type !== KING && CENTS[type]! > lost) lost = Math.max(lost, exchange(sq, them));
  }
  return v - lost;
}

// The value for `side` of the position, `depth` moves deep, exact between alpha and beta.
function search(side: number, depth: number, alpha: number, beta: number, ply: number, inCheck: boolean): number {
  const ms = moves[ply]!, os = order[ply]!, n = generate(side, ms);
  for (let i = 0; i < n; i++) {
    const m = ms[i]!, taken = m >> 14 & 7;
    os[i] = taken || m >> 18 ? 1e8 + CENTS[taken]! * 16 + (m >> 18) * 10000 - CENTS[at[m & 127]! & 7]!
      : m === killer[ply * 2] ? 9e7 : m === killer[ply * 2 + 1] ? 8e7 : history[(at[m & 127]! << 7) + (m >> 7 & 127)]!;
  }
  // Higher up, a better order saves far more than it costs: how the board stands right after each move. Good quiet moves
  // from elsewhere still go early.
  if (depth >= 3) for (let i = 0; i < n; i++) {
    const m = ms[i]!, s = slot[m >> 7 & 127]!;
    make(m);
    os[i] = illegal(m, side, inCheck) ? -MATE : leaf(side, checks(m, side), -Infinity, ply) + (os[i]! >= 8e7 && os[i]! < 1e8 ? 1000 : 0);
    unmake(m, s);
  }
  let best = -Infinity;
  for (let i = 0; i < n; i++) {
    let j = i; // the most promising move next
    for (let k = i + 1; k < n; k++) if (os[k]! > os[j]!) j = k;
    const m = ms[j]!;
    ms[j] = ms[i]!; os[j] = os[i]!;
    const s = slot[m >> 7 & 127]!;
    make(m);
    if (illegal(m, side, inCheck)) { unmake(m, s); continue; }
    const check = checks(m, side), low = Math.max(alpha, best);
    const v = depth === 1 ? leaf(side, check, low, ply) : -search(side ^ 1, depth - 1, -beta, -low, ply + 1, check);
    unmake(m, s);
    if (v > best) best = v;
    if (best >= beta) {
      if (!(m >> 14)) {
        if (killer[ply * 2] !== m) { killer[ply * 2 + 1] = killer[ply * 2]!; killer[ply * 2] = m; }
        history[(at[m & 127]! << 7) + (m >> 7 & 127)]! += depth * depth;
      }
      return best;
    }
  }
  return best > -Infinity ? best : inCheck ? ply - MATE : 0;
}

const cell = (sq: number) => (sq >> 4) * 8 + (sq & 7);
const boardOrder = (m: number) => cell(m & 127) * 64 + cell(m >> 7 & 127);

// Every legal move of one side, in board order, as [from, to].
function legal(side: number): number[] {
  const all = new Int32Array(MOST), was = attacked(king[side]!, side ^ 1);
  return [...all.subarray(0, generate(side, all))].filter((m) => {
    const s = slot[m >> 7 & 127]!;
    make(m);
    const bad = illegal(m, side, was);
    unmake(m, s);
    return !bad;
  }).sort((a, b) => boardOrder(a) - boardOrder(b));
}
const pair = (m: number): Move => [cell(m & 127), cell(m >> 7 & 127)];
export function legalMoves(board: readonly Cell[], white: boolean): Move[] {
  load(board);
  return legal(white ? 0 : 1).map(pair);
}

// How many moves deep: four, or five when few pieces are left, which helps to finish a game off. Set by the board, never by
// time. Three is the least that finds a mate in two; the fourth is the player's next move, so its threats are seen too.
const depthFor = () => (count[0]! + count[1]! <= 10 ? 5 : 4);

// The opponent's best move, or null when it has none.
export function best(board: readonly Cell[]): Move | null {
  load(board);
  killer.fill(0); history.fill(0);
  const root = legal(1).map((m, i) => ({ m, i, v: 0 }));
  if (!root.length) return null;
  const end = depthFor();
  let top = root[0]!;
  for (let depth = 1; depth <= end; depth++) {
    let hi = -Infinity;
    for (const r of root) {
      // An earlier move only has to equal the best so far, a later one has to beat it. The first pass is for ordering.
      const alpha = depth === 1 ? -Infinity : r.i < top.i ? hi - 1 : hi;
      const s = slot[r.m >> 7 & 127]!;
      make(r.m);
      const check = checks(r.m, 1);
      r.v = depth === 1 ? leaf(1, check, alpha, 0) : -search(0, depth - 1, -Infinity, -alpha, 1, check);
      unmake(r.m, s);
      if (r.v > hi || (r.v === hi && r.i < top.i)) { hi = r.v; top = r; }
    }
    if (hi >= MATE - depth) break; // a mate, and no quicker one: looking deeper cannot change it
    root.sort((a, b) => Number(b === top) - Number(a === top) || b.v - a.v || a.i - b.i);
  }
  return pair(top.m);
}
