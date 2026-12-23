// A full game of Beat my deal. One module, two pictures: beat-board and beat-check.
// data-screen on <html> follows what is on screen, so it always names the matching picture.
import { boardView, posterRoute, SAMPLES, styleOf, type BoardSample, type Table } from '../game/beat';
import { canUndo, targets, type Game } from '../game/game';
import { createMatch, REPLY_WAIT, type Happened } from '../game/match';
import { cap, NAMES, square, type Move } from '../game/puzzle';
import { applyTheme } from '../ui/theme';
import { button, buttonRow } from '../ui/controls';
import { createBoard, SLIDE } from '../ui/board';
import { h } from '../ui/dom';
import { liveRegion } from '../ui/live';
import { reducedMotion } from '../ui/motion';
import { playTop } from '../ui/play';
import { ignoreRepeats, ignoreRepeatTap } from '../ui/taps';
import type { Nav, Screen } from '../router';

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const TIP = 600; // SPEC Motion: the king tips over, then the result cuts in

// "Knight takes rook on e4", "Pawn to e8, now a queen". game: after the move.
function moveWords(game: Game, [from, to]: Move): string {
  const before = game.line.at(-2)?.position ?? game.start, piece = before[from]!.toLowerCase(), taken = before[to]!.toLowerCase();
  const now = game.board[to]!.toLowerCase();
  return `${NAMES[piece]} ${taken === '.' ? 'to' : `takes ${NAMES[taken]} on`} ${square(to)}${now === piece ? '' : `, now a ${NAMES[now]}`}`;
}

function render(t: Table, nav: Nav): HTMLElement {
  applyTheme(styleOf(t.deal).palette);
  // The opponent's wait begins once the player's piece has landed.
  const match = createMatch(t, { on, wait: (then) => { setTimeout(then, REPLY_WAIT + (reducedMotion() ? 0 : SLIDE)); } });
  let selected = match.selected;
  let sliding = false; // the reply is sliding in: still "Their turn", and no taps, until it lands
  let turn = 0; // what happened last, so a slide that was overtaken by an undo does nothing more

  const top = playTop();
  const { el: live, say } = liveRegion();
  const board = createBoard(press, 'Board. You are white');
  // Looks unavailable when there is nothing to take back, and says so to screen readers, but keeps focus.
  const back = !t.dare && button('Undo', 'second', () => { match.undo(); });
  const poster = button('Poster', 'second', () => {
    if (match.game.end) return; // the result is on its way
    const to = posterRoute(t);
    nav.go(to.name, to.params);
  });
  const frame = h('div', { class: 'frame play game' }, top.el, board.el, live, ignoreRepeats(buttonRow(back, poster)));

  const view = () => boardView(match.game, selected, t);
  function paint() {
    const { game } = match;
    if (!sliding) {
      const v = view();
      top.show({ lines: v.lines, note: v.note, piece: v.art.piece, fill: v.art.fill });
      if (frame.isConnected) document.documentElement.dataset.screen = v.screen;
    }
    board.draw({ board: game.board, selected, targets: selected === null ? [] : targets(game, selected), last: game.line.at(-1)?.move ?? null, ghost: null });
    if (back) { if (canUndo(game)) back.removeAttribute('aria-disabled'); else back.setAttribute('aria-disabled', 'true'); }
  }

  function press(i: number) {
    const { game } = match;
    if (sliding || game.end || game.turn !== 'you') return;
    if (selected !== null && targets(game, selected).includes(i)) {
      const from = selected;
      selected = null;
      match.play(from, i);
      return;
    }
    const count = i === selected ? 0 : targets(game, i).length;
    if (count) {
      selected = i;
      paint();
      say(`${cap(NAMES[game.board[i]!.toLowerCase()]!)} on ${square(i)} picked up. ${count} ${count === 1 ? 'square' : 'squares'} to go to.`);
    } else if (selected !== null) {
      selected = null;
      paint();
      say('Put down.');
    } else if (/[A-Z]/.test(game.board[i] ?? '')) say('That piece cannot move now.');
  }

  async function on({ kind, game, move, check, result }: Happened) {
    const mine = ++turn;
    selected = null;
    sliding = kind === 'reply' && !result;
    paint();
    if (!move) {
      say(`Move taken back. ${view().note[1]}. Your move.`);
      return;
    }
    await board.slideIn(...move);
    if (mine !== turn || !frame.isConnected) return;
    sliding = false;
    paint();
    const words = moveWords(game, move), said = kind === 'move' ? cap(words) : `They play ${words}`;
    if (!result) {
      say(`${said}${check ? ', check' : ''}. ${kind === 'move' ? 'Their turn' : check ? 'Check on you. Your move' : 'Your move'}.`);
      return;
    }
    const mate = game.end!.reason === 'mate';
    say(`${said}. ${mate ? `Checkmate. ${game.end!.result === 'won' ? 'You win' : 'You lose'}` : 'A draw. Nobody wins'}.`);
    if (mate) await board.tip(game.board.indexOf(game.end!.result === 'won' ? 'k' : 'K'));
    else if (!reducedMotion()) await wait(TIP);
    if (frame.isConnected) nav.replace(result.name, result.params);
  }

  frame.addEventListener('leave', () => match.leave());
  paint();
  // The router names the screen after this returns; put the right name back for a position with a check.
  queueMicrotask(() => { if (frame.isConnected) document.documentElement.dataset.screen = view().screen; });
  return ignoreRepeatTap(frame); // a double tap on Play must not press Poster
}

export const beatBoard = (name: BoardSample): Screen<Table> => ({
  sample: () => SAMPLES[name],
  title: (t) => (t.dare ? `Beat ${t.dare.moves}` : 'Beat my deal'),
  render,
});
