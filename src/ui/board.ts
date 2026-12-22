// The chess board: 64 real buttons, a8 first, h1 last. Capitals are the player (always white).
// Arrow keys move focus (one square is in the Tab order at a time); Enter or Space presses the square.
// Pieces are the kit's silhouettes, never redrawn.
import { SHAPES } from '../../kit/src/poster.js';
import { h, s } from './dom';

export type Cell = string | null;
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
  focus(i: number): void;
}

export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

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
  let rover = 0;

  const el = h('div', { class: 'board', role: 'group', 'aria-label': name });
  for (let i = 0; i < 64; i++) {
    const light = (Math.floor(i / 8) + (i % 8)) % 2 === 0;
    const b = h('button', { type: 'button', class: 'sq ' + (light ? 'sq-light' : 'sq-dark'), tabindex: -1, onclick: () => { setRover(i); onPress(i); } });
    cells.push(b);
    el.append(b);
  }

  function setRover(i: number) {
    cells[rover]!.tabIndex = -1;
    rover = i;
    cells[rover]!.tabIndex = 0;
  }
  setRover(0);

  el.addEventListener('keydown', (e) => {
    const i = cells.indexOf(e.target as HTMLButtonElement);
    if (i < 0) return;
    const r = Math.floor(i / 8), c = i % 8;
    const to = ({
      ArrowLeft: c > 0 ? i - 1 : i, ArrowRight: c < 7 ? i + 1 : i,
      ArrowUp: r > 0 ? i - 8 : i, ArrowDown: r < 7 ? i + 8 : i,
      Home: r * 8, End: r * 8 + 7,
    } as Record<string, number>)[e.key];
    if (to === undefined) return;
    e.preventDefault();
    setRover(to);
    cells[to]!.focus();
  });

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
      const sel = d.selected === i, target = tset.has(i), last = !!d.last && (d.last[0] === i || d.last[1] === i);
      b.classList.toggle('is-selected', sel);
      b.classList.toggle('is-target', target && !p);
      b.classList.toggle('is-capture', target && !!p);
      b.classList.toggle('is-last', last && !sel && !target);
      const extra: string[] = [];
      if (sel) extra.push('picked up');
      if (target) extra.push(p ? 'you can take it' : 'you can move here');
      if (ghost) extra.push(`your ${NAMES[ghost.toLowerCase()]} tried this square`);
      b.setAttribute('aria-label', label(i, p, extra));
      if (sel) b.setAttribute('aria-pressed', 'true'); else b.removeAttribute('aria-pressed');
    }
    if (d.selected !== null) setRover(d.selected);
    else if (!cells[rover]) setRover(0);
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
      return run(to, [{ transform: `translate(${dx * 100 / 0.82}%, ${dy * 100 / 0.82}%)` }, { transform: 'none' }], 160);
    },
    slideOutAndBack(from, to) {
      const [dx, dy] = offset(to, from), there = `translate(${dx * 100 / 0.82}%, ${dy * 100 / 0.82}%)`;
      return run(from, [{ transform: 'none' }, { transform: there, offset: 0.4 }, { transform: there, offset: 0.55 }, { transform: 'none' }], 420);
    },
    tip(at) {
      return run(at, [{ transform: 'none' }, { transform: 'rotate(90deg)' }], 600, '85% 100%').then(() => {
        cells[at]?.querySelector('.piece')?.classList.add('piece-fallen');
      });
    },
    focus(i) { setRover(i); cells[i]!.focus(); },
  };
}
