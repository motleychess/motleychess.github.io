// Poster to board, with Land (src/land.ts, SPEC Transitions): the poster's own pieces drop onto their real squares, as
// the picture is a count of the real army. For the Daily, Beat my deal, a dare and The Run.
// The board screen is put up at once and whole, as without it, and takes taps from the first moment: the first tap or key
// ends the animation and still counts. Focus and what is said move with the screen, not later.
import { SHAPES } from '../../kit/src/poster.js';
import { capture, hold, landOnBoard, type Flyer, type Part } from '../land';
import { reducedMotion } from './motion';
import { fitPlayTop } from './play';
import { sideways, stackNow } from './sideways';
import { sounds } from './sounds';

const QUICK = 0.5; // after a reroll or a replay of the same board
const PLACE = 470; // ms after the press, at full pace: the pieces come down
const shown = new Set<string>(); // the boards already reached from their poster: a replay goes at half pace
let rerolled = false;

// Reroll calls this just before its new poster is built, which takes it with takeReroll: that poster's Land goes at half pace.
export const markReroll = () => { rerolled = true; };
export function takeReroll(): boolean {
  const was = rerolled;
  rerolled = false;
  return was;
}

export interface ToBoard {
  piece: string; n: number; // the poster's kind of piece, and how many the player has
  key: string; // names the board, for a replay
  quick?: boolean; // the poster came from a reroll
}

// Call from the poster's play button. change: what the button did before, which puts up the board screen.
export function toBoard(poster: HTMLElement, o: ToBoard, change: () => void): void {
  const stage = poster.parentElement, art = poster.querySelector<SVGSVGElement>('.poster-art');
  const all = art?.querySelector<SVGGElement>(':scope > g[aria-hidden]');
  if (!stage || !art || !all || reducedMotion()) return change();

  // Before the change. Each piece as the poster draws it, with its collar or notch, so the first frame is the poster.
  const at = stage.getBoundingClientRect(), cover = all.querySelector<SVGPathElement>(':scope > path:last-child')?.getBoundingClientRect();
  const ground = Math.min(cover?.height ? cover.top : Infinity, art.getBoundingClientRect().bottom) - at.top; // held sideways, no cover
  const plain = SHAPES[o.piece as keyof typeof SHAPES], rule = o.piece === 'b' || o.piece === 'n' ? 'evenodd' : 'nonzero';
  const groups = [...all.children].map((g) => [...g.querySelectorAll<SVGPathElement>('path[data-land]')]).filter((p) => p.length);
  let from: Flyer[] = groups.map((paths) => {
    const caught = capture(paths, stage), main = caught.reduce((a, b) => (b.d.length > a.d.length ? b : a));
    // A part in another colour than its piece (the bishop's notch, in the background's) shows what is behind the piece.
    const parts: Part[] = caught.map((c) => ({ d: c.d, fill: c.fill, rule: c.rule ?? rule, ...(c.fill !== main.fill ? { to: 'square' as const } : {}) }));
    return { ...main, rule, parts, plain, alike: 'prqk'.includes(o.piece) };
  });
  // Bands: one large piece stands for them all. It comes apart into the army, one copy for each band, all in its place.
  if (art.dataset.look === 'bands' && from.length === 1) from = Array.from({ length: o.n }, () => ({ ...from[0]!, cut: true }));
  const held = hold(stage, poster, groups.flat()); // the words and the rest of the art
  (held.firstElementChild as HTMLElement).style.background = 'none'; // the board's squares come in behind it
  const heldArt = [...held.querySelectorAll('.poster-art > g[aria-hidden]:not(.headline)')]; // the tiles and stripes: they go in one step

  change();
  const screen = stage.firstElementChild as HTMLElement | null, board = screen?.querySelector<HTMLElement>('.board');
  if (poster.isConnected || !screen || !board) return;
  const pace = o.quick || shown.has(o.key) ? QUICK : 1;
  shown.add(o.key);
  // The layout as it will stay, now, before anything is measured.
  stackNow(screen);
  fitPlayTop(screen);
  // The player's pieces of the kind on the poster. Where there are not as many as it shows (a game under way, a day
  // resumed after a capture) a plain change: no piece ever goes to a wrong square.
  const to = [...board.querySelectorAll<SVGPathElement>('.piece-you path')].filter((p) => p.getAttribute('d') === plain);
  if (!from.length || to.length !== from.length) return;
  const others = [...board.querySelectorAll<SVGElement>('.piece')].filter((e) => !to.some((p) => e.contains(p)));
  // The words drop in; buttons under the board come up from below, so they never pass over it.
  const words = [...screen.querySelectorAll(':scope > .corner, .play-title, .play-note, :scope > .actions')];
  const under = (e: Element) => e.getBoundingClientRect().top >= board.getBoundingClientRect().bottom - 1;
  const text = words.filter((e) => !under(e)), rise = words.filter(under);

  let live = true, early = false;
  const tapped = () => { if (live) early = true; };
  addEventListener('pointerdown', tapped, true);
  addEventListener('keydown', tapped, true);
  board.classList.add('is-landing'); // the marks of a game under way come once it has landed
  const motion = landOnBoard({ stage, from, to, squares: [...board.children], others, text, rise, peek: screen.querySelector('.play-art'), peekFrom: sideways(screen) ? board.getBoundingClientRect().left : undefined, pace, held, art: heldArt, ground });
  screen.addEventListener('leave', () => motion.finish(), { once: true }); // Back in the middle
  void motion.finished.then(() => {
    live = false;
    board.classList.remove('is-landing');
    removeEventListener('pointerdown', tapped, true);
    removeEventListener('keydown', tapped, true);
  });
  sounds.landing(PLACE * pace, () => live && !early);
}
