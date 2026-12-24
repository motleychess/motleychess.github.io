// Hidden army, the Sunday special. A 6 x 6 board, squares 0 to 35 from the top left.
import { SHAPES, PALETTES, rng } from './poster.js';
export const SIZE = 6;
const O = [[1, 0], [-1, 0], [0, 1], [0, -1]], G = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const J = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];

// How many pieces attack each square. army: { square: letter }. Pieces block, as in chess.
export function clues(army, w = SIZE, h = SIZE) {
  const n = Array(w * h).fill(0);
  for (const [k, t] of Object.entries(army)) {
    const x = k % w, y = (k - x) / w, one = t === 'n' || t === 'k';
    for (const [a, b] of t === 'n' ? J : t === 'r' ? O : t === 'b' ? G : [...O, ...G]) {
      for (let s = 1; s < (one ? 2 : Math.max(w, h)); s++) {
        const X = x + a * s, Y = y + b * s;
        if (X < 0 || Y < 0 || X >= w || Y >= h) break;
        n[Y * w + X]++;
        if (army[Y * w + X]) break;
      }
    }
  }
  return n;
}
export const armyOf = (p) => Object.fromEntries(p.at.map((s, i) => [s, p.pieces[i]]));

// Opening a square: a number, or the letter of the piece you woke (costs three extra looks).
export const look = (p, square) => armyOf(p)[square] ?? clues(armyOf(p))[square];

// After every piece is placed. Two pieces of the same kind can swap. wrong = open squares whose number does not fit.
export function check(p, placed, open) {
  const real = armyOf(p), won = Object.keys(real).every((s) => placed[s] === real[s]) && Object.keys(placed).length === p.at.length;
  const now = clues(placed), want = clues(real);
  return { won, wrong: won ? [] : open.filter((s) => now[s] !== want[s]) };
}
// The poster: a 3 x 3 grid, 360 high like the tiles of other days, where the numbers are true. Sundays always use Black. lit = solved.
export function sundayArt(p, day, lit, top = 280) {
  const r = rng(day * 13 + 1), P = PALETTES.find((x) => x.name === 'Black'), free = [...Array(9).keys()], mini = {};
  for (const t of p.pieces) mini[free.splice(Math.floor(r() * free.length), 1)[0]] = t;
  const n = clues(mini, 3, 3), paths = [], numbers = [];
  for (let i = 0; i < 9; i++) {
    const x = (i % 3) * 130, y = top + Math.floor(i / 3) * 120, c = P.inks[(i + Math.floor(i / 3)) % 3];
    paths.push({ d: `M${x} ${y}h130.5v120.5h-130.5z`, fill: mini[i] ? (lit ? P.bg : '#2b2b32') : c, tf: '' });
    if (mini[i]) paths.push({ d: SHAPES[mini[i]], fill: lit ? P.inks[(i * 2) % 3] : P.bg, tf: `translate(${x + 10} ${y + 10}) scale(.55)` });
    else numbers.push({ x: x + 65, y: y + 102, size: 100, text: n[i], fill: P.bg });
  }
  return { paths, numbers };
}
