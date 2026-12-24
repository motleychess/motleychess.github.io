// Poster art and headline, drawn only with the kit. The SVG covers the top 640 px of the 390 x 844 frame,
// or 664 with a low headline, whose block ends at 658. The armies then follow at 664.
import { isTiled, SHAPES } from '../../kit/src/poster.js';
import table from '../../kit/data/headlines.json';
import { posterPieces, TILES_H, type Shape } from './art';
import { slideIn, isNew } from './arrive';
import { s } from './dom';
import { onResize, sideways } from './sideways';
import { besideWords, placeTune, type Rect } from './tune';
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
// tune: its button, which is kept lying over the art.
export interface PosterOpts { piece: string; n: number; style: Style; lines: [string, string]; key?: string; tune?: HTMLElement }

// Heights in the 390 x 844 frame: the art under a high headline is about 268 to 640, above a low one 60 to 432.
// Tiles are 360 high instead of 372: 280 to 640, or 72 to 432.
const HEAD_H = 218; // from the top of a low headline to the bottom of its frame
const GAP = 14; // between the art and a low headline
const ROW = 52, OVER = 4; // px: the words and icons of the mode row end at 40, and the row itself at 52. Pieces may reach 4 into it
export const UNDER_ROW = 2; // px: tiles start this far below it
// Highest point of each striped piece in the low layout, and of tiles; 208 lower in the high one.
const TOP: Record<string, number> = { n: 68, b: 71, p: 75, q: 64 }, TILES_TOP = 72;

const SIDE = 18; // the margin at the sides, in poster units
const KNIGHT = 276; // from a knight's nose to its back
const knightStep = (n: number) => (n > 6 ? Math.max(16.55, Math.min(24.8, 198.5 / (n - 1))) : n > 1 ? Math.min(60, 198.5 / (n - 1)) : 0);
const noseOf = (n: number) => Math.max(SIDE, (390 - KNIGHT - knightStep(n) * (n - 1)) / 2);

// Tiles go from edge to edge, or else keep the margins too: a narrower strip beside them would look like a mistake.
// u: px per poster unit.
export const tileScale = (k: number, u: number) => (k > 0.9995 ? 1 : Math.min(k, 1 - (2 * SIDE) / (390 * u)));

// For the frame of a poster, held sideways: which side the art is on, and how wide it is (style.css).
export const heldAs = (piece: string, style: Style) => (style.flip ? ' flip' : '') + (isTiled(piece, style) ? ' tiled' : '');

// The art and the headline. Its one text label is the headline.
export function posterArt({ piece, n, style, lines, key, tune }: PosterOpts): SVGElement {
  const P = style.palette, tiled = isTiled(piece, style);
  const svg = posterFrame(lines, style.low);
  const art = posterPieces(piece, n, style);
  // One group for each piece: on tiles it has its tile, the front striped bishop its notch.
  // The inner group is fitted to the window; the outer one is free to slide in.
  const fitted = art.pieces.map((p) => s('g', {}, ...p.shapes.map(drawShape)));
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
      if (tune) placeTune(tune, inkOf(fitted, box, 1), besideWords(svg, box, style.flip));
      return;
    }
    const u = box.width / 390, H = box.height / u;
    svg.setAttribute('viewBox', `0 0 390 ${H.toFixed(2)}`);
    const y = style.low ? H - HEAD_H : HEADLINE_TOP.high;
    placeHeadline(head, u, y);
    const row = document.querySelector('.mode-row, .date-row')?.getBoundingClientRect();
    const over = row && row.bottom > box.top + 1; // below 300 px wide the row stands above the poster instead
    const from = style.low ? 432 : 640, to = style.low ? y - GAP : H; // the line the art stands on
    const room = style.low ? to - (over ? Math.max(ROW, row.bottom - box.top) + (tiled ? UNDER_ROW : -OVER) : 8) / u : to - (tiled ? 280 : 268);
    const high = room / (from - (tiled ? TILES_TOP : TOP[piece]!) - (style.low ? 0 : 208)), wide = (390 * u - 2 * SIDE) / (354 * u); // wide: with margins of 18 px, a little over 1 on a wide phone
    const k = tiled ? tileScale(high, u) : Math.min(high, wide);
    const same = k === 1 && Math.abs(to - from) < 0.5;
    fitted.forEach((g, at) => {
      const i = art.pieces[at]!.nth;
      if (same) return g.removeAttribute('transform');
      const x = tiled ? 195 - 195 * k : shift(piece, n, i, k, SIDE / u);
      g.setAttribute('transform', `translate(${(style.flip ? 390 - 390 * k - x : x).toFixed(2)} ${(to - from * k).toFixed(2)}) scale(${k.toFixed(4)})`);
    });
    cover.setAttribute('transform', same ? '' : `translate(0 ${(to - from).toFixed(2)})`);
    if (tune) {
      const under = style.low ? over ? row.bottom : box.top : box.top + (y + 212) * u; // 212: the height of the headline
      placeTune(tune, inkOf(fitted, box, u), { left: box.left, top: under, right: box.right, bottom: box.top + to * u });
    }
  };
  onResize(svg, fit);

  // Each piece stands in front of the one before and further along, so it comes from that side and crosses nothing.
  // Tiles arrive row by row from the bottom, each with its piece.
  const arriving = pieces.map((g, at) => ({ g, nth: art.pieces[at]!.nth })).sort((a, b) => a.nth - b.nth).map((p) => p.g);
  if (key && isNew(key)) queueMicrotask(() => {
    const far = sideways(svg) ? Math.max(460, svg.getBoundingClientRect().height * 1.3) : 460;
    slideIn(arriving, style.flip ? -far : far);
  });
  return svg;
}

// Where the pieces stand in the window. From their shapes and transforms, as they may still be sliding in.
function inkOf(fitted: SVGElement[], box: DOMRect, u: number): Rect {
  const out: Rect = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  for (const g of fitted as SVGGElement[]) {
    const { x, y, width, height } = g.getBBox(), { a: k = 1, e = 0, f = 0 } = g.transform.baseVal.consolidate()?.matrix ?? {};
    out.left = Math.min(out.left, box.left + (e + x * k) * u);
    out.top = Math.min(out.top, box.top + (f + y * k) * u);
    out.right = Math.max(out.right, box.left + (e + (x + width) * k) * u);
    out.bottom = Math.max(out.bottom, box.top + (f + (y + height) * k) * u);
  }
  return out;
}

// ---- Held sideways: the art on one side of the window, the words on the other. style.css places the words.

const BAND = 372; // the height of the art, which fills the window. Tiles: TILES_H
const CLEAR = 12; // px between the art and the words, at least
// The left and right ends of the first piece when it stands in the middle, and the room for the others beside it, in
// poster units. (Tiles: see tilesBeside. Knights: see noseOf.)
const ENDS: Record<string, [number, number, number]> = { b: [73.6, 316.4, 111], p: [73.6, 316.4, 111], q: [69.9, 320.1, 104] };

// The room for the art, in px, from the words to the side of the window.
export function roomBeside(svg: SVGElement, box: DOMRect, flip: boolean): number {
  const words = svg.parentElement!.getBoundingClientRect();
  return (flip ? words.left + 18 - box.left : box.right - words.right + 18) - CLEAR;
}
// What whole art keeps clear at the side of the window, in px: style.css gives it as the frame's padding.
export const sideMargin = (svg: SVGElement) => parseFloat(getComputedStyle(svg.closest('.frame')!).paddingRight);
// How far the art reaches from the side of the window. A sheet over the words comes just up to it, so no strip of
// background is left between them.
const sheetMeets = (svg: SVGElement, px: number) => svg.closest<HTMLElement>('.frame')?.style.setProperty('--art-wide', `${px.toFixed(2)}px`);

// Tiles and Sundays fill the height, whole, from the outer side. foot: the poster line they stand on. high: their height.
// Where the words leave too little room for that, they keep the margin at the top too: a thin strip would look like a mistake.
export function tilesBeside(svg: SVGElement, box: DOMRect, foot: number, high: number, flip = false) {
  let k = Math.min(box.height / high, roomBeside(svg, box, flip) / 390);
  const strip = box.height - high * k;
  if (strip > 0.5 && strip < SIDE) k = (box.height - SIDE) / high;
  sheetMeets(svg, 390 * k);
  return { k, tf: `translate(${(flip ? 0 : box.width - 390 * k).toFixed(2)} ${(box.height - foot * k).toFixed(2)}) scale(${k.toFixed(5)})` };
}

function artBeside(svg: SVGElement, box: DOMRect, piece: string, n: number, style: Style): string {
  const { flip } = style, foot = style.low ? 432 : 640, W = box.width, H = box.height;
  if (isTiled(piece, style)) return tilesBeside(svg, box, foot, TILES_H, flip).tf;
  const room = roomBeside(svg, box, flip), margin = sideMargin(svg);
  let left: number, right: number; // of all the pieces together
  if (piece === 'n') [left, right] = [noseOf(n), noseOf(n) + knightStep(n) * (n - 1) + KNIGHT];
  else {
    const [from, to, beside] = ENDS[piece]!, spread = n > 1 ? Math.min(52 * (n - 1), beside) / 2 : 0;
    [left, right] = [from - spread, to + spread];
  }
  // Whole, with the margin at the side of the window, and smaller in a narrow one. From three knights up the back runs
  // off instead, a little more in a narrow window.
  const whole = right < 390, k = whole ? Math.min(H / BAND, (room - margin) / (right - left)) : H / BAND;
  // How far the art moves towards the side, in poster units.
  const out = whole ? 390 - margin / k - right : Math.max(0, 390 - left - room / k);
  sheetMeets(svg, (390 - left - out) * k);
  const x = flip ? -out * k : W - 390 * k + out * k;
  return `translate(${x.toFixed(2)} ${(H - foot * k).toFixed(2)}) scale(${k.toFixed(5)})`;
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
