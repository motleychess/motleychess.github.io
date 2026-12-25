// node tools/check.mjs  -> proves the shipped data is sound. Run it in CI.
import fs from 'node:fs';
import { parse, mateInTwo, matesNow, inCheck, points, reply } from '../src/chess.js';
import { SHAPES, PALETTES, LOOKS, compose, contrast, headline, dealOfTheDay, styleOfTheDay, dayNumber } from '../src/poster.js';
import { encodeDeal, decodeDeal } from '../src/link.js';
const read = (f) => JSON.parse(fs.readFileSync(new URL('../data/' + f, import.meta.url)));
const { firstDay, puzzles } = read('puzzles.json'), table = read('headlines.json');
let bad = 0; const fail = (...a) => { bad++; console.log('FAIL', ...a); };
if (dayNumber(new Date(2027, 0, 1)) !== firstDay) fail('firstDay');
puzzles.forEach((p, i) => {
  const b = parse(p.board), k = mateInTwo(b);
  if (matesNow(b).length) fail(i, 'has a mate in one');
  if (k.length !== 1 || k[0][0] !== p.from || k[0][1] !== p.to) fail(i, 'solutions', JSON.stringify(k));
  if (inCheck(b, false)) fail(i, 'opponent already in check');
  if (b.filter((q) => q === p.piece.toUpperCase()).length !== p.n) fail(i, 'count');
  if (!table[headline(p.piece, p.n).join('|')]) fail(i, 'headline');
  if (i && puzzles[i - 1].piece === p.piece) fail(i, 'same piece two days running');
});
if (new Set(puzzles.map((p) => p.board)).size !== puzzles.length) fail('duplicate puzzle');
const goal = [0.7, 0.8, 0.9, 1, 1.15, 1.35, 1.6]; let worst = 0;
for (let d = firstDay; d < firstDay + 365; d++) {
  const x = dealOfTheDay(d); worst = Math.max(worst, Math.abs(points(x.board, false) / points(x.board, true) - goal[(d + 3) % 7]));
  if (dealOfTheDay(d).board.join() !== x.board.join()) fail(d, 'not repeatable');
  if (!table[headline(x.piece, x.n).join('|')]) fail(d, 'deal headline');
  if (styleOfTheDay(d).palette === styleOfTheDay(d + 1).palette) fail(d, 'same palette two days running');
  const l = { board: x.board, moves: 24, paletteIndex: 3, flip: true, low: false, tiles: d % 2 === 1, name: 'Zoë <b>' };
  if (JSON.stringify(decodeDeal(encodeDeal(l))) !== JSON.stringify(l)) fail(d, 'link');
  if (!reply(x.board)) fail(d, 'no reply');
}
for (const h of ['', '#d=1.x', '#d=1.' + 'p'.repeat(32) + '.24.300.', '#d=1.ppppkppppppppppppppppppppppppkppp.24.300.%E0%A4%A']) if (decodeDeal(h)) fail('accepted bad link', h);
for (const t of 'pnbrq') for (let n = 1; n <= 15; n++) for (const palette of PALETTES) for (const tiles of [false, true]) if (compose(t, n, { palette, flip: false, low: true, tiles }).some((a) => /NaN|undefined/.test(a.d + a.fill + a.tf))) fail(t, n);
// Every look, piece, count and set draws whole, with one piece per count (Sixteen: sixteen places; Board: its squares too).
const SQUARES = (n) => (n < 4 ? 6 : n < 9 ? 12 : 20);
for (const t of 'pnbrq') for (let n = 1; n <= 15; n++) for (const palette of PALETTES) for (const look of LOOKS) for (const [flip, low] of [[false, false], [true, true]]) {
  const art = compose(t, n, { palette, flip, low, look }), want = { parade: n, sixteen: 16, bands: n + 1, board: SQUARES(n) + n }[look];
  if (art.some((a) => /NaN|undefined/.test(a.d + a.fill + a.tf))) fail(look, t, n, palette.name);
  if (want && art.length !== want) fail(look, t, n, 'shapes', art.length);
  if (look === 'sixteen' && art.filter((a) => a.fill !== palette.tone).length !== n) fail(look, t, n, palette.name, 'count');
}
// Contrast in every set: text, buttons, pieces on board squares (both sides), pieces on tiles and on the Board look's squares.
for (const P of PALETTES) {
  const low = (what, x, min) => { if (contrast(...x) < min - 0.005) fail(P.name, what, contrast(...x).toFixed(2)); };
  low('text', [P.ink, P.bg], 5.88); low('button', [P.on, P.btn], 4.5);
  for (const sq of [P.light, P.dark]) { low('opponent on square', [P.them, sq], 3.1); low('player on square', ['#ffffff', sq], 3.1); }
  const tiles = compose('p', 9, { palette: P, flip: false, low: false, look: 'tiles' });
  for (let i = 0; i < tiles.length; i += 2) low('piece on tile', [tiles[i].fill, tiles[i + 1].fill], 3.5);
  const board = compose('p', 12, { palette: P, flip: false, low: false, look: 'board' }).slice(0, 20), pieces = compose('p', 12, { palette: P, flip: false, low: false, look: 'board' }).slice(20);
  pieces.forEach((a, i) => low('piece on Board square', [a.fill, board[Math.floor(i / 5) * 5 + (i % 5)].fill], 3.1));
  low('Sixteen tone', [P.tone, P.bg], 1.4);
}
// Bands: no band edge falls just beside a straight upright edge of the large piece, where it would leave a thin strip.
// Board: a board wider than the poster runs off both sides evenly.
const uprights = (d) => { // the x of each straight vertical segment of a path, in its 200 x 200 box
  const t = d.match(/[A-Za-z]|-?\d*\.?\d+/g), out = [], n = () => +t[i++]; let i = 0, c = '', x = 0, y = 0, sx = 0, sy = 0;
  while (i < t.length) {
    if (/[A-Za-z]/.test(t[i])) c = t[i++];
    const [px, py] = [x, y];
    if (c === 'M') { x = n(); y = n(); sx = x; sy = y; c = 'L'; continue; }
    if (c === 'L') { x = n(); y = n(); } else if (c === 'l') { x += n(); y += n(); } else if (c === 'H') x = n(); else if (c === 'h') x += n();
    else if (c === 'V') y = n(); else if (c === 'v') y += n(); else if (c === 'C') { i += 4; x = n(); y = n(); } else if (c === 'A') { i += 5; x = n(); y = n(); }
    else if (c === 'a') { i += 5; x += n(); y += n(); } else if (/z/i.test(c)) { x = sx; y = sy; c = ''; }
    if ('LlHhVvZz'.includes(c || 'z') && px === x && py !== y) out.push(x);
  }
  return out;
};
const across = (a, x) => { const m = /translate\(390 0\) scale\(-1 1\)/.test(a.tf); return m ? 390 - x : x; };
let nearest = Infinity;
for (const t of 'pnbrq') for (let n = 1; n <= 15; n++) for (const flip of [false, true]) {
  const art = compose(t, n, { palette: PALETTES[0], flip, low: false, look: 'bands' }), big = art[n], [, tx, s] = /translate\(([\d.-]+) [\d.-]+\) scale\(([\d.]+)\)$/.exec(big.tf).map(Number);
  const edges = uprights(SHAPES[t]).map((x) => across(big, tx + x * s));
  for (const a of art.slice(1, n)) {
    const x = across(a, +/^M([\d.-]+) /.exec(a.d)[1]);
    for (const e of edges) { const gap = Math.abs(e - x); if (gap > 0.01) nearest = Math.min(nearest, gap); if (gap > 0.01 && gap <= 6) fail('bands', t, n, flip ? 'flipped' : '', 'edge', x, 'beside', e); }
  }
}
for (const t of 'pnbrq') for (let n = 1; n <= 15; n++) {
  const xs = compose(t, n, { palette: PALETTES[0], flip: false, low: false, look: 'board' }).filter((a) => a.d.startsWith('M')).map((a) => /^M([\d.-]+) /.exec(a.d)[1] * 1);
  const sq = n < 4 ? 130 : n < 9 ? 98 : 78, cols = n < 4 ? 3 : n < 9 ? 4 : 5;
  if (Math.min(...xs) + Math.max(...xs) + sq !== 390) fail('board', t, n, 'not centred', Math.min(...xs), Math.max(...xs) + sq, cols);
}
if (Object.keys(SHAPES).length !== 6) fail('shapes');
console.log(bad ? bad + ' problems' : 'All good: ' + puzzles.length + ' puzzles, ' + Object.keys(table).length + ' headlines, worst deal is ' + worst.toFixed(3) + ' off its target; the nearest band edge beside a straight edge of the piece is ' + nearest.toFixed(1) + ' px away');
process.exit(bad ? 1 : 0);
