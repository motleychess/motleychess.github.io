// A full game of Beat my deal. One module, two pictures: beat-board and beat-check.
// data-screen on <html> follows what is on screen, so it always names the matching picture.
import { boardView, posterRoute, SAMPLES, styleOf, type BoardSample, type Table } from '../game/beat';
import { createMatch } from '../game/match';
import { applyTheme } from '../ui/theme';
import { button } from '../ui/controls';
import { gameBoard } from '../ui/game-board';
import type { Nav, Screen } from '../router';

function render(t: Table, nav: Nav): HTMLElement {
  applyTheme(styleOf(t.deal).palette);
  return gameBoard({
    open: (opts) => createMatch(t, opts),
    view: (game, selected) => boardView(game, selected, t),
    buttons: (match) => ({
      undo: !t.dare && button('Undo', 'second', () => { match.undo(); }),
      others: [button('Poster', 'second', () => {
        if (match.game.end) return; // the result is on its way
        const to = posterRoute(t);
        nav.go(to.name, to.params);
      })],
    }),
  }, nav).el;
}

export const beatBoard = (name: BoardSample): Screen<Table> => ({
  sample: () => SAMPLES[name],
  title: (t) => (t.dare ? `Beat ${t.dare.moves}` : 'Beat my deal'),
  render,
});
