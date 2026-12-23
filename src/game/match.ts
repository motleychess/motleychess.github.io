// Plays one game of Beat my deal, or one round of The Run, for the board screens: the moves, the wait, the replies and the saving. No page code.
import { createOpponent, type Opponent } from '../opponent/client';
import type { Level } from '../opponent/opponent';
import type { Route } from '../router';
import { store, type Store } from '../store';
import { openGame, resultRoute, sampleBoard, saveMatch, type Table } from './beat';
import { answer, checkOn, lastMove, play, ticket, undo, type Game, type Side } from './game';
import type { Move } from './puzzle';
import { runAt, runResult, saveRun, type RunAt } from './run';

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
  play(from: number, to: number): boolean; // false when the move is not allowed, or in The Run when this round is over by now
  undo(): boolean; // false when there is nothing to undo. Also stops a reply on its way
  leave(): void; // the screen is going away: no more replies. The game is saved already
}
export interface MatchOpts {
  on(what: Happened): void;
  store?: Store;
  opponent?: Opponent; // closed by leave()
  wait?: (then: () => void) => void; // calls back after REPLY_WAIT
}

// What differs between the modes.
interface Rules {
  game: Game; // as the board opens
  selected: number | null;
  level: Level;
  save(game: Game): boolean; // false when this game is no longer the one being played: then nothing happens
  result(game: Game): Route; // where a game that has ended, and is saved, leads
}
function beatRules(t: Table, s: Store): Rules {
  const opened = t.show ? sampleBoard(t.show) : { game: openGame(t, s), selected: null };
  return { ...opened, level: 'beat', save: (g) => { saveMatch(g, t, s); return true; }, result: (g) => resultRoute(g, t) };
}
function runRules(at: RunAt, s: Store): Rules {
  const run = runAt('run-board', at, s);
  if (!run?.game) throw new Error('This round is over: ask runAt first');
  return { game: run.game, selected: run.game.line.length ? null : at.picked ?? null, level: 'run', save: (g) => saveRun(run, g, at, s), result: (g) => runResult(run, g, at, s) };
}

// Opens the game in progress on this deal or in this round, or a new one. A game saved while waiting for a reply gets it.
export function createMatch(t: Table | RunAt, { on, store: s = store(), opponent = createOpponent(), wait = (then) => { setTimeout(then, REPLY_WAIT); } }: MatchOpts): Match {
  const rules = 'deal' in t ? beatRules(t, s) : runRules(t, s);
  let game = rules.game;
  let thinking: AbortController | null = null;
  let left = false;

  function happened(kind: Happened['kind'], next: Game): boolean {
    if (!rules.save(next)) return false;
    game = next;
    if (ticket(game)) void reply();
    on({ kind, game, move: kind === 'undo' ? null : lastMove(game), check: checkOn(game), result: game.end && rules.result(game) });
    return true;
  }

  // The opponent thinks during the wait, not after it.
  async function reply() {
    const asked = ticket(game), stop = (thinking = new AbortController());
    const [move] = await Promise.all([opponent.ask(game.board, { signal: stop.signal, level: rules.level }), new Promise<void>(wait)]);
    if (stop.signal.aborted) return;
    const next = answer(game, asked, move);
    if (next !== game) happened('reply', next);
  }

  if (ticket(game)) void reply();
  return {
    get game() { return game; },
    selected: rules.selected,
    play(from, to) {
      const next = left ? game : play(game, from, to);
      return next !== game && happened('move', next);
    },
    undo() {
      const next = left ? game : undo(game);
      if (next === game) return false;
      thinking?.abort();
      return happened('undo', next);
    },
    leave() {
      left = true;
      thinking?.abort();
      opponent.close();
    },
  };
}
