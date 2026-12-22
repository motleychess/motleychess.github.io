// The Daily board: find the one first move, watch the reply, then finish the mate.
// One module, four pictures: daily-board, daily-selected, daily-wrong and daily-finish.
// data-screen on <html> follows what is on screen, so it always names the matching picture.
import { SHAPES } from '../../kit/src/poster.js';
import { inCheck } from '../../kit/src/chess.js';
import {
  answer, canSelect, NAMES, pieceOf, play, restart, sample, solvedParams, square, start, targets, triesSoFar,
  type BoardSample, type Move, type PuzzleState,
} from '../game/puzzle';
import { dateLine, isSunday, today } from '../game/daily';
import { createStore, store as savedStore, type Store } from '../store';
import { applyTheme } from '../ui/theme';
import { button, buttonRow } from '../ui/controls';
import { createBoard } from '../ui/board';
import { h, s } from '../ui/dom';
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

// The large silhouette at the top right, in stripe 1. Uniform scale only.
function art(piece: string): SVGElement {
  return s('svg', { viewBox: '0 0 200 200', class: 'play-art', 'aria-hidden': 'true' },
    s('path', { d: SHAPES[piece as keyof typeof SHAPES], fill: 'currentColor', 'fill-rule': piece === 'b' || piece === 'n' ? 'evenodd' : 'nonzero' }));
}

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
    if (st.phase === 'solved') {
      const view = dailySolved.render(solvedParams(st, mem), nav);
      queueMicrotask(() => { document.documentElement.dataset.screen = 'daily-solved'; });
      return view;
    }
  }
  const P = st.puzzle.style.palette;
  applyTheme(P);

  let showWrong = !!st.wrong && 'sample' in params && params.sample === 'daily-wrong';
  let busy = false;
  let mating = false;
  let replying = false; // the reply is sliding in: still "Their turn" until it lands
  const opened = performance.now();
  let pressedSquare = false;

  // Looks the same while locked, but says so to screen readers, and keeps focus.
  const startAgain = button('Start again', 'second', () => {
    if (busy || st.phase === 'solved' || (!pressedSquare && performance.now() - opened < SETTLE)) return;
    st = restart(st, mem);
    selected = null; showWrong = false;
    say('Back to the start. ' + (st.tries ? triesSoFar(st.tries) : ''));
    paint();
  });
  const lock = (on: boolean) => {
    busy = on;
    if (on) startAgain.setAttribute('aria-disabled', 'true'); else startAgain.removeAttribute('aria-disabled');
  };

  const title = h('h1', { class: 'play-title', tabindex: -1, 'data-focus': true });
  const note = h('p', { class: 'play-note' });
  const top = h('header', { class: 'play-top' }, title, note);
  const live = h('p', { class: 'visually-hidden', 'aria-live': 'polite' });
  const board = createBoard(press, 'Board. White to play');
  const frame = h('div', { class: 'frame play' },
    top, board.el, live,
    buttonRow(
      button('Poster', 'second', () => {
        if ('day' in params && params.home) {
          const d = today();
          nav.go(isSunday(d) ? 'sunday-poster' : 'daily-poster', { day: d, home: true });
        } else nav.go('daily-poster', { day: st.day });
      }),
      startAgain,
    ));

  function words(): { lines: [string, string]; note: [string, string]; piece: string; screen: string } {
    const sel = selected !== null ? st.board[selected]!.toLowerCase() : null;
    const finishNote: [string, string] = ['Right first move.', 'One more to mate.'];
    const baseNote: [string, string] = st.phase === 'first' ? ['White to play.', 'Mate in two.'] : finishNote;
    if (mating) return { lines: ['Check', 'mate'], note: ['Mate in two.', 'Solved.'], piece: pieceOf(st, st.last) ?? 'k', screen: 'daily-finish' };
    if (sel) return { lines: [cap(NAMES[sel]!), 'to move'], note: baseNote, piece: sel, screen: 'daily-selected' };
    if (showWrong && st.wrong) {
      return { lines: ['Not that', 'one'], note: [triesSoFar(st.tries), 'Have another go.'], piece: st.board[st.wrong[0]]!.toLowerCase(), screen: 'daily-wrong' };
    }
    if (st.phase === 'reply' || replying) return { lines: ['Their', 'turn'], note: ['Right first move.', 'Now they answer.'], piece: pieceOf(st, st.last) ?? st.puzzle.piece, screen: 'daily-board' };
    if (st.phase === 'finish') return { lines: ['Now', 'finish it'], note: finishNote, piece: pieceOf(st, st.last) ?? st.puzzle.piece, screen: 'daily-finish' };
    return { lines: ['Your', 'move'], note: baseNote, piece: st.puzzle.piece, screen: 'daily-board' };
  }

  let shownArt = '';
  function paint() {
    const w = words();
    title.replaceChildren(h('span', {}, w.lines[0]), h('span', {}, w.lines[1]));
    note.replaceChildren(w.note[0], h('br'), w.note[1]);
    if (shownArt !== w.piece) { top.querySelector('.play-art')?.remove(); top.append(art(w.piece)); shownArt = w.piece; }
    const ghost = showWrong && st.wrong ? { at: st.wrong[1], piece: st.board[st.wrong[0]]! } : null;
    board.draw({
      board: st.board, selected, targets: selected !== null ? targets(st, selected) : [],
      last: ghost ? st.wrong : st.last, ghost,
    });
    if (frame.isConnected) document.documentElement.dataset.screen = w.screen;
  }

  function say(text: string) {
    live.textContent = '';
    // A fresh node each time, so the same words twice are still read out.
    requestAnimationFrame(() => { live.textContent = text; });
  }

  const moveWords = (m: Move, piece: string) => `${cap(NAMES[piece.toLowerCase()]!)} to ${square(m[1])}`;

  async function press(i: number) {
    pressedSquare = true;
    if (busy) return;
    if (selected !== null && targets(st, selected).includes(i)) return move(selected, i);
    if (canSelect(st, i) && i !== selected) {
      selected = i; showWrong = false;
      paint();
      say(`${cap(NAMES[st.board[i]!.toLowerCase()]!)} on ${square(i)} picked up. ${targets(st, i).length} squares to go to.`);
      return;
    }
    if (selected !== null) { selected = null; paint(); say('Put down.'); }
  }

  async function move(from: number, to: number) {
    const piece = st.board[from]!;
    const r = play(st, from, to, mem);
    if (r.outcome === 'illegal') return;
    lock(true);
    selected = null;
    if (r.outcome === 'wrong') {
      showWrong = false;
      paint();
      await board.slideOutAndBack(from, to);
      if (solvedElsewhere()) return; // stays locked: the result takes over
      st = r.state; showWrong = true;
      paint();
      say(`${moveWords([from, to], piece)}. Not that one. ${triesSoFar(st.tries)} Have another go.`);
      lock(false);
      return;
    }
    st = r.state;
    if (r.outcome === 'mate') {
      mating = true;
      paint();
      await board.slideIn(from, to);
      say(`${moveWords([from, to], piece)}. Checkmate.`);
      await board.tip(st.board.indexOf('k'));
      if (frame.isConnected) nav.replace('daily-solved', solvedParams(st, mem));
      return;
    }
    // Right first move: their turn, a pause, then the reply.
    paint();
    await board.slideIn(from, to);
    say(`${moveWords([from, to], piece)}${inCheck(st.board, false) ? ', check' : ''}. Right first move. Their turn.`);
    await wait(REPLY_WAIT);
    if (!frame.isConnected) return;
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
      const p = st.board[st.answer[1]]!;
      say(`They play ${NAMES[p.toLowerCase()]} to ${square(st.answer[1])}${inCheck(st.board, true) ? ', check' : ''}. Now finish it: one more move to mate.`);
    }
  }

  // Another tab may solve this day. When this one is looked at again, or the other tab saves, show the result.
  const day = 'day' in params ? params.day : null;
  // Checked when another tab saves or this one is looked at again (unless a move is under way), and again
  // whenever a move ends, before the board takes taps, so a solve that came in mid-move is not missed.
  // Samples have no day and never look at saved data.
  function solvedElsewhere(): boolean {
    if (day === null || !frame.isConnected) return false;
    const now = start(day, mem);
    if (now.phase !== 'solved') return false;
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
