// Plays one game of Beat my deal for the board screen: the moves, the wait, the replies and the saving. No page code.
import { createOpponent, type Opponent } from '../opponent/client';
import type { Route } from '../router';
import { store, type Store } from '../store';
import { openGame, resultRoute, sampleBoard, saveMatch, type Table } from './beat';
import { answer, checkOn, lastMove, play, ticket, undo, type Game, type Side } from './game';
import type { Move } from './puzzle';

export const REPLY_WAIT = 500; // SPEC Motion: the opponent waits, so the move is noticed

// Something happened on the board. `game` is the game after it.
export interface Happened {
  kind: 'move' | 'reply' | 'undo'; // the player's move, the opponent's, or a move taken back
  game: Game;
  move: Move | null; // the move just made; null for an undo
  check: Side | null; // whose king is now attacked
  result: Route | null; // the game is over: the result screen to go to, with nav.replace
}
export interface Match {
  readonly game: Game;
  readonly selected: number | null; // picked up as the board opens; only in a sample
  play(from: number, to: number): boolean; // false when the move is not allowed
  undo(): boolean; // false when there is nothing to undo. Also stops a reply on its way
  leave(): void; // the screen is going away: no more replies. The game is saved already
}
export interface MatchOpts {
  on(what: Happened): void;
  store?: Store;
  opponent?: Opponent; // closed by leave()
  wait?: (then: () => void) => void; // calls back after REPLY_WAIT
}

// Opens the game in progress on this deal, or a new one. A game saved while waiting for a reply gets it.
export function createMatch(t: Table, { on, store: s = store(), opponent = createOpponent(), wait = (then) => { setTimeout(then, REPLY_WAIT); } }: MatchOpts): Match {
  const opened = t.show ? sampleBoard(t.show) : { game: openGame(t, s), selected: null };
  let game = opened.game;
  let thinking: AbortController | null = null;
  let left = false;

  function happened(kind: Happened['kind'], next: Game) {
    game = next;
    saveMatch(game, t, s);
    if (ticket(game)) void reply();
    on({ kind, game, move: kind === 'undo' ? null : lastMove(game), check: checkOn(game), result: game.end && resultRoute(game, t) });
  }

  // The opponent thinks during the wait, not after it.
  async function reply() {
    const asked = ticket(game), stop = (thinking = new AbortController());
    const [move] = await Promise.all([opponent.ask(game.board, { signal: stop.signal }), new Promise<void>(wait)]);
    if (stop.signal.aborted) return;
    const next = answer(game, asked, move);
    if (next !== game) happened('reply', next);
  }

  if (ticket(game)) void reply();
  return {
    get game() { return game; },
    selected: opened.selected,
    play(from, to) {
      const next = left ? game : play(game, from, to);
      if (next === game) return false;
      happened('move', next);
      return true;
    },
    undo() {
      const next = left ? game : undo(game);
      if (next === game) return false;
      thinking?.abort();
      happened('undo', next);
      return true;
    },
    leave() {
      left = true;
      thinking?.abort();
      opponent.close();
    },
  };
}
