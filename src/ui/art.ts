// The art of every poster, from the kit's shapes: one source for the poster on screen, the wall and the shared image.
// Where two shapes meet on the same line, the background or a colour behind them can show through as a thin line, as
// edges rarely fall on whole pixels. So here each shape reaches a little way under whatever is drawn after it, and
// `cover`, in the background colour, hides what reaches below the line the poster stands on. What shows is the kit's
// art, in the same place.
import { compose, lookOf, PALETTES } from '../../kit/src/poster.js';
import { sundayArt } from '../../kit/src/hidden.js';
import type { Style } from '../game/daily';

// bare: the same shape, reaching just 1 unit under others, for while it slides in and they do not cover it yet.
// dark: what it becomes on the wall while its day is not solved (wall.ts, style.css): "bg", the background, or "0" to "2",
// the grey that stands for the front piece and the two stripes.
export interface Shape { d: string; fill: string; rule: 'evenodd' | 'nonzero'; tf: string; bare?: string; dark?: Dark }
export type Dark = 'bg' | '0' | '1' | '2';
export interface Digit { x: number; y: number; size: number; text: number; fill: string }
// nth: its place in the kit's own order, from the back.
export interface Piece { nth: number; shapes: Shape[]; digit?: Digit }
export interface Art { pieces: Piece[]; cover: Shape }

const UNDER = 8; // poster units that a shape reaches under the next one
const BLACK = PALETTES.find((x) => x.name === 'Black')!;

// The foot of each silhouette, and the same foot standing `y` deep instead of 200.
const FEET: [string, (y: string) => string][] = [
  ['V200H34V182', (y) => `V${y}H34V182`], // pawn
  ['V200H34V184', (y) => `V${y}H34V184`], // bishop
  ['V200H32V184', (y) => `V${y}H32V184`], // queen and king
  ['L170 200H30L58 156', (y) => `L170 200V${y}H30V200L58 156`], // rook
  ['V200z', (y) => `V${y}H44z`], // knight
];
const sizeOf = (a: Shape) => Number(/scale\((\.?\d[\d.]*)\)[^(]*$/.exec(a.tf)?.[1]);
// The same piece, reaching a little way below the line it stands on.
export function deeper(a: Shape, by = UNDER): Shape {
  const size = sizeOf(a), foot = FEET.find(([f]) => a.d.includes(f));
  if (!foot || !size) return a;
  return { ...a, d: a.d.replace(foot[0], foot[1]((200 + by / size).toFixed(1))) };
}

// The collars of striped pieces all lie on the same two lines, so the colours of the ones behind would show through
// along the edges of those in front. Each piece behind therefore keeps only the part of its collar that is seen: the
// left end, up to the next piece or a little way into its own body. The rest is hidden anyway. For each kind: [the right end, without it], the same for
// the left, and the left end itself: x, its width, top and bottom.
const COLLARS: Record<string, { right: [string, string]; left: [string, string]; end: [number, number, number, number] }> = {
  p: { right: ['H140V98H124', 'V98'], left: ['98H60V82.500H76', '98V82.5'], end: [60, 24, 82.5, 98] },
  b: { right: ['H152V141H130', 'L130 141'], left: ['141H48V126H62', '141L62 126'], end: [48, 30, 126, 141] },
  q: { right: ['H150V109H129', 'L129 109'], left: ['109H50V92H57', '109L57 92'], end: [50, 29, 92, 109] },
};
function behind(piece: string, a: Shape, step: number): Shape[] {
  const c = COLLARS[piece];
  if (!c) return [a];
  const [x, wide, top, bottom] = c.end;
  // What lies under the next collar slants in from the corners, so it shares no edge with it.
  const seen = (x + step).toFixed(2), end = step + 1.5 < wide ? `H${seen}l1.5 .5V${bottom - 0.5}L${seen} ${bottom}` : `h${wide}V${bottom}`;
  return [{ ...a, d: `M${x} ${top}${end}H${x}z`, rule: 'nonzero' },
    { ...a, d: a.d.replace(...c.right).replace(...c.left) }];
}
const atX = (a: Shape) => Number(/translate\((\S+) \S+\) scale\([\d.]+\)$/.exec(a.tf)?.[1]);

// A tile exactly as large as its place, and a part that lies under the tiles to its right and below, which come later.
// That part slants in from the corners, so it shares no edge with the tiles that cover it.
// bleed: at the sides of the poster it goes on past them, for the wall and the shared image, which end there.
// turned: half the width of the foot of an upside down piece, which stands on the tile's top edge, in the middle. The
// tile leaves that edge to the foot, which then lies straight on what is above it. The ends of this gap slant in under
// the foot, so they share no edge with it.
function tile(a: Shape, x: number, y: number, w: number, h: number, bleed: boolean, turned = 0): Shape {
  const mid = x + w / 2, gap = turned ? `H${mid - turned}l5 4H${mid + turned - 5}l5 -4` : '';
  const foot = y + h, last = x + w > 389.9, top = `M${x} ${y}${gap}H${x + w}`;
  const bare = top + (last ? `V${foot}l-1 1` : `l1 1V${foot + 1}`) + `H${x + 1}L${x} ${foot}z`, right = x + w + (last && bleed ? UNDER : 0);
  if (bleed && x < 0.1) x -= UNDER;
  return { ...a, bare, d: `M${x} ${y}${gap}H${right}` + (last ? `V${foot}l-4 4` : `l4 4H${right + UNDER}`) + `V${foot + UNDER}H${x + 4}V${foot + 4}L${x} ${foot}z` };
}

// Half the width of each foot, in the piece's own units. On a tile its middle is the middle of the tile.
const HALF_FOOT: Record<string, number> = { p: 66, b: 66, q: 68, r: 70, n: 67 };

const cover = (foot: number, fill: string): Shape => ({ d: `M-400 ${foot}H790V${foot + 260}H-400z`, fill, rule: 'nonzero', tf: '' });

const shape = (a: { d: string; fill: string; rule?: string; tf?: string }): Shape =>
  ({ d: a.d, fill: a.fill, rule: a.rule === 'evenodd' ? 'evenodd' : 'nonzero', tf: a.tf ?? '' });

// Every look but stripes fills the same box as tiles: 390 wide and TILES_H high, from 280 to 640 (72 to 432 with the
// headline low). On the poster, on the wall, in the shared image and held sideways they are laid out as tiles are, so a
// reroll from one to another moves nothing but the art.
export const isBoxed = (piece: string, style: Style) => lookOf(piece, style) !== 'stripes';

// Weekdays and deals. pieces: in the order they are drawn, each over the ones before.
export function posterPieces(piece: string, n: number, style: Style, bleed = false): Art {
  const look = lookOf(piece, style), P = style.palette;
  const all = compose(piece, n, style).map(shape), foot = cover(style.low ? 432 : 640, P.bg);
  if (look === 'stripes') {
    const step = n > 1 ? (atX(all[1]!) - atX(all[0]!)) / sizeOf(all[0]!) : 0; // from one piece to the next, in its own units
    const pieces = all.slice(0, n).map((a, nth): Piece => ({ nth, shapes: nth < n - 1 ? behind(piece, deeper(a), step) : [deeper(a)] }));
    // The front bishop's notch goes behind it, a little larger, so no stripe shows around it.
    if (piece === 'b') pieces[n - 1]!.shapes.unshift({ ...all[n]!, d: 'M127 34L126 36L94 72L111 88L140 53L142 52z' });
    // Dark: each ink stays itself, in grey.
    for (const a of pieces.flatMap((p) => p.shapes)) { const ink = P.inks.indexOf(a.fill); a.dark = a.fill === P.bg || ink < 0 ? 'bg' : String(ink) as Dark; }
    return { pieces, cover: foot };
  }
  if (look !== 'tiles') return { pieces: boxed(look, piece, n, all, P, bleed), cover: foot };
  // Tiles: a tile and a piece each. The kit goes row by row, from the bottom up. Here they go column by column, each
  // from the top down, so an upright foot reaches under the tile below it, and a turned foot lies on the one above.
  // Dark: grey tiles, with their pieces cut out.
  const tiles = Array.from({ length: n }, (_, nth) => {
    const at = all[2 * nth]!, a = all[2 * nth + 1]!, turned = a.tf.includes('rotate(180)');
    const { x, y, w, h } = blockOf(at);
    const under: Shape = { ...tile(at, x, y, w, h, bleed, turned ? HALF_FOOT[piece]! * sizeOf(a) : 0), dark: '0' };
    return { x, y, piece: { nth, shapes: [under, turned ? { ...a, dark: 'bg' as const } : { ...deeper(a), bare: deeper(a, 1).d, dark: 'bg' as const }] } };
  });
  tiles.sort((a, b) => a.x - b.x || a.y - b.y);
  return { pieces: tiles.map((t) => t.piece), cover: foot };
}

// A block of colour as the kit draws it: it reaches 0.6 to the right and, unless it stands on the foot, 0.6 down.
function blockOf(a: Shape) {
  const [x, y, W, H] = /^M(\S+) (\S+)h([\d.]+)v([\d.]+)/.exec(a.d)!.slice(1).map(Number) as [number, number, number, number];
  return { x, y, w: W - 0.6, h: y + H > 639.9 ? H : H - 0.6 };
}
const isBlock = (a: Shape) => /^M[\d.-]+ [\d.-]+h[\d.]+v/.test(a.d);
// Where a piece stands, in the kit's frame: the foot of "translate(x y) scale(s)", which is 200 units high.
const footOf = (a: Shape) => { const m = /translate\(\S+ (\S+)\) scale\(([\d.]+)\)$/.exec(a.tf); return m ? Number(m[1]) + 200 * Number(m[2]) : 0; };

// Parade, Sixteen, Bands and Board. Blocks of colour (bands, squares) reach under the ones drawn after them, as tiles
// do, so no line shows between two. Pieces standing on the foot of the art reach a little below it, under the cover.
// Dark, on the wall: what is in colour on the poster takes the front grey and the lighter stripe in turn, and a piece on
// bands or squares is cut out of them in the background. Sixteen is the exception: every held place takes the lighter
// stripe and every empty one the darker, about 1.9:1 apart, so the count can be read (the front grey is only 1.26:1).
function boxed(look: string, piece: string, n: number, all: Shape[], P: Style['palette'], bleed: boolean): Piece[] {
  const blocks = all.filter(isBlock), standing = all.filter((a) => !isBlock(a)), low = Math.max(...standing.map(footOf));
  const stood = (a: Shape): Shape => (Math.abs(footOf(a) - low) < 0.5 && (look === 'parade' || look === 'sixteen' || look === 'bands') ? deeper(a) : a);
  const greys = [...new Set(standing.filter((a, k) => look !== 'sixteen' || k < n).map((a) => a.fill))];
  const inTurn = (fill: string): Dark => (greys.indexOf(fill) % 2 ? '1' : '0');
  if (look === 'parade' || look === 'sixteen') {
    return standing.map((a, nth) => ({ nth, shapes: [{ ...stood(a), dark: look === 'sixteen' ? (nth < n ? '1' : '2') : inTurn(a.fill) }] }));
  }
  // A board wider than the poster (4 x 98) ends at its sides, 0 and 390, like every other look: held sideways, the
  // side beside the words must keep its margin.
  const placed = blocks.map((a, nth) => {
    const b = blockOf(a), x = Math.max(0, b.x), w = Math.min(390, b.x + b.w) - x;
    return { ...b, x, w, nth, shape: tile(a, x, b.y, w, b.h, bleed) };
  });
  if (look === 'bands') {
    return [...placed.map((b, i): Piece => ({ nth: b.nth, shapes: [{ ...b.shape, dark: i % 2 ? '1' : '0' }] })),
      { nth: n, shapes: standing.map((a) => ({ ...stood(a), dark: 'bg' as const })) }];
  }
  // Board: each piece with its square, column by column, each from the top down, so a square reaches under the next.
  const light = (P as { squares?: string[] }).squares?.[0] ?? P.light;
  return placed.map((b) => ({ b, piece: {
    nth: b.nth, shapes: [{ ...b.shape, dark: b.shape.fill === light ? '1' : '0' } as Shape, ...(standing[b.nth] ? [{ ...standing[b.nth]!, dark: 'bg' as const }] : [])],
  } })).sort((p, q) => p.b.x - q.b.x || p.b.y - q.b.y).map((p) => p.piece);
}

export const TILES_H = 360; // the height of every grid of tiles
// Sundays: the 3 x 3 grid with true numbers, 390 wide and 360 high from poster y `top`. lit: solved. Always in Black.
export function sundayPieces(pieces: string, artDay: number, lit: boolean, top: number, bleed = false): Art {
  const art = sundayArt({ pieces }, artDay, lit, top), out: Piece[] = [];
  for (const p of art.paths) { // a tile has no transform; the piece hiding on it follows
    const a = shape({ ...p, fill: p.fill ?? BLACK.bg }), nth = out.length;
    if (a.tf) out[nth - 1]!.shapes.push({ ...deeper(a), bare: deeper(a, 1).d });
    else out.push({ nth, shapes: [tile(a, (nth % 3) * 130, top + Math.floor(nth / 3) * 120, 130, 120, bleed)] });
  }
  const open = out.filter((p) => p.shapes.length === 1);
  art.numbers.forEach((n, i) => { open[i]!.digit = { x: n.x, y: n.y, size: n.size, text: n.text ?? 0, fill: n.fill }; });
  return { pieces: out, cover: cover(top + TILES_H, BLACK.bg) };
}
