// Motley poster system. No dependencies. Works in browsers and Node.
// Piece letters: p n b r q k. Coordinates are CSS px on a 390-wide poster.

// Each silhouette lives in a 200 x 200 box, base on y = 200. Never stretch: scale x and y together.
export const SHAPES = {
    p: 'M100 6a42 42 0 0 1 24 76.500H140V98H124C126 142 144 168 166 182V200H34V182C56 168 74 142 76 98H60V82.500H76A42 42 0 0 1 100 6Z',
    r: 'M34 14H72V42H84V14H116V42H128V14H166V84L142 104V156L170 200H30L58 156V104L34 84z',
    b: 'M100 4L126 36L98 73L111 83L140 53L150 68C160 92 154 112 138 126H152V141H130C132 164 148 177 166 184V200H34V184C52 177 68 164 70 141H48V126H62C46 112 40 92 50 68Z',
    n: 'M44 200C44 152 98 142 102 100L62 124L28 98L62 46L94 30L104 2L134 30A92 92 0 0 1 178 112V200z',
    q: 'M57 92L42 48L58 74L70 32L86 60L100 16L114 60L130 32L142 74L158 48L143 92H150V109H129C131 148 147 169 168 184V200H32V184C53 169 69 148 71 109H50V92H57ZM33 46a9 9 0 1 1 18 0a9 9 0 1 1 -18 0ZM59 30a11 11 0 1 1 22 0a11 11 0 1 1 -22 0ZM86 16a14 14 0 1 1 28 0a14 14 0 1 1 -28 0ZM119 30a11 11 0 1 1 22 0a11 11 0 1 1 -22 0ZM149 46a9 9 0 1 1 18 0a9 9 0 1 1 -18 0Z',
    k: 'M89 0H111V16H127V36H111V50C138 46 158 58 154 74C151 84 143 88 139 92H150V109H129C131 148 147 169 168 184V200H32V184C53 169 69 148 71 109H50V92H61C57 88 49 84 46 74C42 58 62 46 89 50V36H73V16H89Z'
  };

// inks[0] is the front piece; inks[1] and inks[2] are the stripes. light/dark are board squares.
// ink is text on bg. them is the opponent's pieces. on is text on btn.
export const PALETTES = [
    { name: 'Cobalt', bg: '#2f3ce0', ink: '#ffffff', inks: ['#0e1145', '#ffc53d', '#ffffff'], them: '#0e1145', light: '#5f6dff', dark: '#4351f0', btn: '#ffc53d', on: '#0e1145' },
    { name: 'Yellow', bg: '#ffc53d', ink: '#0e1145', inks: ['#e2431f', '#0e1145', '#ffffff'], them: '#0e1145', light: '#5f6dff', dark: '#4351f0', btn: '#0e1145', on: '#ffc53d' },
    { name: 'Violet', bg: '#6a2fd0', ink: '#ffffff', inks: ['#1b0840', '#ff9ede', '#ffffff'], them: '#1b0840', light: '#9060e6', dark: '#8250dc', btn: '#ff9ede', on: '#1b0840' },
    { name: 'Vermilion', bg: '#ff5a36', ink: '#2a0a12', inks: ['#2a0a12', '#ffd3de', '#ffffff'], them: '#2a0a12', light: '#e2431f', dark: '#cf3816', btn: '#2a0a12', on: '#ffd3de' },
    { name: 'Green', bg: '#0b6b43', ink: '#e3ff8f', inks: ['#06281a', '#d6f56b', '#ffffff'], them: '#06281a', light: '#2b8c61', dark: '#248058', btn: '#d6f56b', on: '#06281a' },
    { name: 'Black', bg: '#111114', ink: '#ffffff', inks: ['#ff5a36', '#ffffff', '#ffc53d'], them: '#111114', light: '#e2431f', dark: '#cf3816', btn: '#ff5a36', on: '#111114' },
    { name: 'Pink', bg: '#f7a8c4', ink: '#3d0616', inks: ['#b3123a', '#ffffff', '#3d0616'], them: '#3d0616', light: '#d8486f', dark: '#c93a62', btn: '#3d0616', on: '#ffd9e6' },
    { name: 'Sky', bg: '#8fd3ff', ink: '#0b1d4d', inks: ['#0b1d4d', '#ffffff', '#ff5a36'], them: '#0b1d4d', light: '#3f83c9', dark: '#3272b6', btn: '#0b1d4d', on: '#ffffff' },
    { name: 'Paper', bg: '#f3f3ee', ink: '#141414', inks: ['#e2231a', '#141414', '#f7b500'], them: '#141414', light: '#7a7a76', dark: '#686864', btn: '#141414', on: '#ffffff' }
  ];

export const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen'];
export const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
export const headline = (piece, n) => [WORDS[n], NAMES[piece] + (n > 1 ? 's' : '')];

// Local calendar date -> whole-day number. 22 Dec 2026 = 20809.
export const dayNumber = (d = new Date()) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5;

const light = (h) => [1, 3, 5].reduce((s, i, j) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return s + (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][j]; }, 0);
const contrast = (a, b) => { const x = light(a), y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
// The piece on a tile of colour k: the set's darkest ink, or its next one on the darkest tile. Where that is hard to see,
// as in Black and Pink, the ink or opponent colour that stands out most.
function pair(I, k) {
  const S = I.inks, on = S[k], dark = S.reduce((a, z) => light(z) < light(a) ? z : a), c = on !== dark ? dark : S.find((x) => x !== dark);
  return contrast(c, on) >= 3.5 ? c : [...S, I.them].reduce((a, z) => contrast(z, on) > contrast(a, on) ? z : a);
}

// Tiles: equal ones, each with one piece, every other piece upside down like playing cards. Rows fill from the bottom;
// places left over are empty, at the top left. EDGES: the left and right end of each
// silhouette, with its foot in the middle, so that two pieces standing foot to foot meet exactly. The knight's back is
// nearer its foot than its nose, so its right end is given as far out as the nose.
const EDGES = { p: [34, 166], b: [34, 166], q: [32, 168], r: [30, 170], n: [28, 194] };
const gridOf = (n) => n < 2 ? [1, 1] : n < 3 ? [1, 2] : n < 5 ? [2, 2] : n < 7 ? [3, 2] : n < 10 ? [3, 3] : n < 13 ? [4, 3] : [5, 3];

// Art for n pieces of type t, before flipping or moving. Returned back to front.
function draw(t, n, I) {
  const d = SHAPES[t], S = I.inks, out = [], rule = t === 'b' || t === 'n' ? 'evenodd' : 'nonzero';
  const put = (x, y, z, fill, path) => out.push({ d: path || d, rule, fill, tf: 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') scale(' + (z / 200).toFixed(3) + ')' });
  if (t === 'n') {
    // The colours repeat every three knights. From 7 up, only a step of 16.55 to 24.8 joins necks and chins without notches.
    const step = n > 6 ? Math.max(16.55, Math.min(24.8, 198.5 / (n - 1))) : n > 1 ? Math.min(60, 198.5 / (n - 1)) : 0;
    // The nose keeps the 18 px margin; from three knights up the front one's back runs off the side.
    const nose = Math.max(18, (390 - 276 - step * (n - 1)) / 2);
    for (let i = 0; i < n; i++) put(nose - 51.5 + i * step, 272 + i * step * 0.2, 368, S[(n - 1 - i) % 3], i < n - 1 ? d.slice(0, d.indexOf('z') + 1) : d);
  }
  // Whole and centred. room: what the 354 px between the margins leave beside one foot.
  const march = (y, z, room, front, fill, back) => {
    const step = n > 1 ? Math.min(52, room / (n - 1)) : 0, x0 = 195 - z / 2 - step * (n - 1) / 2;
    for (let i = 0; i < n; i++) put(x0 + i * step, y, z, i === n - 1 ? front : fill(n - 2 - i), i < n - 1 ? back : d);
    return x0 + step * (n - 1);
  };
  if (t === 'b') {
    const x = march(64, 368, 111, S[0], (i) => S[1 + i % 2]);
    put(x, 64, 368, I.bg, 'M127 34L98 73L111 83L142 52z');
  }
  if (t === 'p') march(64, 368, 111, S[0], (i) => S[1 + i % 2]);
  if (t === 'q') march(272, 368, 104, S[0], (i) => S[1 + i % 2], d.replace('L158 48L143 92', 'L143 92').replace('M149 46a9 9 0 1 1 18 0a9 9 0 1 1 -18 0Z', ''));
  return out;
}

// Tiles from the bottom row up, left to right: a tile, then its piece. The grid is 360 high, from 280 to 640, which
// leaves 14 below a headline with a descender, as above a low one.
function drawTiles(t, n, I) {
  const [C, R] = gridOf(n), w = 390 / C, h = 360 / R, [a, b] = EDGES[t], z = Math.min(h * 0.92, w * 160 / (b - a)), out = [], rule = t === 'b' ? 'evenodd' : 'nonzero';
  for (let r = R - 1; r >= 0; r--) for (let c = 0; c < C; c++) {
    if (r * C + c < C * R - n) continue;
    const k = (r + c) % 3, x = c * w, y = 280 + r * h, turned = (R - 1 - r + c) % 2, off = (a + b) / 400 * z, cx = x + w / 2;
    out.push({ d: 'M' + x + ' ' + y + 'h' + (w + 0.6) + 'v' + (h + 0.6) + 'h' + -(w + 0.6) + 'z', rule: 'nonzero', fill: I.inks[k], tf: 'translate(0 0)' });
    out.push({ d: SHAPES[t], rule, fill: pair(I, k), tf: 'translate(' + (turned ? cx + off : cx - off).toFixed(2) + ' ' + (turned ? y + z : y + h - z).toFixed(2) + ') ' + (turned ? 'rotate(180) ' : '') + 'scale(' + (z / 200).toFixed(4) + ')' });
  }
  return out;
}

export const isTiled = (piece, style) => piece === 'r' || !!style.tiles;

// style = { palette, flip, low, tiles }. low = headline under the art. tiles = tiles instead of stripes; rooks always have them. Returns [{ d, fill, rule, tf }] for <path>.
export function compose(piece, n, style) {
  const tiled = isTiled(piece, style), nativeLow = !tiled && (piece === 'b' || piece === 'p');
  const shift = style.low === nativeLow ? 0 : style.low ? -208 : 208;
  const pre = (style.flip ? 'translate(390 0) scale(-1 1) ' : '') + 'translate(0 ' + shift + ') ';
  const out = (tiled ? drawTiles : draw)(piece, n, style.palette).map((a) => ({ ...a, tf: pre + a.tf }));
  if (piece === 'n' && !tiled) out.push({ d: 'M-4 640H394V900H-4z', rule: 'nonzero', fill: style.palette.bg, tf: pre });
  return out;
}

// Same seed, same numbers, on every device. Never use Math.random for anything shared.
export function rng(seed) { let a = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// The look of a given day.
export function styleOfTheDay(day) {
  const r = rng(day * 31 + 7);
  return { palette: PALETTES[(day * 4) % PALETTES.length], flip: r() < 0.5, low: r() < 0.5, tiles: r() < 1 / 3 };
}

function week(w) {
  const r = rng(w * 977 + 5), a = ['n', 'b', 'p', 'r', 'q'];
  for (let i = 4; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function featuredPiece(day) {
  const w = Math.floor((day + 3) / 7), wd = (day + 3) % 7, a = week(w);
  if (wd < 5) return a[wd];
  const sat = ['n', 'r', 'b'].find((x) => x !== a[4]), sun = ['p', 'b', 'n'].find((x) => x !== sat && x !== week(w + 1)[0]);
  return wd === 5 ? sat : sun;
}

// The shared unfair deal for a day (Beat my deal opens on it). board: 64 entries, a8 first, null = empty, capitals = player.
export function dealOfTheDay(day) {
  const r = rng(day), star = featuredPiece(day), wd = (day + 3) % 7, goal = [0.7, 0.8, 0.9, 1, 1.15, 1.35, 1.6][wd], V = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }, W = { p: 0.5, n: 1, b: 1, r: 1.1, q: 1.6 };
  const pick = (bag) => bag[Math.floor(r() * bag.length)], sum = (a) => a.reduce((s, p) => s + V[p], 0);
  const floor = { n: 4, b: 4, p: 8, r: 3, q: 3 }[star], ceil = { n: 9, b: 9, p: 12, r: 8, q: 4 }[star];
  let best = null, off = 1e9;
  for (let i = 0; i < 1500 && off > 0.04; i++) {
    const hot = 0.2 + r() * 0.45, rich = r(), mine = Array.from({ length: 16 }, () => r() < hot ? star : pick('ppppnnbbrrq')), them = Array.from({ length: 16 }, () => r() < rich ? pick('nbrrq') : pick('ppppnb'));
    mine[12] = 'k'; them[4] = 'k';
    const c = {}; mine.forEach((p) => { if (W[p]) c[p] = (c[p] || 0) + 1; });
    if (!(c[star] >= floor && c[star] <= ceil) || Object.keys(c).some((k) => k !== star && c[k] * W[k] >= c[star] * W[star])) continue;
    const d = Math.abs(sum(them) / sum(mine) - goal);
    if (d < off) { off = d; best = { b: them.concat(Array(32).fill(null), mine.map((p) => p.toUpperCase())), n: c[star] }; }
  }
  return { board: best.b, piece: star, n: best.n, style: styleOfTheDay(day) };
}

// A complete poster as an SVG string (390 x 700), for sharing and for the wall. Needs Anton and the headline table.
export function posterSVG({ piece, n, style, lines, table, foot = '' }) {
  const [a, b] = lines, [s, x1, y1, x2, y2] = table[a + '|' + b], P = style.palette, esc = (t) => t.replace(/[&<>"]/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const art = compose(piece, n, style).map((p) => `<path d="${p.d}" fill="${p.fill}" fill-rule="${p.rule}" transform="${p.tf}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 390 700" role="img" aria-label="${esc(a + ' ' + b)}"><rect width="390" height="700" fill="${P.bg}"/>${art}<g transform="translate(0 ${style.low ? 446 : 54})" fill="${P.ink}" font-family="Anton, Impact, sans-serif" font-weight="400" font-size="${s}"><text x="${x1}" y="${y1}">${esc(a)}</text><text x="${x2}" y="${y2}">${esc(b)}</text></g><text x="20" y="686" fill="${P.ink}" font-family="'Archivo Variable', Archivo, sans-serif" font-weight="600" font-size="17">${esc(foot)}</text></svg>`;
}
