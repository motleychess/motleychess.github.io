// node tools/check.mjs  -> proves the shipped data is sound. Run it in CI.
import fs from 'node:fs';
import { parse, mateInTwo, matesNow, inCheck, points, reply } from '../src/chess.js';
import { SHAPES, PALETTES, compose, headline, dealOfTheDay, styleOfTheDay, dayNumber } from '../src/poster.js';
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
if (Object.keys(SHAPES).length !== 6) fail('shapes');
console.log(bad ? bad + ' problems' : 'All good: ' + puzzles.length + ' puzzles, ' + Object.keys(table).length + ' headlines, worst deal is ' + worst.toFixed(3) + ' off its target');
process.exit(bad ? 1 : 0);
