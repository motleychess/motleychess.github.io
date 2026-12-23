// "You 32" over a row of small silhouettes. The same silhouettes as the poster, never redrawn.
import { SHAPES } from '../../kit/src/poster.js';
import { points } from '../../kit/src/chess.js';
import { h, s } from './dom';

const ORDER = 'kqrbnp';
const NAMES: Record<string, [string, string]> = { k: ['king', 'kings'], q: ['queen', 'queens'], r: ['rook', 'rooks'], b: ['bishop', 'bishops'], n: ['knight', 'knights'], p: ['pawn', 'pawns'] };

export function pieceIcon(t: string): SVGElement {
  return s('svg', { viewBox: '0 0 200 200', 'aria-hidden': 'true', class: 'icon' },
    s('path', { d: SHAPES[t as keyof typeof SHAPES], fill: 'currentColor', 'fill-rule': t === 'b' || t === 'n' ? 'evenodd' : 'nonzero' }));
}

// Words for screen readers: "king, queen, bishop, 6 knights, 2 pawns".
export function describe(pieces: string[]): string {
  return ORDER.split('').map((t) => {
    const c = pieces.filter((p) => p === t).length, [one, many] = NAMES[t]!;
    return c === 0 ? '' : c === 1 ? one : `${c} ${many}`;
  }).filter(Boolean).join(', ');
}

// board: 64 entries, capitals are the player. Pieces sorted king first, pawns last.
// lost: pieces that are gone for good, faded, after the others.
export function armyStrip(board: (string | null)[], white: boolean, label: string, lost: string[] = []): HTMLElement {
  const mine = board.filter((p): p is string => !!p && (p === p.toUpperCase()) === white).map((p) => p.toLowerCase());
  mine.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
  const pts = points(board, white);
  return h('section', { class: 'army', 'aria-label': `${label}: ${pts} points. ${describe(mine)}${lost.length ? `. Lost: ${describe(lost)}` : ''}` },
    h('p', { class: 'army-head', 'aria-hidden': 'true' }, h('span', {}, label), h('span', {}, pts)),
    h('p', { class: 'army-pieces', 'aria-hidden': 'true' }, ...mine.map(pieceIcon), ...lost.map((t) => {
      const icon = pieceIcon(t);
      icon.classList.add('is-lost');
      return icon;
    })));
}
