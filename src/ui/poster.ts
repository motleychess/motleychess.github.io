// Poster art and headline, drawn only with the kit. The SVG covers the top 640 px of the 390 x 844 frame,
// or 664 with a low headline, whose block ends at 658. The armies then follow at 664.
import { compose, lookOf, SHAPES } from '../../kit/src/poster.js';
import table from '../../kit/data/headlines.json';
import { isBoxed, posterPieces, TILES_H, type Shape } from './art';
import { slideIn, isNew } from './arrive';
import { s } from './dom';
import { onResize, sideways } from './sideways';
import type { Style } from '../game/daily';

const TABLE = table as unknown as Record<string, [number, number, number, number, number]>;

export const hasHeadline = (lines: [string, string]) => lines.join('|') in TABLE;

export const drawShape = (a: Shape) => s('path', { d: a.d, fill: a.fill, 'fill-rule': a.rule, transform: a.tf, ...(a.bare ? { 'data-bare': a.bare } : {}) });

// One silhouette from the kit. Uniform scale only.
export const drawPiece = (t: string, fill: string, tf = '') =>
  s('path', { d: SHAPES[t as keyof typeof SHAPES], fill, 'fill-rule': t === 'b' || t === 'n' ? 'evenodd' : 'nonzero', transform: tf });

// Two lines at one shared size, from the measured table. y0 is the top of the headline block.
export function headline(lines: [string, string], y0: number, fill: string): SVGElement {
  const m = TABLE[lines.join('|')];
  if (!m) throw new Error('No measured headline for "' + lines.join(' ') + '". Add it to kit/data/headlines.json first.');
  const [size, x1, y1, x2, y2] = m;
  return s('g', { class: 'headline', 'data-y': y0, transform: `translate(0 ${y0})`, fill, 'font-family': 'Anton, Impact, sans-serif', 'font-weight': 400, 'font-size': size, 'aria-hidden': 'true' },
    s('text', { x: x1, y: y1 }, lines[0]), s('text', { x: x2, y: y2 }, lines[1]));
}

export const HEADLINE_TOP = { high: 54, low: 446 } as const;

// Puts a headline block at poster height y with its visible left edge 18 px from the screen edge. u: px per poster unit.
// Narrower than 390 px it also shrinks a little, so a full-width line keeps the same margin on the right.
export function placeHeadline(g: SVGElement, u: number, y: number) {
  const k = Math.min(1, (390 * u - 36) / (354 * u));
  g.setAttribute('transform', `translate(${(18 / u - 18 * k).toFixed(2)} ${y.toFixed(2)})` + (k < 1 ? ` scale(${k.toFixed(4)})` : ''));
}

// key: names this poster. The first time it is shown, its pieces slide in. A result has none: it cuts in.
export interface PosterOpts { piece: string; n: number; style: Style; lines: [string, string]; key?: string }

// Heights in the 390 x 844 frame: the art under a high headline is about 268 to 640, above a low one 60 to 432.
// Tiles are 360 high instead of 372: 280 to 640, or 72 to 432.
const HEAD_H = 218; // from the top of a low headline to the bottom of its frame
const GAP = 14; // between the art and a low headline
const ROW = 52, OVER = 4; // px: the words and icons of the mode row end at 40, and the row itself at 52. Pieces may reach 4 into it
export const UNDER_ROW = 2; // px: tiles start this far below it
// Highest point of each striped piece in the low layout, and of tiles; 208 lower in the high one.
const TOP: Record<string, number> = { n: 68, b: 71, p: 75, q: 67.7 }, TILES_TOP = 72;

const SIDE = 18; // the margin at the sides, in poster units
const KNIGHT = 276; // from a knight's nose to its back
const knightStep = (n: number) => (n > 6 ? Math.max(16.55, Math.min(24.8, 198.5 / (n - 1))) : n > 1 ? Math.min(60, 198.5 / (n - 1)) : 0);
const noseOf = (n: number) => Math.max(SIDE, (390 - KNIGHT - knightStep(n) * (n - 1)) / 2);

// Tiles go from edge to edge, or else keep the margins too: a narrower strip beside them would look like a mistake.
// u: px per poster unit.
export const tileScale = (k: number, u: number) => (k > 0.9995 ? 1 : Math.min(k, 1 - (2 * SIDE) / (390 * u)));

// For the frame of a poster, held sideways: how wide the art is (style.css). It is always at the left. Every look but
// stripes is laid out as tiles are (art.ts isBoxed).
// Parade and Sixteen: pieces standing apart inside the side margins of 18 units, rather than blocks of colour from edge
// to edge.
const isApart = (piece: string, style: Style) => ['parade', 'sixteen'].includes(lookOf(piece, style));

// The highest point of Parade or Sixteen, as the kit draws it with a high headline (their box being 280 to 640).
const SHAPE_TOP: Record<string, number> = { p: 6, n: 2, b: 4, r: 14, q: 2 }; // in each silhouette's 200 x 200 box
function topOf(piece: string, n: number, style: Style) {
  return Math.min(...compose(piece, n, { ...style, flip: false, low: false }).map((a) => {
    const m = /translate\((\S+) (\S+)\) scale\(([\d.]+)\)$/.exec(a.tf);
    return m ? Number(m[2]) + SHAPE_TOP[piece]! * Number(m[3]) : 280;
  }));
}

// A piece, or a part of one (a striped piece's collar, the front bishop's notch), which Land carries to the board
// (ui/to-board.ts): not a tile, a band, a square or the cover, which stand untransformed, and not an empty place on
// Sixteen, in the set's tone.
const isSilhouette = (a: Shape, style: Style) => /scale\([\d.]+\)$/.test(a.tf) && a.fill !== (style.palette as { tone?: string }).tone;

export const heldAs = (piece: string, style: Style) => (isBoxed(piece, style) ? ' tiled' : '');

// The art and the headline. Its one text label is the headline.
export function posterArt({ piece, n, style, lines, key }: PosterOpts): SVGElement {
  const P = style.palette, tiled = isBoxed(piece, style); // tiles, or another look laid out as they are
  const apart = isApart(piece, style); // Parade or Sixteen: pieces standing apart, inside the margins
  const apartTop = apart ? topOf(piece, n, style) : 0; // they keep the room above them that striped pieces keep
  const svg = posterFrame(lines, style.low);
  svg.setAttribute('data-look', lookOf(piece, style)); // for tests and pictures
  const art = posterPieces(piece, n, style);
  // One group for each piece: on tiles it has its tile, the front striped bishop its notch.
  // The inner group is fitted to the window; the outer one is free to slide in.
  const fitted = art.pieces.map((p) => s('g', {}, ...p.shapes.map((a) => {
    const e = drawShape(a);
    if (isSilhouette(a, style)) e.setAttribute('data-land', '');
    return e;
  })));
  const pieces = fitted.map((g) => s('g', {}, g));
  const cover = drawShape(art.cover); // below the line the art stands on; it stays still, on top
  const head = headline(lines, style.low ? HEADLINE_TOP.low : HEADLINE_TOP.high, P.ink);
  svg.append(s('g', { 'aria-hidden': 'true' }, ...pieces, cover), head);

  // In a short window the art shrinks evenly into the space it has, standing on the same line as before: just above a
  // low headline, or at the foot of the poster under a high one. The headline keeps its size.
  const fit = () => {
    const box = svg.getBoundingClientRect();
    if (!box.width || !box.height) return;
    cover.style.display = sideways(svg) ? 'none' : ''; // held sideways, the window ends where the art stands
    if (sideways(svg)) {
      svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`); // px
      const tf = artBeside(svg, box, piece, n, style);
      fitted.forEach((g) => g.setAttribute('transform', tf));
      headBeside(svg, box, head);
      return;
    }
    const u = box.width / 390, H = box.height / u;
    svg.setAttribute('viewBox', `0 0 390 ${H.toFixed(2)}`);
    const y = style.low ? H - HEAD_H : HEADLINE_TOP.high;
    placeHeadline(head, u, y);
    const row = document.querySelector('.mode-row, .date-row')?.getBoundingClientRect();
    const over = row && row.bottom > box.top + 1; // below 300 px wide the row stands above the poster instead
    const from = style.low ? 432 : 640, to = style.low ? y - GAP : H; // the line the art stands on
    const block = tiled && !apart; // blocks of colour that end on a straight line at the top
    const room = style.low ? to - (over ? Math.max(ROW, row.bottom - box.top) + (block ? UNDER_ROW : -OVER) : 8) / u : to - (block ? 280 : 268);
    const high = room / (from - (block ? TILES_TOP : apart ? TILES_TOP + apartTop - 280 : TOP[piece]!) - (style.low ? 0 : 208)), wide = (390 * u - 2 * SIDE) / (354 * u); // wide: with margins of 18 px, a little over 1 on a wide phone
    // Parade and Sixteen stand 18 units in from the sides, as stripes do, so they take the stripes' width rule: their
    // edges land on 18 px at every width, where tiles, which have no margin, keep 18 px only once they shrink.
    const k = apart ? Math.min(high, wide) : tiled ? tileScale(high, u) : Math.min(high, wide);
    const same = k === 1 && Math.abs(to - from) < 0.5;
    fitted.forEach((g, at) => {
      const i = art.pieces[at]!.nth;
      if (same) return g.removeAttribute('transform');
      const x = tiled ? 195 - 195 * k : shift(piece, n, i, k, SIDE / u);
      g.setAttribute('transform', `translate(${(style.flip ? 390 - 390 * k - x : x).toFixed(2)} ${(to - from * k).toFixed(2)}) scale(${k.toFixed(4)})`);
    });
    cover.setAttribute('transform', same ? '' : `translate(0 ${(to - from).toFixed(2)})`);
  };
  onResize(svg, fit);

  // Each piece stands in front of the one before and further along, so it comes from that side and crosses nothing.
  // Held sideways they come from the side of the window, the left, and never pass behind the words.
  // Tiles arrive row by row from the bottom, each with its piece, and so do the other looks in their box: Parade's and
  // Sixteen's pieces, Board's squares each with its piece, and Bands' bands, with the piece cut out of them last.
  const arriving = pieces.map((g, at) => ({ g, nth: art.pieces[at]!.nth })).sort((a, b) => a.nth - b.nth).map((p) => p.g);
  if (key && isNew(key)) queueMicrotask(() => {
    const beside = sideways(svg);
    slideIn(arriving, beside ? -Math.max(460, svg.getBoundingClientRect().height * 1.3) : style.flip ? -460 : 460);
  });
  return svg;
}

// ---- Held sideways: the art at the left of the window, the words at the right, whatever the flip (which still mirrors
// the art). style.css places the words.

// The art fills the window's height: the tops of the tallest pieces, TALL units above the foot, stand 11 px from the top,
// as on the results, and the foot DROP px under the bottom. Tiles: TILES_H.
const TALL = 364.3, TOP_PX = 11, DROP = 3;
const CLEAR = 18; // px between the art and the words, at least: their margin
// The left and right ends of the first piece when it stands in the middle, and the room for the others beside it, in
// poster units. (Tiles: see tilesBeside. Knights: see noseOf.)
const ENDS: Record<string, [number, number, number]> = { b: [73.6, 316.4, 111], p: [73.6, 316.4, 111], q: [69.9, 320.1, 104] };

// The room for the art, in px, from the left of the window to the words.
export function roomBeside(svg: SVGElement, box: DOMRect): number {
  return svg.parentElement!.getBoundingClientRect().left + 18 - box.left - CLEAR;
}
// What whole art keeps clear at the side of the window, in px: style.css gives it as the frame's padding.
export const sideMargin = (svg: SVGElement) => parseFloat(getComputedStyle(svg.closest('.frame')!).paddingRight);
// How far the art reaches from the side of the window. A sheet over the words comes just up to it, so no strip of
// background is left between them.
const sheetMeets = (svg: SVGElement, px: number) => svg.closest<HTMLElement>('.frame')?.style.setProperty('--art-wide', `${px.toFixed(2)}px`);

// Tiles and Sundays fill the height, whole, from the left. foot: the poster line they stand on. high: their height.
// Where the words leave too little room for that, they keep the margin at the top too: a thin strip would look like a mistake.
export function tilesBeside(svg: SVGElement, box: DOMRect, foot: number, high: number) {
  const room = roomBeside(svg, box);
  let k = Math.min(box.height / high, room / 390);
  // Under 36 px the strip is the margin's height, 18 px: style.css narrows the column of words a little for that (--fill).
  // Higher, as at 568 x 320, it reads as meant, and stays.
  const strip = box.height - high * k;
  if (strip > 0.5 && strip < 2 * SIDE) k = Math.min((box.height - SIDE) / high, (room + 1) / 390);
  sheetMeets(svg, 390 * k);
  return { k, tf: `translate(0 ${(box.height - foot * k).toFixed(2)}) scale(${k.toFixed(5)})` };
}

function artBeside(svg: SVGElement, box: DOMRect, piece: string, n: number, style: Style): string {
  const foot = style.low ? 432 : 640, H = box.height;
  if (isBoxed(piece, style)) {
    // Parade and Sixteen are pieces standing apart, not blocks of colour, so they keep the margin of striped art at the
    // top, TOP_PX, rather than reaching the edge of the window as tiles do.
    // Their own edges, 18 units in from the sides of the box, keep the margin at the side of the window too.
    if (!isApart(piece, style)) return tilesBeside(svg, box, foot, TILES_H).tf;
    const margin = sideMargin(svg), k = Math.min((H - TOP_PX) / TILES_H, (roomBeside(svg, box) - margin) / (390 - 2 * SIDE)), x = margin - SIDE * k;
    sheetMeets(svg, x + 390 * k);
    return `translate(${x.toFixed(2)} ${(H - foot * k).toFixed(2)}) scale(${k.toFixed(5)})`;
  }
  const room = roomBeside(svg, box), margin = sideMargin(svg);
  let left: number, right: number; // of all the pieces together, as the kit draws them before it flips them
  if (piece === 'n') [left, right] = [noseOf(n), noseOf(n) + knightStep(n) * (n - 1) + KNIGHT];
  else {
    const [from, to, beside] = ENDS[piece]!, spread = n > 1 ? Math.min(52 * (n - 1), beside) / 2 : 0;
    [left, right] = [from - spread, to + spread];
  }
  if (style.flip) [left, right] = [390 - right, 390 - left]; // the kit has mirrored them
  // Whole, in the middle of the room between the margin at the side of the window and the words, and smaller in a narrow
  // one. From three knights up, flipped or not, they stand as high as the window instead, the nearest 18 px from the
  // words as the others are and the far end running off the side: the backs when flipped, the noses when not. Where
  // that would leave the side of the window bare, they stand whole too.
  const full = (H + DROP - TOP_PX) / TALL;
  let k = full, x = room - right * k;
  if (piece !== 'n' || n < 3 || x + left * k > 0) {
    k = Math.min(full, (room - margin) / (right - left));
    x = margin + (room - margin - (right - left) * k) / 2 - left * k;
  }
  sheetMeets(svg, x + right * k);
  return `translate(${x.toFixed(2)} ${(H - foot * k + DROP).toFixed(2)}) scale(${k.toFixed(5)})`;
}

// The headline fills the height of its <h1>, 212 units, with its visible left edge 18 px in, in line with the other words.
export function headBeside(svg: SVGElement, box: DOMRect, head: SVGElement) {
  const at = svg.parentElement!.getBoundingClientRect(), k = at.height / 212;
  head.setAttribute('transform', `translate(${(at.left - box.left + 18 - 18 * k).toFixed(2)} ${(at.top - box.top).toFixed(2)}) scale(${k.toFixed(4)})`);
}

// How far piece i moves right when the art is k times its size, before flipping. side: the margin.
function shift(piece: string, n: number, i: number, k: number, side: number): number {
  // Whole silhouettes: the group shrinks about the middle of the poster.
  if (piece !== 'n' || n < 3) return 195 - 195 * k;
  // A knight's back runs off the side, and must stay there. So the front knight keeps to that side, and the others step
  // further apart, up to half a knight, to fill the width again.
  const step = knightStep(n), nose = noseOf(n), end = nose + step * (n - 1) + KNIGHT; // end: the front knight's back
  const last = 390 + (end - 390 - KNIGHT) * k; // the front knight's nose
  const apart = (last - side) / (n - 1), most = 0.5 * KNIGHT * k;
  if (apart > most) { // too few to fill it: then they all stand whole, in the middle
    const close = Math.min(most, (390 - 2 * side - KNIGHT * k) / (n - 1));
    return (390 - KNIGHT * k - close * (n - 1)) / 2 + i * close - k * (nose + i * step);
  }
  return last - (n - 1 - i) * apart - k * (nose + i * step);
}

// The empty poster SVG. In a short window it loses height, so the armies and button stay on screen.
// Whoever fills it fits the art to the height that is left.
export function posterFrame(lines: [string, string], low: boolean): SVGElement {
  return s('svg', { viewBox: low ? '0 0 390 664' : '0 0 390 640', class: 'poster-art' + (low ? ' low' : ''), role: 'img', 'aria-label': lines.join(' '), preserveAspectRatio: low ? 'xMidYMax slice' : 'xMidYMin slice' });
}

// Only a headline, for help and the rules: the top of a high poster, down to y 266.
export function headPicture(lines: [string, string], ink: string): SVGElement {
  const head = headline(lines, HEADLINE_TOP.high, ink);
  const svg = s('svg', { viewBox: '0 0 390 266', class: 'help-head', role: 'img', 'aria-label': lines.join(' ') }, head);
  onResize(svg, () => {
    const box = svg.getBoundingClientRect(), beside = sideways(svg);
    if (!box.width) return;
    svg.setAttribute('viewBox', beside ? `0 0 ${box.width} ${box.height}` : '0 0 390 266');
    if (beside) headBeside(svg, box, head); else placeHeadline(head, box.width / 390, HEADLINE_TOP.high);
  });
  return svg;
}
