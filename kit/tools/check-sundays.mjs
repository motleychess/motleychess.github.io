// node tools/check-sundays.mjs -> proves every Sunday has one answer and never needs a guess.
// Written separately from the generator: it asks "who can see this square?" instead of "what does this piece attack?"
import fs from 'node:fs';
import { clues, armyOf, check, sundayArt } from '../src/hidden.js';
const { firstDay, puzzles } = JSON.parse(fs.readFileSync(new URL('../data/sundays.json', import.meta.url)));
const heads = JSON.parse(fs.readFileSync(new URL('../data/headlines.json', import.meta.url)));
const rays = Array.from({ length: 36 }, (_, i) => [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => { const o = []; let x = i % 6 + a, y = (i / 6 | 0) + b; while (x >= 0 && y >= 0 && x < 6 && y < 6) { o.push(y * 6 + x); x += a; y += b; } return o; }));
const hops = Array.from({ length: 36 }, (_, i) => [...Array(36).keys()].filter((j) => Math.abs((i % 6 - j % 6) * ((i / 6 | 0) - (j / 6 | 0))) === 2));
const board = Array(36).fill('');
function seen(sq) {
  let n = 0;
  for (const j of hops[sq]) if (board[j] === 'n') n++;
  for (let k = 0; k < 8; k++) for (let s = 0; s < rays[sq][k].length; s++) { const t = board[rays[sq][k][s]]; if (!t) continue; if (t === 'q' || (t === 'r' && k < 4) || (t === 'b' && k > 3) || (t === 'k' && s === 0)) n++; break; }
  return n;
}
let bad = 0; const fail = (...a) => { bad++; console.log('FAIL', ...a); };
puzzles.forEach((p, no) => {
  const real = clues(armyOf(p)), left = [], pos = [];
  (function put(i) {
    if (i === p.pieces.length) { if (p.open.every((q) => seen(q) === real[q])) left.push([pos.slice(), [...Array(36).keys()].map((q) => (board[q] ? -1 : seen(q)))]); return; }
    for (let q = 0; q < 36; q++) { if (board[q] || p.open.includes(q) || (p.pieces[i] === p.pieces[i - 1] && q < pos[i - 1])) continue; board[q] = p.pieces[i]; pos[i] = q; put(i + 1); board[q] = ''; }
  })(0);
  let S = left; const open = new Set(p.open);
  while (S.length > 1) {
    const safe = [...Array(36).keys()].filter((q) => !open.has(q) && S.every((c) => c[1][q] >= 0));
    if (!safe.length) { fail(no, 'needs a guess'); return; }
    for (const q of safe) { open.add(q); S = S.filter((c) => c[1][q] === real[q]); }
  }
  if (S.length !== 1 || !S[0][0].every((q, i) => armyOf(p)[q] === p.pieces[i])) fail(no, 'answer');
  if (!check(p, armyOf(p), p.open).won) fail(no, 'check');
  if (sundayArt(p, firstDay + no * 7, false).paths.length !== 9 + p.pieces.length) fail(no, 'poster');
  if (!heads[(p.pieces.length === 3 ? 'Three' : 'Four') + '|hidden']) fail(no, 'headline');
});
if (new Date(firstDay * 864e5).getUTCDay() !== 0) fail('not a Sunday');
console.log(bad ? bad + ' problems' : 'All good: ' + puzzles.length + ' Sundays, each with one answer and no guessing');
process.exit(bad ? 1 : 0);
