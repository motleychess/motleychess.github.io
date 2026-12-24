// Drawing for the Sunday special, Hidden army: the poster grid, and the numbers and pieces in its squares.
import { PALETTES, SHAPES } from '../../kit/src/poster.js';
import { sundayPieces } from './art';
import { drawShape } from './poster';
import { applyTheme } from './theme';
import { s } from './dom';
import { HIGHEST } from './sideways';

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
// How far the ink of a number reaches from its middle, at 125: to the left, to the right, and up from its foot at 178.
function numberInk(n: number): [number, number, number] {
  const ctx = document.createElement('canvas').getContext('2d')!;
  ctx.font = '400 210px Anton, Impact, sans-serif';
  ctx.textAlign = 'center';
  const m = ctx.measureText(String(n));
  return [m.actualBoundingBoxLeft, m.actualBoundingBoxRight, m.actualBoundingBoxAscent];
}
// Left edge of the ink between two heights. A number counts as a box.
export function inkLeft(m: Mark, from = 0, to = 200): number {
  if (!('piece' in m)) return 125 - numberInk(m.number)[0];
  return Math.min(200, ...profile(m.piece).filter((_, i) => (i + 1) * STEP > from && i * STEP < to));
}
export const inkRight = (m: Mark): number => ('piece' in m ? ({ n: 178, r: 170, b: 166 } as Record<string, number>)[m.piece] ?? 168 : 125 + numberInk(m.number)[1]);

// Top of the ink at the right side: one height for all pieces and one for all numbers, so neither changes size.
export const inkTop = (m: Mark): number => ('piece' in m ? HIGHEST : 178 - numberInk(8)[2]);

// The 3 x 3 grid from poster y `top`: one <g class="grid-tile"> for each of the nine tiles, in reading order.
// onWall: the tile of the wall cuts it off at the sides and the foot, so it goes on past them and needs no cover.
export function gridArt(pieces: string, artDay: number, lit: boolean, top: number, onWall = false): SVGGElement {
  const art = sundayPieces(pieces, artDay, lit, top, onWall);
  return s('g', { 'aria-hidden': 'true' },
    ...art.pieces.map((p) => s('g', { class: 'grid-tile' }, ...p.shapes.map(drawShape), ...(p.digit ? [numeral(p.digit.text, p.digit.x, p.digit.y, p.digit.size, p.digit.fill)] : []))),
    ...(onWall ? [] : [drawShape(art.cover)])) as SVGGElement;
}
