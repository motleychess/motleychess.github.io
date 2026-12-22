// Motley rules: ordinary moves, no castling, no en passant, always promote to a queen.
// board: array of 64, a8 first, h1 last. Capitals = player (white), lower case = opponent, null = empty.
export const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const O = [[1, 0], [-1, 0], [0, 1], [0, -1]], G = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const J = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
export const isWhite = (p) => p === p.toUpperCase();
export const parse = (s) => [...s].map((c) => (c === '.' ? null : c));

function reach(b, i) {
  const w = isWhite(b[i]), t = b[i].toLowerCase(), x = i % 8, y = (i - x) / 8, out = [];
  const at = (X, Y) => (X < 0 || Y < 0 || X > 7 || Y > 7 ? undefined : b[Y * 8 + X]);
  const foe = (q) => q && isWhite(q) !== w;
  if (t === 'p') {
    const d = w ? -1 : 1;
    if (at(x, y + d) === null) {
      out.push(i + 8 * d);
      if (y === (w ? 6 : 1) && at(x, y + 2 * d) === null) out.push(i + 16 * d);
    }
    for (const s of [-1, 1]) if (foe(at(x + s, y + d))) out.push(i + 8 * d + s);
    return out;
  }
  for (const [a, c] of t === 'n' ? J : t === 'r' ? O : t === 'b' ? G : [...O, ...G]) {
    for (let k = 1; k < (t === 'n' || t === 'k' ? 2 : 8); k++) {
      const q = at(x + a * k, y + c * k);
      if (q === undefined) break;
      if (q === null || foe(q)) out.push((y + c * k) * 8 + x + a * k);
      if (q) break;
    }
  }
  return out;
}
export function apply(b, from, to) {
  const n = b.slice();
  let p = n[from];
  if (p === 'P' && to < 8) p = 'Q';
  if (p === 'p' && to > 55) p = 'q';
  n[to] = p; n[from] = null;
  return n;
}
const attacked = (b, sq, byWhite) => b.some((p, i) => p && isWhite(p) === byWhite && reach(b, i).includes(sq));
export const inCheck = (b, white) => attacked(b, b.indexOf(white ? 'K' : 'k'), !white);
export const movesFrom = (b, i) => reach(b, i).filter((t) => !inCheck(apply(b, i, t), isWhite(b[i])));
export const allMoves = (b, white) => b.flatMap((p, i) => (p && isWhite(p) === white ? movesFrom(b, i).map((t) => [i, t]) : []));
export const points = (b, white) => b.reduce((s, p) => s + (p && isWhite(p) === white ? VALUE[p.toLowerCase()] : 0), 0);
// 'mate' | 'draw' | '' for the side about to move
export const ending = (b, whiteToMove) => (allMoves(b, whiteToMove).length ? '' : inCheck(b, whiteToMove) ? 'mate' : 'draw');
export const matesNow = (b) => allMoves(b, true).filter(([f, t]) => ending(apply(b, f, t), false) === 'mate');

// Every winning first move of a mate in two. A valid daily puzzle has exactly one, and matesNow(b) is empty.
export function mateInTwo(b) {
  return allMoves(b, true).filter(([f, t]) => {
    const n = apply(b, f, t), replies = allMoves(n, false);
    return replies.length > 0 && replies.every(([f2, t2]) => matesNow(apply(n, f2, t2)).length > 0);
  });
}
// Placeholder opponent, one move deep. Deterministic on purpose: the same position always gets the same
// reply, so move counts in Beat my deal can be compared. Replace it before building The Run.
export function reply(b) {
  let best = null, hi = -Infinity;
  for (const [f, t] of allMoves(b, false)) {
    const n = apply(b, f, t), v = (p) => (p ? VALUE[p.toLowerCase()] : 0);
    let s = v(b[t]) * 10 - (attacked(n, t, true) ? v(b[f]) * 9 : 0) + ((f * 31 + t * 17) % 40) / 10;
    if (inCheck(n, true)) s += allMoves(n, true).length ? 3 : 1e6;
    if (s > hi) { hi = s; best = [f, t]; }
  }
  return best;
}
