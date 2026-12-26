// The board of a full game, shared by Beat my deal and The Run: picking up and moving, the slides, the waits, and what
// is said to screen readers. What differs between them (words, buttons, saving) comes from the screen.
import { canUndo, targets, type Game } from '../game/game';
import { REPLY_WAIT, type Happened, type Match, type MatchOpts } from '../game/match';
import type { BoardLook } from '../game/beat';
import { cap, NAMES, square, type Move } from '../game/puzzle';
import { buttonRow, cornerSpeaker } from './controls';
import { createBoard, SLIDE, TIP } from './board';
import { h } from './dom';
import { stackButtons } from './sideways';
import { liveRegion } from './live';
import { reducedMotion } from './motion';
import { playTop } from './play';
import { sounds } from './sounds';
import { showsMate, toResult } from './to-result';
import { ignoreRepeats, ignoreRepeatTap } from './taps';
import type { Nav } from '../router';

export interface GameView extends BoardLook {
  note: [string, string];
  screen?: string; // for data-screen, where one screen has more than one picture
}
export interface GameBoardOpts {
  open(opts: Pick<MatchOpts, 'on' | 'wait'>): Match;
  view(game: Game, selected: number | null): GameView;
  buttons(match: Match, say: (words: string) => void): { undo?: HTMLButtonElement | false; others: HTMLButtonElement[] }; // say: to screen readers
  refused?(): void; // an allowed move was not accepted: this game is over by now
  // Whether a move now would end another game in progress (Beat: the first move on a dare while another game is
  // saved). Then the first tap on a square only rings it, and a second tap on it plays.
  endsOther?(): boolean;
  ringed?: number; // a sample: opens with this square ringed
}
export interface GameBoard { el: HTMLElement; match: Match }

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// "Knight takes rook on e4", "Pawn to e8, now a queen". game: after the move.
function moveWords(game: Game, [from, to]: Move): string {
  const before = game.line.at(-2)?.position ?? game.start, piece = before[from]!.toLowerCase(), taken = before[to]!.toLowerCase();
  const now = game.board[to]!.toLowerCase();
  return `${NAMES[piece]} ${taken === '.' ? 'to' : `takes ${NAMES[taken]} on`} ${square(to)}${now === piece ? '' : `, now a ${NAMES[now]}`}`;
}

// A dare can be won on the board and still be missed, so its poster decides.
const outcome = (screen: string, result: 'won' | 'lost' | 'draw') => (screen === 'dare-even' ? 'draw' : screen === 'dare-lost' ? 'lost' : result);

const ASK: [string, string] = ['Tap again to end', 'your other game.'];

export function gameBoard({ open, view, buttons, refused, endsOther, ringed: opened }: GameBoardOpts, nav: Nav): GameBoard {
  // The opponent's wait begins once the player's piece has landed.
  const match = open({ on, wait: (then) => { setTimeout(then, REPLY_WAIT + (reducedMotion() ? 0 : SLIDE)); } });
  let selected = match.selected;
  let sliding = false; // the reply is sliding in: still "Their turn", and no taps, until it lands
  let turn = 0; // what happened last, so a slide that was overtaken by an undo does nothing more
  let ringed: number | null = opened ?? null; // the square tapped once, while a move would end another game

  const top = playTop();
  const { el: live, say } = liveRegion();
  const board = createBoard(press, 'Board. You are white');
  // Looks unavailable when there is nothing to take back, and says so to screen readers, but keeps focus.
  const { undo: back, others } = buttons(match, say);
  const frame = h('div', { class: 'frame play game side' }, cornerSpeaker(say), top.el, board.el, live, ignoreRepeats(buttonRow(back || null, ...others)));
  stackButtons(frame);

  const now = () => view(match.game, selected);
  const nameScreen = ({ screen }: GameView) => { if (screen && frame.isConnected) document.documentElement.dataset.screen = screen; };
  function paint() {
    const { game } = match;
    if (!sliding) {
      const v = now();
      top.show({ lines: v.lines, note: ringed === null ? v.note : ASK, piece: v.art.piece, fill: v.art.fill });
      nameScreen(v);
    }
    board.draw({ board: game.board, selected, targets: selected === null || ringed !== null ? [] : targets(game, selected), last: game.line.at(-1)?.move ?? null, ghost: null, ring: ringed });
    if (back) { if (canUndo(game)) back.removeAttribute('aria-disabled'); else back.setAttribute('aria-disabled', 'true'); }
  }

  function press(i: number) {
    const { game } = match;
    if (sliding || game.end || game.turn !== 'you') return;
    if (ringed !== null && i !== ringed) { ringed = null; paint(); } // anything else: as before the first tap, then this one
    if (selected !== null && targets(game, selected).includes(i)) {
      if (ringed === null && endsOther?.()) {
        ringed = i;
        paint();
        say(`${square(i)}. Tap again to end your other game.`);
        return;
      }
      const from = selected;
      selected = null; ringed = null;
      if (!match.play(from, i)) refused?.();
      return;
    }
    const count = i === selected ? 0 : targets(game, i).length;
    if (count) {
      selected = i;
      paint();
      sounds.select(game.board[i]!, i);
      say(`${cap(NAMES[game.board[i]!.toLowerCase()]!)} on ${square(i)} picked up. ${count} ${count === 1 ? 'square' : 'squares'} to go to.`);
    } else if (selected !== null) {
      selected = null;
      paint();
      say('Put down.');
    } else if (/[A-Z]/.test(game.board[i] ?? '')) say('That piece cannot move now.');
  }

  async function on({ kind, game, move, check, result }: Happened) {
    const mine = ++turn;
    selected = null; ringed = null;
    sliding = kind === 'reply' && !result;
    paint();
    if (!move) {
      sounds.undo();
      say(`Move taken back. ${now().note[1]}. Your move.`);
      return;
    }
    await board.slideIn(...move);
    if (mine !== turn || !frame.isConnected) return;
    sliding = false;
    paint();
    sounds.landed(move[1], game.line.at(-2)?.position ?? game.start, game.board, kind === 'reply', game.end ? (game.end.reason === 'mate' ? 'mate' : 'draw') : undefined);
    const words = moveWords(game, move), said = kind === 'move' ? cap(words) : `They play ${words}`;
    if (!result) {
      say(`${said}${check ? ', check' : ''}. ${kind === 'move' ? 'Their turn' : check ? 'Check on you. Your move' : 'Your move'}.`);
      return;
    }
    const mate = game.end!.reason === 'mate';
    say(`${said}. ${mate ? `Checkmate. ${game.end!.result === 'won' ? 'You win' : 'You lose'}` : 'A draw. Nobody wins'}.`);
    const change = () => nav.replace(result.name, result.params);
    if (mate) {
      const king = game.board.indexOf(game.end!.result === 'won' ? 'k' : 'K');
      if (!(await toResult({ frame, board, at: move[1], piece: game.board[move[1]]!, king, mateArt: showsMate(result.name), change }))) return;
    } else {
      await wait(TIP);
      if (!frame.isConnected) return;
      change();
    }
    sounds.result(outcome(result.name, game.end!.result));
  }

  frame.addEventListener('leave', () => match.leave());
  paint();
  sounds.game(frame, () => match.game.board);
  // The router names the screen after this returns; put the right name back for a position with a check.
  queueMicrotask(() => nameScreen(now()));
  return { el: ignoreRepeatTap(frame), match }; // a double tap on Play must not press a button here
}
