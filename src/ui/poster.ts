// Poster art and headline, drawn only with the kit. The SVG covers the top 640 px of the 390 x 844 frame,
// or 664 with a low headline, whose block ends at 658. The armies then follow at 664.
import { compose } from '../../kit/src/poster.js';
import table from '../../kit/data/headlines.json';
import { slideIn, isNew } from './arrive';
import { s } from './dom';
import type { Style } from '../game/daily';

const TABLE = table as unknown as Record<string, [number, number, number, number, number]>;

export const hasHeadline = (lines: [string, string]) => lines.join('|') in TABLE;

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

// key: names this poster. The first time it is shown, its pieces slide in.
export interface PosterOpts { piece: string; n: number; style: Style; lines: [string, string]; key: string }

// The art and the headline. Its one text label is the headline.
export function posterArt({ piece, n, style, lines, key }: PosterOpts): SVGElement {
  const P = style.palette;
  const svg = posterFrame(lines, style.low);
  const paths = compose(piece, n, style).map((p) => s('path', { d: p.d, fill: p.fill, 'fill-rule': p.rule, transform: p.tf }));
  // One group for each piece, back to front: a rook has its tile, the front bishop its notch.
  // What is left over, the strip that covers the knights' feet, stays still on top.
  const pieces = Array.from({ length: n }, (_, i) => s('g', {}, ...paths.splice(0, piece === 'r' ? 2 : piece === 'b' && i === n - 1 ? 2 : 1)));
  svg.append(s('g', { 'aria-hidden': 'true' }, ...pieces, ...paths), headline(lines, style.low ? HEADLINE_TOP.low : HEADLINE_TOP.high, P.ink));
  // Each piece stands in front of the one before and further along, so it comes from that side and crosses nothing.
  if (isNew(key)) queueMicrotask(() => slideIn(pieces, style.flip ? -460 : 460));
  return keepMargin(svg);
}

// The empty poster SVG. In a short window it loses height from the side away from the headline,
// so the headline keeps its size and the armies and button stay on screen.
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
