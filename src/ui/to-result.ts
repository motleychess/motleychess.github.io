// Checkmate to result, with Land (src/land.ts, SPEC Transitions): 450 ms after the mating move lands, the piece that gave
// mate grows from its square into the result, and the king falls from his. For Beat my deal, the Daily and The Run, won or
// lost. The result screen is put up at once and whole, as without it, and takes taps from the first moment: the first tap
// or key ends the animation and still counts. Focus and what is said move with the screen, not later.
// With reduced motion, and for a result without the mating piece and the fallen king (a draw, a dare), the king tips on
// the board and the screen changes after it, as before.
import { growToResult, hold, holdBoard } from '../land';
import type { BoardView } from './board';
import { reducedMotion } from './motion';
import { fitResultNow } from './result';

export const MATE_WAIT = 450; // ms after the mating move lands

// The results that show the mating piece and the fallen king (matePicture). Dares show their poster instead.
const MATE_ART = new Set(['beat-won', 'beat-lost', 'run-end', 'daily-solved']);
export const showsMate = (screen: string) => MATE_ART.has(screen);

// The colours of the screen going away, kept on its copies: the result may have other colours (a loss), and the copies
// would take them at once from the variables.
const VARS = ['--bg', '--ink', '--btn', '--on', '--them', '--front', '--stripe', '--stripe-2', '--light', '--dark', '--sheet-btn', '--sheet-on', '--mark'];
function keepColours(...copies: HTMLElement[]) {
  const k = getComputedStyle(document.documentElement);
  for (const e of copies) for (const v of VARS) e.style.setProperty(v, k.getPropertyValue(v));
}

// Waits ms, or until the screen goes: then false, and no timer is left.
function waitOn(frame: HTMLElement, ms: number): Promise<boolean> {
  return new Promise((done) => {
    const gone = () => { clearTimeout(timer); done(false); };
    const timer = setTimeout(() => { frame.removeEventListener('leave', gone); done(frame.isConnected); }, ms);
    frame.addEventListener('leave', gone, { once: true });
  });
}

export interface ToResult {
  frame: HTMLElement; // the board screen
  board: BoardView;
  at: number; // the square of the piece that gave mate
  piece: string; // that piece, as on the board
  king: number; // the square of the mated king
  mateArt: boolean; // the result shows the mating piece and the fallen king
  change: () => void; // puts up the result screen (nav.replace)
}

// Call once the mating move has landed. Resolves true once the result screen is up, false if the board was left first.
export async function toResult({ frame, board, at, piece, king, mateArt, change }: ToResult): Promise<boolean> {
  const stage = frame.parentElement;
  if (reducedMotion() || !mateArt || !stage) {
    await board.tip(king);
    if (!frame.isConnected) return false;
    change();
    return true;
  }
  if (!(await waitOn(frame, MATE_WAIT))) return false;
  const win = board.pieceAt(at), fallen = board.pieceAt(king);
  if (!win || !fallen) { change(); return true; }

  // Before the change: the board without the two pieces, and the words, the buttons and the large piece above the board.
  const held = holdBoard(stage, board.el, win, fallen), art = frame.querySelector<HTMLElement>('.play-art'), top = frame.querySelector('.play-top');
  const words = hold(stage, frame); // the board and the large piece stay in it unseen, so nothing else moves
  words.querySelectorAll<HTMLElement>('.board, .play-art').forEach((e) => { e.style.visibility = 'hidden'; });
  let peek: HTMLElement | undefined;
  if (art && top && getComputedStyle(art).display !== 'none') {
    const a = stage.getBoundingClientRect(), r = top.getBoundingClientRect();
    peek = document.createElement('div'); // cut to the header, so held sideways it never passes over the board
    peek.style.cssText = `position:absolute;left:${r.left - a.left}px;top:${r.top - a.top}px;width:${r.width}px;height:${r.height}px;overflow:hidden`;
    const one = hold(stage, art as unknown as HTMLElement);
    one.style.left = `${parseFloat(one.style.left) - (r.left - a.left)}px`; one.style.top = `${parseFloat(one.style.top) - (r.top - a.top)}px`;
    peek.append(one);
  }
  keepColours(held.copy, words, ...(peek ? [peek] : []));

  change();
  const screen = stage.firstElementChild as HTMLElement | null;
  if (frame.isConnected || !screen) return true;
  const to = screen.querySelector<SVGPathElement>('[data-land="win"]'), down = screen.querySelector<SVGPathElement>('[data-land="king"]');
  if (!to || !down) return true;
  fitResultNow(screen); // the layout as it will stay, now, before anything is measured
  const text = [...screen.querySelectorAll(':scope > .date-row')];
  const rise = [...screen.querySelectorAll('.solved-title .headline, :scope > .result-note, :scope > .actions')];
  const motion = growToResult({ stage, held, win: to, king: down, text, rise, words, peek, alike: 'prqk'.includes(piece.toLowerCase()) });
  screen.addEventListener('leave', () => motion.finish(), { once: true }); // Back in the middle
  return true;
}
