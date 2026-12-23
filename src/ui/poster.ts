// Poster art and headline, drawn only with the kit. The SVG covers the top 640 px of the 390 x 844 frame,
// or 664 with a low headline, whose block ends at 658. The armies then follow at 664.
import { SHAPES } from '../../kit/src/poster.js';
import table from '../../kit/data/headlines.json';
import { posterPieces, type Shape } from './art';
import { slideIn, isNew } from './arrive';
import { s } from './dom';
import type { Style } from '../game/daily';

const TABLE = table as unknown as Record<string, [number, number, number, number, number]>;

export const hasHeadline = (lines: [string, string]) => lines.join('|') in TABLE;

export const drawShape = (a: Shape) => s('path', { d: a.d, fill: a.fill, 'fill-rule': a.rule, transform: a.tf });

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
const HEAD_H = 218; // from the top of a low headline to the bottom of its frame
const GAP = 14; // between the art and a low headline
const ROW = 48; // px: the words and icons of the mode row end at 40, and the row itself at 52
// Highest point of each piece in the low layout; 208 lower in the high one. (Rooks stack to at most 372.)
const TOP: Record<string, number> = { n: 63, b: 55, p: 55, q: 65, r: 60 };

// The art and the headline. Its one text label is the headline.
export function posterArt({ piece, n, style, lines, key }: PosterOpts): SVGElement {
  const P = style.palette;
  const svg = posterFrame(lines, style.low);
  const art = posterPieces(piece, n, style);
  // One group for each piece: a rook has its tile, the front bishop its notch.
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
    const u = box.width / 390, H = box.height / u;
    svg.setAttribute('viewBox', `0 0 390 ${H.toFixed(2)}`);
    const y = style.low ? H - HEAD_H : HEADLINE_TOP.high;
    placeHeadline(head, u, y);
    const row = document.querySelector('.mode-row, .date-row')?.getBoundingClientRect();
    const over = row && row.bottom > box.top + 1; // below 300 px wide the row stands above the poster instead
    const from = style.low ? 432 : 640, to = style.low ? y - GAP : H; // the line the art stands on
    // Full size at 390 x 844, where the frame is 640 high: under a low headline the tallest pieces rise into the mode row.
    const full = H > 639.5 && (!style.low || u > 0.999);
    const room = style.low ? to - (over ? Math.max(ROW, row.bottom - box.top - 4) : 8) / u : to - 270;
    const k = full ? 1 : Math.min(1, room / (from - TOP[piece]! - (style.low ? 0 : 208)));
    const same = k === 1 && Math.abs(to - from) < 0.5;
    fitted.forEach((g, at) => {
      const i = art.pieces[at]!.nth;
      if (same) return g.removeAttribute('transform');
      const x = shift(piece, n, i, k);
      g.setAttribute('transform', `translate(${(style.flip ? 390 - 390 * k - x : x).toFixed(2)} ${(to - from * k).toFixed(2)}) scale(${k.toFixed(4)})`);
    });
    cover.setAttribute('transform', same ? '' : `translate(0 ${(to - from).toFixed(2)})`);
  };
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(fit).observe(svg);

  // Each piece stands in front of the one before and further along, so it comes from that side and crosses nothing.
  // Rooks arrive from the bottom of each column, as they are stacked.
  const arriving = pieces.map((g, at) => ({ g, nth: art.pieces[at]!.nth })).sort((a, b) => a.nth - b.nth).map((p) => p.g);
  if (key && isNew(key)) queueMicrotask(() => slideIn(arriving, style.flip ? -460 : 460));
  return svg;
}

// How far piece i moves right when the art is k times its size, before flipping.
function shift(piece: string, n: number, i: number, k: number): number {
  // Whole silhouettes and tiles: the group shrinks about the middle of the poster.
  if (piece !== 'n') return 195 - 195 * k;
  // A knight ends in a straight edge behind, which runs off the side. It must stay there, so the front knight keeps to
  // that side, and the others step further apart, up to half a knight, to fill the width again.
  const step = n > 1 ? Math.min(62, 205 / (n - 1)) : 0, left = 11, wide = 285; // of the first knight, in poster units
  const end = left + step * (n - 1) + wide; // the front knight's back
  const last = end >= 390 ? 390 + (end - 390) * k - wide * k : end - wide * k;
  const apart = n > 1 ? Math.min(Math.max(step * k, (last - left) / (n - 1)), 0.5 * wide * k) : 0;
  return last - (n - 1 - i) * apart - k * (left + i * step);
}

// The empty poster SVG. In a short window it loses height, so the armies and button stay on screen.
// Whoever fills it fits the art to the height that is left.
export function posterFrame(lines: [string, string], low: boolean): SVGElement {
  return s('svg', { viewBox: low ? '0 0 390 664' : '0 0 390 640', class: 'poster-art' + (low ? ' low' : ''), role: 'img', 'aria-label': lines.join(' '), preserveAspectRatio: low ? 'xMidYMax slice' : 'xMidYMin slice' });
}

// The art scales with the column, but the headline's left edge stays 18 px from the screen edge.
export function keepMargin(svg: SVGElement): SVGElement {
  const fit = () => {
    const u = svg.getBoundingClientRect().width / 390;
    if (u) svg.querySelectorAll<SVGGElement>('.headline').forEach((g) => placeHeadline(g, u, Number(g.dataset.y)));
  };
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(fit).observe(svg);
  return svg;
}
