// The chess board: 64 real buttons, a8 first, h1 last. Capitals are the player (always white).
// Arrow keys move focus (one square is in the Tab order at a time); Enter or Space presses the square.
// Pieces are the kit's silhouettes, never redrawn.
import { SHAPES } from '../../kit/src/poster.js';
import { arrowGrid } from './grid';
import { reducedMotion } from './motion';
import { ignoreRepeats } from './taps';
import { h, s } from './dom';

// Said when a piece is picked up.
export const pickedUp = (name: string, square: string, count: number) =>
  `${name[0]!.toUpperCase()}${name.slice(1)} on ${square} picked up. ${count} ${count === 1 ? 'square' : 'squares'} to go to.`;

export type Cell = string | null;
const WIDE = 0.8; // a piece's share of its square, as .piece in style.css
export const SLIDE = 160, TIP = 600; // ms, SPEC Motion
const WRONG = 420, STAY = 0.55; // ms: there and back again, and the part of it before the way back
export const BACK = WRONG * STAY; // when a wrong move starts to slide home
export type Move = [from: number, to: number];

const NAMES: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
export const squareName = (i: number) => 'abcdefgh'[i % 8]! + (8 - Math.floor(i / 8));
const mine = (p: string) => p === p.toUpperCase();

export interface BoardDraw {
  board: Cell[];
  selected: number | null;
  targets: number[];
  last: Move | null;
  // A move that was tried and taken back: the piece shows faded on the square it tried.
  ghost: { at: number; piece: string } | null;
  // A square tapped once, waiting for a second tap: ringed as a capture is, with no other squares marked.
  ring?: number | null;
}

export interface BoardView {
  el: HTMLElement;
  draw(d: BoardDraw): void;
  // The piece now on `to` slides in from `from`.
  slideIn(from: number, to: number): Promise<void>;
  // The piece on `from` slides to `to` and back again.
  slideOutAndBack(from: number, to: number): Promise<void>;
  // The king on `at` tips over.
  tip(at: number): Promise<void>;
  // The silhouette of the piece on a square, for Land (ui/to-result.ts).
  pieceAt(i: number): SVGPathElement | null;
  focus(i: number): void;
}

function pieceSvg(p: string): SVGElement {
  const t = p.toLowerCase();
  return s('svg', { viewBox: '0 0 200 200', class: 'piece ' + (mine(p) ? 'piece-you' : 'piece-them'), 'aria-hidden': 'true' },
    s('path', { d: SHAPES[t as keyof typeof SHAPES], fill: 'currentColor', 'fill-rule': t === 'b' || t === 'n' ? 'evenodd' : 'nonzero' }));
}

// A legal empty square: a true circle, about a quarter of the square wide.
const dotSvg = () => s('svg', { viewBox: '0 0 100 100', class: 'dot', 'aria-hidden': 'true' }, s('circle', { cx: 50, cy: 50, r: 10, fill: 'currentColor' }));

export function label(i: number, p: Cell, extra: string[] = []): string {
  const who = p ? `${mine(p) ? 'your' : 'their'} ${NAMES[p.toLowerCase()]}` : 'empty';
  return [squareName(i), who, ...extra].join(', ');
}

export function createBoard(onPress: (i: number) => void, name = 'Board'): BoardView {
  const cells: HTMLButtonElement[] = [];
  const shown: string[] = Array(64).fill('');

  const el = ignoreRepeats(h('div', { class: 'board', role: 'group', 'aria-label': name }));
  for (let i = 0; i < 64; i++) {
    const light = (Math.floor(i / 8) + (i % 8)) % 2 === 0;
    const b = h('button', { type: 'button', class: 'sq ' + (light ? 'sq-light' : 'sq-dark'), tabindex: -1, onclick: () => { grid.rove(i); onPress(i); } });
    cells.push(b);
    el.append(b);
  }

  const grid = arrowGrid(el, cells, 8);

  function draw(d: BoardDraw) {
    const tset = new Set(d.targets);
    for (let i = 0; i < 64; i++) {
      const p = d.board[i] ?? null, b = cells[i]!;
      const ghost = !p && d.ghost?.at === i ? d.ghost.piece : null;
      const dot = !p && tset.has(i);
      const key = (p ?? '') + '|' + (ghost ?? '') + '|' + (dot ? '.' : '');
      if (shown[i] !== key) {
        b.replaceChildren(...(p ? [pieceSvg(p)] : ghost ? [pieceSvg(ghost)] : []), ...(dot ? [dotSvg()] : []));
        if (ghost) b.firstElementChild!.classList.add('piece-ghost');
        shown[i] = key;
      }
      const ringed = d.ring === i;
      const sel = d.selected === i, target = tset.has(i) || ringed, last = !!d.last && (d.last[0] === i || d.last[1] === i);
      b.classList.toggle('is-selected', sel);
      b.classList.toggle('is-target', target && !p && !ringed);
      b.classList.toggle('is-capture', (target && !!p) || ringed);
      b.classList.toggle('is-last', last && !sel && !target);
      const extra: string[] = [];
      if (sel) extra.push('picked up');
      if (ringed) extra.push('press again to play here and end your other game');
      else if (target) extra.push(p ? 'you can take it' : 'you can move here');
      if (ghost) extra.push(`your ${NAMES[ghost.toLowerCase()]} tried this square`);
      b.setAttribute('aria-label', label(i, p, extra));
      if (sel) b.setAttribute('aria-pressed', 'true'); else b.removeAttribute('aria-pressed');
    }
    if (d.selected !== null) grid.rove(d.selected);
  }

  // Offset of square `a` from square `b`, as a share of one square.
  const offset = (a: number, b: number) => [(a % 8) - (b % 8), Math.floor(a / 8) - Math.floor(b / 8)] as const;

  async function run(i: number, frames: Keyframe[], ms: number, origin?: string) {
    const svg = cells[i]?.querySelector<SVGElement>('.piece');
    if (!svg || reducedMotion() || typeof svg.animate !== 'function') return;
    svg.classList.add('moving');
    if (origin) svg.style.transformOrigin = origin;
    try { await svg.animate(frames, { duration: ms, easing: 'ease-in-out', fill: 'none' }).finished; } catch { /* cancelled */ }
    svg.classList.remove('moving');
  }

  return {
    el,
    draw,
    slideIn(from, to) {
      const [dx, dy] = offset(from, to);
      return run(to, [{ transform: `translate(${dx * 100 / WIDE}%, ${dy * 100 / WIDE}%)` }, { transform: 'none' }], SLIDE);
    },
    slideOutAndBack(from, to) {
      const [dx, dy] = offset(to, from), there = `translate(${dx * 100 / WIDE}%, ${dy * 100 / WIDE}%)`;
      return run(from, [{ transform: 'none' }, { transform: there, offset: 0.4 }, { transform: there, offset: STAY }, { transform: 'none' }], WRONG);
    },
    tip(at) {
      // With reduced motion the king lies there at once, and the position stays just as long, to be seen and read out.
      const hold = reducedMotion() ? new Promise<void>((done) => setTimeout(done, TIP)) : null;
      return run(at, [{ transform: 'none' }, { transform: 'rotate(90deg)' }], TIP, '85% 100%').then(() => {
        cells[at]?.querySelector('.piece')?.classList.add('piece-fallen');
        return hold ?? undefined;
      });
    },
    pieceAt: (i) => cells[i]?.querySelector<SVGPathElement>('.piece path') ?? null,
    focus: grid.focus,
  };
}
