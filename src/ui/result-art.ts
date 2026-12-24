// The art of results: the mating piece with the fallen king, and the two kings of a draw. One source for the screen and
// the shared picture, in poster coordinates. No page code.
import { SHAPES } from '../../kit/src/poster.js';
import { drawLook } from '../game/game';
import type { Shape } from './art';

// The headline block of a low poster starts here. The art above it stands on the second line and is scaled about it.
export const HEAD = 446, GROUND = 432;

// The top of the art, and the span (x0 to x1) of whatever rises above the date row's bottom.
// tiles: it runs from side to side, and is this high.
export interface ArtBox { top: number; rise: [number, number] | null; tiles?: number }
export interface ResultArt { shapes: Shape[]; box: ArtBox }

const pieceShape = (t: string, fill: string, tf: string): Shape =>
  ({ d: SHAPES[t as keyof typeof SHAPES], fill, rule: t === 'b' || t === 'n' ? 'evenodd' : 'nonzero', tf });
const block = (d: string, fill: string): Shape => ({ d, fill, rule: 'nonzero', tf: '' });

// The mating piece, large, with the king of the other side lying at its foot, base to the left.
// The piece stands on y 432 of the poster, above the headline.
// Each piece: its transform, its top, and the span (x0 to x1) of whatever rises above the date row's bottom.
const LARGE = 'translate(-15 12) scale(2.1)';
const PIECES: Record<string, ArtBox & { tf: string }> = {
  n: { tf: LARGE, top: 16.2, rise: [190.6, 241.8] },
  q: { tf: LARGE, top: 16.2, rise: [165.6, 224.4] }, // the tops of the side balls reach 0.1 above the row: too little to count
  b: { tf: LARGE, top: 20.4, rise: [170, 221] },
  p: { tf: 'translate(3.2 48.4) scale(1.918)', top: 60, rise: null }, // its wide head would touch a long date
  k: { tf: LARGE, top: 12, rise: [138, 252] },
  // A little smaller too, so its battlements stay clear of the date row.
  r: { tf: 'translate(-5 32) scale(2)', top: 60, rise: null },
};

// A fallen king, his base to the left. x and y: the top left corner of his base; k: his size. He is 200 k long and
// 136 k wide. turned: his base to the right instead, and x and y its bottom right corner.
export const fallenKing = (fill: string, x: number, y: number, k: number, turned = false): Shape =>
  pieceShape('k', fill, turned ? `translate(${x - 200 * k} ${y + 32 * k}) scale(${k}) rotate(-90)` : `translate(${x + 200 * k} ${y - 32 * k}) scale(${k}) rotate(90)`);

export function mateArt(piece: string, fill: string, king: string): ResultArt {
  const t = piece in PIECES ? piece : 'q', box = PIECES[t]!;
  return { box, shapes: [pieceShape(t, fill, box.tf), fallenKing(king, 234, 338.2, 0.69)] };
}

// A draw: two kings of the same size, in one of three pictures (drawLook). For the colours see drawColours.
export function drawArt(yours: string, theirs: string, moves: number): ResultArt {
  const look = drawLook(moves), box: ArtBox = { top: 60, rise: null, tiles: 372 };
  // Both have fallen.
  if (look === 0) return { box: { top: 60, rise: null }, shapes: [fallenKing(yours, 18, 60, 1.34), fallenKing(theirs, 372, 432, 1.34, true)] };
  // Two tiles. The first reaches a little way under the second, starting 1 unit in from the corners, and where a foot
  // stands on a tile's edge, the tile leaves that edge to the foot: so no colour shows through as a thin line.
  if (look === 1) return { box, shapes: [ // side by side, one king upside down
    block('M0 60H195V61H203V431H195V432H184.9V428H10.1V432H0z', theirs), block('M195 60H205.1V64H379.9V60H390V432H195z', yours),
    pieceShape('k', yours, 'translate(-32.5 172) scale(1.3)'), pieceShape('k', theirs, 'translate(422.5 320) scale(1.3) rotate(180)')] };
  return { box, shapes: [ // one above the other, both fallen, with 18 on three sides
    block('M0 60H390V246H389V254H1V246H0z', theirs), block('M0 246H390V432H0z', yours),
    fallenKing(yours, 18, 78, 150 / 136), fallenKing(theirs, 372, 414, 150 / 136, true)] };
}
