// Drawing for the Sunday special, Hidden army: the poster grid, and the numbers and pieces in its squares.
import { PALETTES, SHAPES } from '../../kit/src/poster.js';
import { sundayArt } from '../../kit/src/hidden.js';
import { applyTheme } from './theme';
import { s } from './dom';

export const BLACK = PALETTES.find((x) => x.name === 'Black')!;
const PAPER = PALETTES.find((x) => x.name === 'Paper')!;

// Sundays always use Black. The opened squares are the background of Paper. The other greys are in style.css.
export function sundayTheme() {
  applyTheme(BLACK);
  document.documentElement.style.setProperty('--opened', PAPER.bg);
}

const piecePath = (t: string, fill: string, tf = '') =>
  s('path', { d: SHAPES[t as keyof typeof SHAPES], fill, 'fill-rule': t === 'b' || t === 'n' ? 'evenodd' : 'nonzero', transform: tf });
const numeral = (n: number, x: number, y: number, size: number, fill = 'currentColor') =>
  s('text', { x, y, 'font-size': size, fill, 'text-anchor': 'middle', 'font-family': 'Anton, Impact, sans-serif', 'font-weight': 400 }, String(n));

// What stands in a square, drawn for the 65 px square of the pictures. It scales with the square.
export type Mark = { number: number } | { piece: string };
export const squareMark = (m: Mark) => s('svg', { viewBox: '0 0 65 65', class: 'mark', 'aria-hidden': 'true' },
  'piece' in m ? piecePath(m.piece, 'currentColor', 'translate(7.5 6) scale(.25)') : numeral(m.number, 32.5, 48, 38));

// One piece in its own 200 x 200 frame.
export const pieceMark = (t: string) => s('svg', { viewBox: '0 0 200 200', class: 'piece-mark', 'aria-hidden': 'true' }, piecePath(t, 'currentColor'));

// The large number or piece beside the hunt's headline, in the same frame. A number overhangs it a little at the top.
export const bigMark = (m: Mark) => s('svg', { viewBox: '0 0 200 200', class: 'hunt-figure', 'aria-hidden': 'true' },
  'piece' in m ? piecePath(m.piece, 'currentColor') : numeral(m.number, 125, 178, 210)) as SVGSVGElement;
// The ink of a figure in that frame, by height: where each piece begins on the left, in steps of 5 from the top.
const STEP = 5, profiles = new Map<string, number[]>();
function profile(t: string): number[] {
  let p = profiles.get(t);
  if (!p) {
    const ctx = document.createElement('canvas').getContext('2d')!, path = new Path2D(SHAPES[t as keyof typeof SHAPES]);
    p = Array.from({ length: 200 / STEP }, (_, i) => {
      for (let x = 0; x < 200; x++) for (let y = i * STEP; y < (i + 1) * STEP; y++) if (ctx.isPointInPath(path, x, y + 0.5)) return x;
      return 200;
    });
    profiles.set(t, p);
  }
  return p;
}
// Left edge of the ink between two heights. A number counts as a box.
export function inkLeft(m: Mark, from = 0, to = 200): number {
  if (!('piece' in m)) return 74;
  return Math.min(200, ...profile(m.piece).filter((_, i) => (i + 1) * STEP > from && i * STEP < to));
}
export const inkRight = (m: Mark): number => ('piece' in m ? ({ n: 178, r: 170, b: 166 } as Record<string, number>)[m.piece] ?? 168 : 175);

// The 3 x 3 grid with true numbers, 390 wide and 372 high from poster y `top`. lit: solved.
export const GRID_H = 372;
// One <g> for each of the nine tiles, in reading order.
export function gridArt(pieces: string, artDay: number, lit: boolean, top: number): SVGGElement {
  const art = sundayArt({ pieces }, artDay, lit, top);
  const g = s('g', { 'aria-hidden': 'true' }) as SVGGElement;
  for (const a of art.paths) { // a tile has no transform; the piece hiding on it follows
    if (!a.tf) g.append(s('g'));
    g.lastElementChild!.append(s('path', { d: a.d, fill: a.fill ?? BLACK.bg, transform: a.tf ?? '' }));
  }
  const open = [...g.children].filter((t) => t.childElementCount === 1);
  art.numbers.forEach((n, i) => open[i]!.append(numeral(n.text ?? 0, n.x, n.y, n.size, n.fill)));
  return g;
}
