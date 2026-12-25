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
    { name: 'Cobalt', bg: '#2f3ce0', ink: '#ffffff', inks: ['#0e1145', '#ffc53d', '#ffffff'], them: '#0e1145', light: '#5f6dff', dark: '#4351f0', btn: '#ffc53d', on: '#0e1145', tone: '#545ee5' },
    { name: 'Yellow', bg: '#ffc53d', ink: '#0e1145', inks: ['#e2431f', '#0e1145', '#ffffff'], them: '#0e1145', light: '#5f6dff', dark: '#4351f0', btn: '#0e1145', on: '#ffc53d', tone: '#d3a43e' },
    { name: 'Violet', bg: '#6a2fd0', ink: '#ffffff', inks: ['#1b0840', '#ff9ede', '#ffffff'], them: '#1b0840', light: '#9060e6', dark: '#8250dc', btn: '#ff9ede', on: '#1b0840', tone: '#8454d8' },
    { name: 'Vermilion', bg: '#ff5a36', ink: '#2a0a12', inks: ['#2a0a12', '#ffd3de', '#ffffff'], them: '#2a0a12', light: '#e2431f', dark: '#cf3816', btn: '#2a0a12', on: '#ffd3de', tone: '#d0482e', squares: ['#ffd3de', '#cf3816'] },
    { name: 'Green', bg: '#0b6b43', ink: '#e3ff8f', inks: ['#06281a', '#d6f56b', '#ffffff'], them: '#06281a', light: '#2b8c61', dark: '#248058', btn: '#d6f56b', on: '#06281a', tone: '#328651' },
    { name: 'Black', bg: '#111114', ink: '#ffffff', inks: ['#ff5a36', '#ffffff', '#ffc53d'], them: '#111114', light: '#e2431f', dark: '#cf3816', btn: '#ff5a36', on: '#111114', tone: '#313133' },
    { name: 'Pink', bg: '#f7a8c4', ink: '#3d0616', inks: ['#b3123a', '#ffffff', '#3d0616'], them: '#3d0616', light: '#d8486f', dark: '#c93a62', btn: '#3d0616', on: '#ffd9e6', tone: '#d388a2' },
    { name: 'Sky', bg: '#8fd3ff', ink: '#0b1d4d', inks: ['#0b1d4d', '#ffffff', '#ff5a36'], them: '#0b1d4d', light: '#3f83c9', dark: '#3272b6', btn: '#0b1d4d', on: '#ffffff', tone: '#75afdc' },
    { name: 'Paper', bg: '#f3f3ee', ink: '#141414', inks: ['#e2231a', '#141414', '#f7b500'], them: '#141414', light: '#7a7a76', dark: '#686864', btn: '#141414', on: '#ffffff', tone: '#ccccc8', squares: ['#c4c4be', '#686864'] },
    { name: 'Lilac', bg: '#c7b5ff', ink: '#24104f', inks: ['#24104f', '#ffffff', '#ff5a36'], them: '#24104f', light: '#8f78e0', dark: '#806ad4', btn: '#24104f', on: '#ffffff', tone: '#a794dc' },
    { name: 'Mint', bg: '#9fe3c3', ink: '#0c3326', inks: ['#0c3326', '#ffffff', '#2f3ce0'], them: '#0c3326', light: '#419473', dark: '#368767', btn: '#0c3326', on: '#9fe3c3', tone: '#80bea2' },
    { name: 'Maroon', bg: '#6e1023', ink: '#ffd3de', inks: ['#ffd3de', '#2a0510', '#ff9ede'], them: '#2a0510', light: '#cc5c74', dark: '#bd4d66', btn: '#ff9ede', on: '#2a0510', tone: '#873143' },
    { name: 'Peach', bg: '#ffc2a8', ink: '#3b1208', inks: ['#3b1208', '#ffffff', '#e2431f'], them: '#3b1208', light: '#c36f52', dark: '#b76146', btn: '#3b1208', on: '#ffc2a8', tone: '#d9a089' },
    { name: 'Lemon', bg: '#f4ec5a', ink: '#1d2a12', inks: ['#1d2a12', '#ffffff', '#2f9e5a'], them: '#1d2a12', light: '#8e8820', dark: '#827b1a', btn: '#1d2a12', on: '#f4ec5a', tone: '#cac64c' },
    { name: 'Ice', bg: '#c8d9ea', ink: '#0f1b2d', inks: ['#0f1b2d', '#e2231a', '#ffffff'], them: '#0f1b2d', light: '#6988ab', dark: '#607c9b', btn: '#0f1b2d', on: '#ffffff', tone: '#a5b5c7' },
    { name: 'Olive', bg: '#555f1c', ink: '#f4f1c9', inks: ['#1f2408', '#f4f1c9', '#ff8a1f'], them: '#1f2408', light: '#8a9640', dark: '#7c8836', btn: '#f4f1c9', on: '#1f2408', tone: '#707839' },
    { name: 'Rust', bg: '#a03d19', ink: '#fff1e0', inks: ['#3a1206', '#fff1e0', '#ffc53d'], them: '#3a1206', light: '#d66a40', dark: '#c95e36', btn: '#fff1e0', on: '#3a1206', tone: '#b25f3e' },
    { name: 'Plum', bg: '#4a1a5c', ink: '#ffd84d', inks: ['#ffd84d', '#1c0624', '#ff9ede'], them: '#1c0624', light: '#a86cc0', dark: '#975cae', btn: '#ffd84d', on: '#1c0624', tone: '#67395a' },
    { name: 'Hero', bg: '#b3161f', ink: '#ffffff', inks: ['#0d1b5e', '#ffc72c', '#ffffff'], them: '#0d1b5e', light: '#d17379', dark: '#cb6167', btn: '#ffc72c', on: '#0d1b5e', tone: '#c44c53' },
    { name: 'Gamma', bg: '#7fd13b', ink: '#22093f', inks: ['#22093f', '#ffffff', '#7b3fe4'], them: '#22093f', light: '#619f2d', dark: '#589029', btn: '#22093f', on: '#7fd13b', tone: '#6dab3c' },
    { name: 'Villain', bg: '#55207f', ink: '#b8f53c', inks: ['#b8f53c', '#1c0730', '#ff8a1f'], them: '#1c0730', light: '#a284b9', dark: '#9675b0', btn: '#b8f53c', on: '#1c0730', tone: '#684872' },
    { name: 'Armour', bg: '#8a1016', ink: '#ffcc4d', inks: ['#ffcc4d', '#2a0406', '#ff7a45'], them: '#2a0406', light: '#c07e81', dark: '#b86d71', btn: '#ffcc4d', on: '#2a0406', tone: '#a43922' },
    { name: 'Blockbuster', bg: '#08626a', ink: '#fff1e2', inks: ['#03252a', '#ff8a3d', '#fff1e2'], them: '#03252a', light: '#5e999e', dark: '#4b8c92', btn: '#ff8a3d', on: '#03252a', tone: '#347c80' },
    { name: 'Neon', bg: '#140a26', ink: '#ff4fae', inks: ['#ff4fae', '#2ee6ff', '#ffffff'], them: '#140a26', light: '#d0429f', dark: '#b93690', btn: '#2ee6ff', on: '#140a26', tone: '#511c49' },
    { name: 'Noir', bg: '#e8e4dc', ink: '#121212', inks: ['#121212', '#c8102e', '#ffffff'], them: '#121212', light: '#908d88', dark: '#82807b', btn: '#121212', on: '#e8e4dc', tone: '#c1beb8' }
  ];

export const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen'];
export const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
export const headline = (piece, n) => [WORDS[n], NAMES[piece] + (n > 1 ? 's' : '')];

// Local calendar date -> whole-day number. 22 Dec 2026 = 20809.
export const dayNumber = (d = new Date()) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5;

const light = (h) => [1, 3, 5].reduce((s, i, j) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return s + (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][j]; }, 0);
export const contrast = (a, b) => { const x = light(a), y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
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

// The four looks beside stripes and tiles. Each fills the same art area as tiles, 280 to 640, and the pieces of each
// keep their own shape: one size for all of them on a poster, never stretched. Sizes, feet and edges fall on whole
// pixels; where shapes touch, the one behind reaches 0.6 under the next, as tiles do, so no line shows between them.
// BOX: the left and right end of each silhouette, its middle being the middle of what is seen.
const BOX = { p: [34, 166], b: [34, 166], q: [32, 168], r: [30, 170], n: [28, 178] };
const YOU = '#ffffff'; // the player's pieces, in every set
const ruleOf = (t) => (t === 'b' || t === 'n' ? 'evenodd' : 'nonzero');
// One piece, z high, its left end at x and its foot on y.
const stand = (t, x, y, z, fill) => ({ d: SHAPES[t], rule: ruleOf(t), fill, tf: 'translate(' + (x - BOX[t][0] * z / 200).toFixed(2) + ' ' + (y - z) + ') scale(' + (z / 200).toFixed(4) + ')' });
// A block of colour. It reaches 0.6 to the right, under the next one, but never below the line the art stands on.
const block = (x, y, w, h, fill) => { const W = w + 0.6, H = y + h < 640 ? h + 0.6 : h; return { d: 'M' + x + ' ' + y + 'h' + W + 'v' + H + 'h' + -W + 'z', rule: 'nonzero', fill, tf: 'translate(0 0)' }; };
// The set's colours that stand clear of its background, by at least `min`, the inks first. Never fewer than two.
function clear(I, min) {
  const all = [...new Set([...I.inks, I.them, I.ink])], out = all.filter((c) => contrast(c, I.bg) >= min);
  return out.length > 1 ? out : all.sort((a, b) => contrast(b, I.bg) - contrast(a, I.bg)).slice(0, 2);
}
// CIE L*a*b* of a colour, to tell two colours of the same lightness apart.
function lab(h) {
  const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const f = (v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116), X = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), Y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), Z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
}
// Two colours too alike to stand side by side as bands: under 1.5:1 and under 60 apart in CIE76.
const tooClose = (a, b) => { const p = lab(a), q = lab(b); return contrast(a, b) < 1.5 && Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 60; };
// The colours of Bands: those at least 1.6:1 from the background, or 2:1 where lighter than it, the inks first. One too
// close to the colour before it is left out, as is the last when it is too close to the first. Never fewer than two.
function bandColours(I) {
  const all = [...new Set([...I.inks, I.them, I.ink])], kept = [];
  for (const c of all) if (contrast(c, I.bg) >= (light(c) > light(I.bg) ? 2 : 1.6) && (!kept.length || !tooClose(kept[kept.length - 1], c))) kept.push(c);
  while (kept.length > 2 && tooClose(kept[kept.length - 1], kept[0])) kept.pop();
  return kept.length > 1 ? kept : all.sort((a, b) => contrast(b, I.bg) - contrast(a, I.bg)).slice(0, 2);
}

// Parade: the pieces side by side in rows, apart, in the set's inks. Every way of making 1 to 5 even rows is tried
// (the fuller ones at the front) and the one with the largest pieces is kept. Seven and eight stand in three rows at the
// size of nine, so they are not larger than nine. Each row is centred between the margins.
function parade(t, n, I) {
  const w = (BOX[t][1] - BOX[t][0]) / 200, C = clear(I, 1.6), out = [];
  let best = null;
  for (let R = 1; R <= Math.min(5, n); R++) {
    const rows = Array.from({ length: R }, (_, r) => Math.floor(n / R) + (r < n % R ? 1 : 0)), M = rows[0];
    const z = Math.min(360, Math.floor(Math.min(360 / (R + 0.08 * (R - 1)), 354 / (M * w + 0.08 * (M - 1)))));
    if (!best || z > best.z) best = { rows, z };
  }
  if (n === 7 || n === 8) best = { rows: n === 7 ? [3, 2, 2] : [3, 3, 2], z: Math.min(360, Math.floor(Math.min(360 / 3.16, 354 / (3 * w + 0.16)))) };
  const { rows, z } = best, gap = Math.round(z * 0.08), wide = Math.round(w * z);
  rows.forEach((k, r) => {
    const x0 = Math.round(195 - (k * wide + (k - 1) * gap) / 2);
    for (let c = 0; c < k; c++) out.push(stand(t, x0 + c * (wide + gap), 640 - r * (z + gap), z, C[(r + c) % C.length]));
  });
  return out;
}

// Sixteen: an army's sixteen places, four ranks of four, filled from the front rank. The pieces held are in the set's
// inks, the rest in its tone, a quiet shade of the background.
function sixteen(t, n, I) {
  const z = 84, gap = 8, wide = Math.round((BOX[t][1] - BOX[t][0]) / 200 * z), step = (354 - wide) / 3, C = clear(I, 2.2), out = [];
  for (let k = 0; k < 16; k++) {
    const r = Math.floor(k / 4), c = k % 4;
    out.push(stand(t, Math.round(18 + c * step), 640 - r * (z + gap), z, k < n ? C[(r + c) % Math.min(2, C.length)] : I.tone));
  }
  return out;
}

// Bands: one band of colour for each piece, side by side across the poster, and one large piece cut out of them in the
// background colour, standing on their foot. Its head stays at least 52 px below their top, so every band can be counted.
// A band's edge that falls just beside a straight upright edge of the piece would leave a thin strip of colour along it,
// so it moves onto that edge. STRAIGHT: the x of every such edge, in the piece's 200 x 200 box, and of the top of each
// neck, where its curve stands upright (pawn, bishop, queen). [near, onto]: an edge near the first moves onto the
// second, as the queen's outer balls stand 1 inside the sides of her foot, and an edge on the foot would leave a sliver
// beside the ball.
// One beside a near-upright curve that has no such x would leave a sliver too, so it moves a few px into the piece.
// CURVE: [the curve's x in the box, the side the piece lies on (1 right, -1 left), how near counts, how far it moves], in
// px: the knight's front foot, and the sides of the queen's balls.
const STRAIGHT = { p: [34, 60, 76, 124, 140, 166], n: [178], b: [34, 48, 70, 130, 152, 166], r: [34, 58, 72, 84, 116, 128, 142, 166], q: [[32, 33], 50, 71, 129, 150, [168, 167]] };
const CURVE = { n: [[44, 1, 6, 6]], q: [[51, -1, 2, 4], [59, 1, 2, 4], [81, -1, 2, 4], [86, 1, 2, 4], [114, -1, 2, 4], [119, 1, 2, 4], [141, -1, 2, 4], [149, 1, 2, 4]] };
const NEAR = 6; // px
function bands(t, n, I) {
  const C = bandColours(I), out = [], z = 300, wide = Math.round((BOX[t][1] - BOX[t][0]) / 200 * z), x0 = Math.round(195 - wide / 2);
  const px = (x) => x0 + (x - BOX[t][0]) * z / 200, pairs = STRAIGHT[t].map((x) => (Array.isArray(x) ? x : [x, x]).map(px)), straight = pairs.map((a) => a[1]);
  const edge = (x) => { const [s, onto] = pairs.reduce((a, s) => (Math.abs(s[0] - x) < Math.abs(a[0] - x) ? s : a)); return Math.abs(s - x) <= NEAR ? onto : x; };
  const curve = (CURVE[t] || []).map(([x, side, near, by]) => [px(x), side, near, by]);
  const off = (x) => { for (const [c, side, near, by] of curve) if (Math.abs(x - c) < near && !straight.includes(x)) return Math.round(c + by * side); return x; };
  const at = Array.from({ length: n + 1 }, (_, i) => (i === 0 || i === n ? i * 390 / n : off(edge(Math.round(i * 390 / n)))));
  for (let i = 0; i < n; i++) out.push(block(at[i], 280, at[i + 1] - at[i], 360, C[i % C.length]));
  out.push(stand(t, x0, 640, z, I.bg));
  return out;
}

// Board: a corner of a chessboard, its first square dark at the bottom left, the pieces on it filling from the front
// rank. Each square is a whole number of pixels, and the board runs the width of the poster, with at least one empty
// rank above the pieces. Part of one more rank, with no piece on it, fills the box up to 280: the board runs off the
// top as it runs off the sides. Where it is wider than the poster (4 x 98), it runs off both sides evenly. On a dark square a
// piece is the player's white, on a light one the opponent's colour, so none stands on a square of its own colour. Sets whose board colours are too close to their background have their own.
function board(t, n, I) {
  const [C, R, s] = n < 4 ? [3, 2, 130] : n < 9 ? [4, 3, 98] : [5, 4, 78], [light, dark] = I.squares || [I.light, I.dark], out = [];
  const z = Math.round(s * 0.84), foot = Math.round(s * 0.06), wide = Math.round((BOX[t][1] - BOX[t][0]) / 200 * z), x0 = (390 - C * s) / 2;
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) out.push(block(x0 + c * s, 640 - (r + 1) * s, s, s, (r + c) % 2 ? light : dark));
  const top = 640 - R * s;
  for (let c = 0; c < C; c++) out.push(block(x0 + c * s, 280, s, top - 280, (R + c) % 2 ? light : dark));
  for (let k = 0; k < n; k++) {
    const r = Math.floor(k / C), c = k % C;
    out.push(stand(t, x0 + c * s + Math.round((s - wide) / 2), 640 - r * s - foot, z, (r + c) % 2 ? I.them : YOU));
  }
  return out;
}

export const LOOKS = ['stripes', 'tiles', 'parade', 'sixteen', 'bands', 'board'];
// The look a piece is drawn in. Without `look`, tiles: true means tiles, as before. Rooks are never striped.
export const lookOf = (piece, style) => {
  const look = style.look || (style.tiles ? 'tiles' : 'stripes');
  return piece === 'r' && look === 'stripes' ? 'tiles' : look;
};
export const isTiled = (piece, style) => lookOf(piece, style) === 'tiles';

// style = { palette, flip, low, look }. low = headline under the art. look = one of LOOKS; tiles: true still stands for
// 'tiles' where look is missing. Returns [{ d, fill, rule, tf }] for <path>, back to front.
export function compose(piece, n, style) {
  const look = lookOf(piece, style), nativeLow = look === 'stripes' && (piece === 'b' || piece === 'p');
  const shift = style.low === nativeLow ? 0 : style.low ? -208 : 208;
  const pre = (style.flip ? 'translate(390 0) scale(-1 1) ' : '') + 'translate(0 ' + shift + ') ';
  const fn = look === 'tiles' ? drawTiles : look === 'parade' ? parade : look === 'sixteen' ? sixteen : look === 'bands' ? bands : look === 'board' ? board : draw;
  const out = fn(piece, n, style.palette).map((a) => ({ ...a, tf: pre + a.tf }));
  if (piece === 'n' && look === 'stripes') out.push({ d: 'M-4 640H394V900H-4z', rule: 'nonzero', fill: style.palette.bg, tf: pre });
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
