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
const SQUARES = (n) => (n < 4 ? 6 + 3 : n < 9 ? 12 + 4 : 20 + 5); // with the part of a rank above them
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
  const board = compose('p', 12, { palette: P, flip: false, low: false, look: 'board' }).slice(0, 20), pieces = compose('p', 12, { palette: P, flip: false, low: false, look: 'board' }).slice(25);
  pieces.forEach((a, i) => low('piece on Board square', [a.fill, board[Math.floor(i / 5) * 5 + (i % 5)].fill], 3.1));
  low('Sixteen tone', [P.tone, P.bg], 1.4);
}
// Bands: no band edge falls just beside a straight upright edge of the large piece, outside it, where it would leave a
// thin strip. (One just inside, as at the queen's foot under her outer balls, leaves none.)
// Board: a board wider than the poster runs off both sides evenly.
const uprights = (d) => { // each straight vertical segment of a path, as [x, the y of its middle], in its 200 x 200 box
  const t = d.match(/[A-Za-z]|-?\d*\.?\d+/g), out = [], n = () => +t[i++]; let i = 0, c = '', x = 0, y = 0, sx = 0, sy = 0;
  while (i < t.length) {
    if (/[A-Za-z]/.test(t[i])) c = t[i++];
    const [px, py] = [x, y];
    if (c === 'M') { x = n(); y = n(); sx = x; sy = y; c = 'L'; continue; }
    if (c === 'L') { x = n(); y = n(); } else if (c === 'l') { x += n(); y += n(); } else if (c === 'H') x = n(); else if (c === 'h') x += n();
    else if (c === 'V') y = n(); else if (c === 'v') y += n(); else if (c === 'C') { i += 4; x = n(); y = n(); } else if (c === 'A') { i += 5; x = n(); y = n(); }
    else if (c === 'a') { i += 5; x += n(); y += n(); } else if (/z/i.test(c)) { x = sx; y = sy; c = ''; }
    if ('LlHhVvZz'.includes(c || 'z') && px === x && py !== y) out.push([x, (py + y) / 2]);
  }
  return out;
};
const outline = (d) => { // a path as closed polygons, its curves cut into short lines, in its 200 x 200 box
  const t = d.match(/[A-Za-z]|-?\d*\.?\d+/g), out = [], n = () => +t[i++]; let i = 0, c = '', x = 0, y = 0, p = null;
  const to = (X, Y) => { p.push([X, Y]); x = X; y = Y; };
  while (i < t.length) {
    if (/[A-Za-z]/.test(t[i])) c = t[i++];
    if (c === 'M') { x = n(); y = n(); p = [[x, y]]; out.push(p); c = 'L'; } else if (c === 'L') to(n(), n()); else if (c === 'H') to(n(), y); else if (c === 'V') to(x, n());
    else if (c === 'C') { const [a, b, e, f, g, h] = [n(), n(), n(), n(), n(), n()], [x1, y1] = [x, y]; for (let k = 1; k <= 64; k++) { const u = k / 64, v = 1 - u; to(v ** 3 * x1 + 3 * v * v * u * a + 3 * v * u * u * e + u ** 3 * g, v ** 3 * y1 + 3 * v * v * u * b + 3 * v * u * u * f + u ** 3 * h); } }
    else if (c === 'A' || c === 'a') { // circular arcs only, as the shapes use
      const r = n(); i += 2; const large = n(), sweep = n(); let X = n(), Y = n(); if (c === 'a') { X += x; Y += y; }
      const mx = (x - X) / 2, my = (y - Y) / 2, k = Math.sqrt(Math.max(0, (r * r) / (mx * mx + my * my) - 1)) * (large === sweep ? -1 : 1);
      const cx = (x + X) / 2 + k * my, cy = (y + Y) / 2 - k * mx, R = Math.hypot(x - cx, y - cy), a0 = Math.atan2(y - cy, x - cx); let da = Math.atan2(Y - cy, X - cx) - a0;
      if (sweep && da < 0) da += 2 * Math.PI; if (!sweep && da > 0) da -= 2 * Math.PI;
      for (let j = 1; j <= 64; j++) to(cx + R * Math.cos(a0 + (da * j) / 64), cy + R * Math.sin(a0 + (da * j) / 64));
    } else if (/z/i.test(c)) { x = p[0][0]; y = p[0][1]; c = ''; } else fail('outline: path command', c);
  }
  return out;
};
const inside = (polys, rule, y) => { // where the row y runs through the shape, as [from, to]
  const hits = [], out = []; let w = 0, from = 0;
  for (const p of polys) p.forEach((a, k) => { const b = p[(k + 1) % p.length]; if (a[1] <= y !== b[1] <= y) hits.push([a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]), b[1] > a[1] ? 1 : -1]); });
  hits.sort((a, b) => a[0] - b[0]);
  for (const [x, s] of hits) { const was = rule === 'evenodd' ? w % 2 : w; w += s; const is = rule === 'evenodd' ? w % 2 : w; if (!was && is) from = x; if (was && !is) out.push([from, x]); }
  return out;
};
const across = (a, x) => { const m = /translate\(390 0\) scale\(-1 1\)/.test(a.tf); return m ? 390 - x : x; };
let nearest = Infinity;
for (const t of 'pnbrq') for (let n = 1; n <= 15; n++) for (const flip of [false, true]) {
  const art = compose(t, n, { palette: PALETTES[0], flip, low: false, look: 'bands' }), big = art[n], [, tx, s] = /translate\(([\d.-]+) [\d.-]+\) scale\(([\d.]+)\)$/.exec(big.tf).map(Number);
  const polys = outline(SHAPES[t]);
  for (const a of art.slice(1, n)) {
    const raw = +/^M([\d.-]+) /.exec(a.d)[1], x = across(a, raw);
    for (const [ux, uy] of uprights(SHAPES[t])) {
      const e = across(big, tx + ux * s), gap = Math.abs(e - x), mid = ((raw - tx) / s + ux) / 2;
      if (gap <= 0.01 || inside(polys, big.rule, uy).some(([l, r]) => l < mid && mid < r)) continue;
      nearest = Math.min(nearest, gap);
      if (gap <= 6) fail('bands', t, n, flip ? 'flipped' : '', 'edge', x, 'beside', e);
    }
  }
}
// Bands: no band edge leaves a sliver beside a curve of the large piece either: a strip of band colour between the edge
// and the piece, under 4 px wide for 12 px or more of its height, that widens or narrows by less than 1 px in 4 as it
// goes, so it runs along the piece. (A wedge that opens faster reads as the piece's own shape.) Rows every 0.25 px.
// Flipped posters are mirror images, so the unflipped ones stand for them. WEDGE: the one the owner accepted (25 Dec),
// 2 px wide where the knight's back arc meets the straight edge the band edge moves onto.
const THIN = 4, TALL = 12, WEDGE = { n: 178 };
let slivers = 0;
for (const t of 'pnbrq') {
  const polys = outline(SHAPES[t]), first = compose(t, 1, { palette: PALETTES[0], flip: false, low: false, look: 'bands' })[1];
  const [, tx, ty, s] = /translate\(([\d.-]+) ([\d.-]+)\) scale\(([\d.]+)\)$/.exec(first.tf).map(Number), rows = [];
  for (let y = ty + 0.125; y < 640; y += 0.25) rows.push(inside(polys, first.rule, (y - ty) / s).map(([l, r]) => [tx + l * s, tx + r * s]));
  for (let n = 2; n <= 15; n++) {
    const art = compose(t, n, { palette: PALETTES[0], flip: false, low: false, look: 'bands' }), edges = art.slice(1, n).map((a) => +/^M([\d.-]+) /.exec(a.d)[1]);
    for (const e of edges) for (const side of [-1, 1]) {
      if (WEDGE[t] !== undefined && Math.abs(e - (tx + WEDGE[t] * s)) < 0.01) continue;
      let run = [];
      const end = () => {
        if (run.length * 0.25 >= TALL && Math.max(...run) - Math.min(...run) < (run.length * 0.25) / 4) { slivers++; fail('bands', t, n, 'sliver', Math.max(...run).toFixed(1), 'px wide beside the edge at', e, side < 0 ? 'on its left' : 'on its right', run.length * 0.25, 'px tall'); }
        run = [];
      };
      for (const iv of rows) {
        // the piece's nearest side across the strip, with no other band edge between
        const near = side > 0 ? Math.min(...iv.map(([l]) => l).filter((l) => l > e)) : Math.max(...iv.map(([, r]) => r).filter((r) => r < e));
        const w = Math.abs(near - e), thin = !iv.some(([l, r]) => l <= e && e <= r) && w > 0.25 && w <= THIN && !edges.some((f) => (f - e) * side > 0 && (f - near) * side < 0);
        if (thin) run.push(w); else end();
      }
      end();
    }
  }
}
for (const t of 'pnbrq') for (let n = 1; n <= 15; n++) {
  const xs = compose(t, n, { palette: PALETTES[0], flip: false, low: false, look: 'board' }).filter((a) => a.d.startsWith('M')).map((a) => /^M([\d.-]+) /.exec(a.d)[1] * 1);
  const sq = n < 4 ? 130 : n < 9 ? 98 : 78, cols = n < 4 ? 3 : n < 9 ? 4 : 5;
  if (Math.min(...xs) + Math.max(...xs) + sq !== 390) fail('board', t, n, 'not centred', Math.min(...xs), Math.max(...xs) + sq, cols);
}
// Bands: every colour at least 1.6:1 from the background, 2:1 where lighter than it, and none beside one too like it
// (under 1.5:1 and under 60 apart in CIE76), the last band beside the first included where they meet.
const lum = (h) => [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const labOf = (h) => {
  const [r, g, b] = lum(h), f = (v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
  const X = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), Y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), Z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
};
const alike = (a, b) => { const p = labOf(a), q = labOf(b); return contrast(a, b) < 1.5 && Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 60; };
const lighter = (a, b) => contrast(a, '#000000') > contrast(b, '#000000');
for (const P of PALETTES) {
  const cols = [...new Set(compose('p', 15, { palette: P, flip: false, low: false, look: 'bands' }).slice(0, 15).map((a) => a.fill))];
  // A set without two such colours (Maroon, Plum) falls back to its two that stand out most, as before.
  const two = [...new Set([...P.inks, P.them, P.ink])].sort((a, b) => contrast(b, P.bg) - contrast(a, P.bg)).slice(0, 2);
  if (cols.length === 2 && cols.every((c) => two.includes(c))) continue;
  for (const c of cols) if (contrast(c, P.bg) < (lighter(c, P.bg) ? 2 : 1.6)) fail('bands', P.name, c, 'too near the background', contrast(c, P.bg).toFixed(2));
  cols.forEach((c, i) => { const d = cols[(i + 1) % cols.length]; if (cols.length > 1 && alike(c, d)) fail('bands', P.name, c, 'beside', d); });
}
const bandsOf = (name) => compose('p', 6, { palette: PALETTES.find((P) => P.name === name), flip: false, low: false, look: 'bands' }).slice(0, 6).map((a) => a.fill);
for (const name of ['Lilac', 'Sky', 'Pink', 'Vermilion']) if (bandsOf(name).includes('#ffffff')) fail('bands', name, 'white is too near the background');
if (bandsOf('Green').includes('#e3ff8f')) fail('bands', 'Green', 'pale lime beside white');
// Parade: seven and eight stand in three rows, 3-2-2 and 3-3-2, the fullest at the front, at the size of nine.
const feet = (art) => art.map((a) => /translate\(([\d.-]+) ([\d.-]+)\) scale\(([\d.]+)\)$/.exec(a.tf).slice(1).map(Number)).map(([x, y, s]) => ({ x, foot: Math.round(y + 200 * s), s }));
for (const t of 'pnbrq') for (const palette of [PALETTES[0], PALETTES[11]]) {
  const nine = feet(compose(t, 9, { palette, flip: false, low: false, look: 'parade' }))[0].s;
  for (const [n, want] of [[7, '3,2,2'], [8, '3,3,2']]) {
    const f = feet(compose(t, n, { palette, flip: false, low: false, look: 'parade' })), ys = [...new Set(f.map((a) => a.foot))].sort((a, b) => b - a);
    const rows = ys.map((y) => f.filter((a) => a.foot === y).length).join();
    if (rows !== want) fail('parade', t, n, 'rows', rows);
    if (f.some((a) => a.s !== nine)) fail('parade', t, n, 'not the size of nine');
  }
}
// Board: the board fills its box from 280 to 640 (72 to 432 with the headline low), with part of a rank above the full
// ones (100 px for 1 to 3 pieces, 66 for 4 to 8, 48 from 9), in the checker pattern and with no piece on it.
for (const t of 'pnbrq') for (let n = 1; n <= 15; n++) for (const low of [false, true]) {
  const art = compose(t, n, { palette: PALETTES[5], flip: false, low, look: 'board' }), dy = low ? -208 : 0, sq = n < 4 ? 130 : n < 9 ? 98 : 78, cols = n < 4 ? 3 : n < 9 ? 4 : 5;
  const blocks = art.filter((a) => a.tf.endsWith('translate(0 0)')).map((a) => { const [x, y, w, h] = /^M([\d.-]+) ([\d.-]+)h([\d.-]+)v([\d.-]+)/.exec(a.d).slice(1).map(Number); return { x, y: y + dy, h, fill: a.fill }; });
  const top = Math.min(...blocks.map((b) => b.y)), bottom = Math.max(...blocks.map((b) => b.y + b.h)), part = blocks.filter((b) => b.y === top);
  if (top !== 280 + dy || bottom !== 640 + dy) fail('board', t, n, low ? 'low' : '', 'spans', top, bottom);
  const want = { 130: 100, 98: 66, 78: 48 }[sq];
  if (part.length !== cols || part.some((b) => Math.abs(b.h - want) > 0.61)) fail('board', t, n, 'part rank', part.length, part.map((b) => b.h).join());
  const below = blocks.filter((b) => b.y === top + want);
  part.forEach((b, i) => { const under = below.find((u) => u.x === b.x); if (!under || under.fill === b.fill) fail('board', t, n, 'part rank breaks the pattern', i); });
  for (const p of feet(art.slice(blocks.length))) if (p.foot + dy - sq * 0.84 < top + want - 0.5) fail('board', t, n, 'a piece stands in the part rank');
}
if (Object.keys(SHAPES).length !== 6) fail('shapes');
console.log(bad ? bad + ' problems' : 'All good: ' + puzzles.length + ' puzzles, ' + Object.keys(table).length + ' headlines, worst deal is ' + worst.toFixed(3) + ' off its target; the nearest band edge beside a straight edge of the piece is ' + nearest.toFixed(1) + ' px away, and none leaves a sliver');
process.exit(bad ? 1 : 0);
