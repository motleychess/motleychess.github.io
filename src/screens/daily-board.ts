// The Daily board: find the one first move, watch the reply, then finish the mate.
// One module, four pictures: daily-board, daily-selected, daily-wrong and daily-finish, and two samples without one:
// daily-help (a first visit) and daily-show (three wrong tries).
// data-screen on <html> follows what is on screen, so it always names the matching picture.
// On a first visit the note says how to move, until the first move. After three wrong tries Show me takes Poster's
// place: it plays the answer out, at the board's own pace, and opens the result, "Shown it".
import { apply, inCheck } from '../../kit/src/chess.js';
import {
  answer, canSelect, canShow, helpSeen, markHelpSeen, NAMES, pieceOf, play, restart, sample, show, solvedParams, square, start, streakNow, targets, triesSoFar,
  type Cell,
  type BoardSample, type Move, type PuzzleState,
} from '../game/puzzle';
import { dateLine } from '../game/daily';
import { createStore, store as savedStore, type Store } from '../store';
import { applyTheme } from '../ui/theme';
import { button, buttonRow, cornerSpeaker } from '../ui/controls';
import { BACK, createBoard } from '../ui/board';
import { homeRoute } from '../ui/home';
import { liveRegion } from '../ui/live';
import { reducedMotion } from '../ui/motion';
import { playTop } from '../ui/play';
import { sounds } from '../ui/sounds';
import { h } from '../ui/dom';
import { stackButtons } from '../ui/sideways';
import { toResult } from '../ui/to-result';
import type { Nav, Screen } from '../router';
import { dailySolved } from './daily-solved';

// home: opened from today's home poster, so Poster leads to whatever home is by then (it may be past midnight).
export type DailyBoardParams = { day: number; home?: boolean } | { sample: BoardSample };

const cap = (t: string) => t[0]!.toUpperCase() + t.slice(1);
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const REPLY_WAIT = 500; // SPEC Motion: the opponent waits, so the move is noticed
// A second tap on Solve it lands where Start again now is. Ignore Start again this long after the board opens,
// unless the player has already pressed a square (a double tap never does).
const SETTLE = 400;

function render(params: DailyBoardParams, nav: Nav): HTMLElement {
  // Samples play in a throwaway store, so opening a picture never touches saved progress.
  let st: PuzzleState, selected: number | null, mem: Store;
  if ('sample' in params) {
    ({ state: st, selected } = sample(params.sample));
    mem = createStore(null);
  } else {
    mem = savedStore();
    st = start(params.day, mem);
    selected = null;
    if (st.phase === 'solved' || st.phase === 'shown') {
      const view = dailySolved.render(solvedParams(st, mem), nav);
      queueMicrotask(() => { document.documentElement.dataset.screen = 'daily-solved'; });
      return view;
    }
  }
  // The pictures show the board as it is once the hint has gone; daily-help shows it.
  if ('sample' in params && params.sample !== 'daily-help') markHelpSeen(mem);
  const sampleName = 'sample' in params ? params.sample : null;
  const P = st.puzzle.style.palette;
  applyTheme(P);

  let showWrong = !!st.wrong && (sampleName === 'daily-wrong' || sampleName === 'daily-show');
  let help = !helpSeen(mem) && st.phase === 'first' && !st.tries; // until the first move
  let showing = false; // Show me is playing the answer
  let busy = false;
  let mating = false;
  let replying = false; // the reply is sliding in: still "Their turn" until it lands
  const opened = performance.now();
  let pressedSquare = false;

  // Looks the same while locked, but says so to screen readers, and keeps focus.
  const startAgain = button('Start again', 'second', () => {
    if (busy || st.phase === 'solved' || st.phase === 'shown' || (!pressedSquare && performance.now() - opened < SETTLE)) return;
    st = restart(st, mem);
    selected = null; showWrong = false;
    say('Back to the start. ' + (st.tries ? triesSoFar(st.tries) : ''));
    paint();
  });
  const lock = (on: boolean) => {
    busy = on;
    if (on) startAgain.setAttribute('aria-disabled', 'true'); else startAgain.removeAttribute('aria-disabled');
  };

  const top = playTop();
  const { el: live, say } = liveRegion();
  const board = createBoard(press, 'Board. White to play');
  // Poster, or Show me after three wrong tries. One button, so focus stays on it when it changes.
  const left = button('Poster', 'second', () => {
    if (canShow(st) || showing) return void showMe();
    const to = 'day' in params && params.home ? homeRoute() : { name: 'daily-poster', params: { day: st.day } };
    nav.go(to.name, to.params);
  });
  const frame = h('div', { class: 'frame play side' },
    cornerSpeaker(say), top.el, board.el, live,
    buttonRow(left, startAgain));
  stackButtons(frame);

  // daily-help and daily-show keep their own names, for review.
  const own = sampleName === 'daily-help' || sampleName === 'daily-show' ? sampleName : null;
  const words = () => (own ? { ...view(), screen: own } : view());
  function view(): { lines: [string, string]; note: [string, string]; piece: string; screen: string } {
    const sel = selected !== null ? st.board[selected]!.toLowerCase() : null;
    const finishNote: [string, string] = ['Right first move.', 'One more to mate.'];
    const baseNote: [string, string] = help ? ['Tap a piece,', 'then its square.'] : st.phase === 'first' ? ['White to play.', 'Mate in two.'] : finishNote;
    if (mating) return { lines: ['Check', 'mate'], note: ['Mate in two.', 'Solved.'], piece: pieceOf(st, st.last) ?? 'k', screen: 'daily-finish' };
    if (sel) return { lines: [cap(NAMES[sel]!), 'to move'], note: baseNote, piece: sel, screen: 'daily-selected' };
    if (showWrong && st.wrong) {
      return { lines: ['Not that', 'one'], note: [triesSoFar(st.tries), 'Have another go.'], piece: st.board[st.wrong[0]]!.toLowerCase(), screen: 'daily-wrong' };
    }
    if (st.phase === 'reply' || replying) return { lines: ['Their', 'turn'], note: ['Right first move.', 'Now they answer.'], piece: pieceOf(st, st.last) ?? st.puzzle.piece, screen: 'daily-board' };
    if (st.phase === 'finish') return { lines: ['Now', 'finish it'], note: finishNote, piece: pieceOf(st, st.last) ?? st.puzzle.piece, screen: 'daily-finish' };
    return { lines: ['Your', 'move'], note: baseNote, piece: st.puzzle.piece, screen: 'daily-board' };
  }

  function paint() {
    const w = words();
    top.show(w);
    const label = canShow(st) || showing ? 'Show me' : 'Poster';
    if (left.textContent !== label) left.textContent = label;
    const ghost = showWrong && st.wrong ? { at: st.wrong[1], piece: st.board[st.wrong[0]]! } : null;
    board.draw({
      board: st.board, selected, targets: selected !== null ? targets(st, selected) : [],
      last: ghost ? st.wrong : st.last, ghost,
    });
    if (frame.isConnected) document.documentElement.dataset.screen = w.screen;
  }

  const moveWords = (m: Move, piece: string) => `${cap(NAMES[piece.toLowerCase()]!)} to ${square(m[1])}`;

  async function press(i: number) {
    pressedSquare = true;
    if (busy) return;
    if (selected !== null && targets(st, selected).includes(i)) return move(selected, i);
    if (canSelect(st, i) && i !== selected) {
      selected = i; showWrong = false;
      paint();
      sounds.select(st.board[i]!, i);
      say(`${cap(NAMES[st.board[i]!.toLowerCase()]!)} on ${square(i)} picked up. ${targets(st, i).length} squares to go to.`);
      return;
    }
    if (selected !== null) { selected = null; paint(); say('Put down.'); }
  }

  async function move(from: number, to: number) {
    const piece = st.board[from]!, before = st.board, streak = streakNow(undefined, mem);
    const r = play(st, from, to, mem);
    if (r.outcome === 'illegal') return;
    if (help) { help = false; markHelpSeen(mem); }
    lock(true);
    selected = null;
    if (r.outcome === 'wrong') {
      showWrong = false;
      paint();
      sounds.wrong(reducedMotion() ? 0 : BACK);
      await board.slideOutAndBack(from, to);
      if (solvedElsewhere()) return; // stays locked: the result takes over
      st = r.state; showWrong = true;
      paint();
      say(`${moveWords([from, to], piece)}. Not that one. ${triesSoFar(st.tries)} Have another go.${canShow(st) ? ' Or press Show me for the answer.' : ''}`);
      lock(false);
      return;
    }
    st = r.state;
    if (r.outcome === 'mate') {
      mating = true;
      paint();
      await board.slideIn(from, to);
      if (frame.isConnected) sounds.landed(to, before, st.board, false, 'mate');
      say(`${moveWords([from, to], piece)}. Checkmate.`);
      if (!(await toResult({ frame, board, at: to, piece: st.board[to]!, king: st.board.indexOf('k'), mateArt: true, change: () => nav.replace('daily-solved', solvedParams(st, mem)) }))) return;
      if (streakNow(undefined, mem) > streak) sounds.streak();
      return;
    }
    // Right first move: their turn, a pause, then the reply.
    paint();
    await board.slideIn(from, to);
    if (frame.isConnected) sounds.landed(to, before, st.board);
    say(`${moveWords([from, to], piece)}${inCheck(st.board, false) ? ', check' : ''}. Right first move. Their turn.`);
    await wait(REPLY_WAIT);
    if (!frame.isConnected) return;
    const asked = st.board;
    st = answer(st);
    replying = true;
    paint();
    if (st.answer) await board.slideIn(...st.answer);
    if (solvedElsewhere()) return; // stays locked: the result takes over
    // The words change and the board takes taps in the same moment.
    replying = false;
    lock(false);
    paint();
    if (st.answer) {
      sounds.landed(st.answer[1], asked, st.board, true);
      const p = st.board[st.answer[1]]!;
      say(`They play ${NAMES[p.toLowerCase()]} to ${square(st.answer[1])}${inCheck(st.board, true) ? ', check' : ''}. Now finish it: one more move to mate.`);
    }
  }

  // Show me: the moves still to play, each as a move on the board looks, then the result. Another tab may have solved
  // the day by now: then its result, as solved.
  async function showMe() {
    if (busy || !canShow(st)) return;
    const r = show(st, mem);
    if (r.state.phase === 'solved') return void nav.replace('daily-solved', solvedParams(r.state, mem));
    if (!r.line.length) return;
    lock(true);
    showing = true; selected = null; showWrong = false; help = false;
    say('The answer.');
    let board0: Cell[] = st.board;
    for (const [n, m] of r.line.entries()) {
      const theirs = n === r.line.length - 2, last = n === r.line.length - 1, piece = board0[m[0]]!;
      const next = apply(board0, ...m) as Cell[];
      if (n) await wait(REPLY_WAIT); // as the reply waits, so each move is noticed
      if (!frame.isConnected) return;
      if (last) mating = true;
      st = { ...st, board: next, last: m, wrong: null, phase: last ? 'shown' : theirs ? 'finish' : 'reply' };
      if (theirs) replying = true;
      paint();
      await board.slideIn(...m);
      if (!frame.isConnected) return;
      replying = false;
      sounds.landed(m[1], board0, next, theirs, last ? 'mate' : undefined);
      say(theirs ? `They play ${NAMES[piece.toLowerCase()]} to ${square(m[1])}${inCheck(next, true) ? ', check' : ''}.`
        : `${moveWords(m, piece)}${last ? '. Checkmate' : inCheck(next, false) ? ', check' : ''}.`);
      board0 = next;
    }
    const at = r.line.at(-1)![1];
    await toResult({ frame, board, at, piece: st.board[at]!, king: st.board.indexOf('k'), mateArt: true, change: () => nav.replace('daily-solved', solvedParams(r.state, mem)) });
  }

  // Another tab may solve this day. When this one is looked at again, or the other tab saves, show the result.
  const day = 'day' in params ? params.day : null;
  // Checked when another tab saves or this one is looked at again (unless a move is under way), and again
  // whenever a move ends, before the board takes taps, so a solve that came in mid-move is not missed.
  // Samples have no day and never look at saved data.
  function solvedElsewhere(): boolean {
    if (day === null || !frame.isConnected) return false;
    const now = start(day, mem);
    if (now.phase !== 'solved' && now.phase !== 'shown') return false;
    nav.replace('daily-solved', solvedParams(now, mem));
    return true;
  }
  const recheck = () => {
    if (!frame.isConnected) return leave();
    if (busy || document.visibilityState === 'hidden') return;
    solvedElsewhere();
  };
  function leave() {
    window.removeEventListener('storage', recheck);
    document.removeEventListener('visibilitychange', recheck);
  }
  if (day !== null) {
    window.addEventListener('storage', recheck);
    document.addEventListener('visibilitychange', recheck);
    frame.addEventListener('leave', leave);
  }

  paint();
  // The router names the screen after this returns; put the right name back for a restored or sample state.
  const first = words().screen;
  queueMicrotask(() => { if (frame.isConnected) document.documentElement.dataset.screen = first; });
  return frame;
}

const title = (p: DailyBoardParams) => ('day' in p ? dateLine(p.day) : 'Daily');

export const dailyBoard = (name: BoardSample): Screen<DailyBoardParams> => ({
  sample: () => ({ sample: name }),
  title,
  render,
});
