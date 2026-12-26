// A full game of Beat my deal. One module, two pictures: beat-board and beat-check.
// data-screen on <html> follows what is on screen, so it always names the matching picture.
// The first move on a board while another game is saved (say, on a dare) would end that game, so it takes two taps.
import { boardView, endedRoute, endsGame, posterRoute, resultShown, SAMPLES, styleOf, type Table } from '../game/beat';
import { createMatch } from '../game/match';
import { applyTheme } from '../ui/theme';
import { button } from '../ui/controls';
import { gameBoard } from '../ui/game-board';
import { h } from '../ui/dom';
import type { Nav, Screen } from '../router';
import { sampleInProgress } from './beat-poster';

// ringed: a sample with this square tapped once (dare-ring)
type Params = Table & { ringed?: number; screen?: string };

function render({ ringed, screen, ...t }: Params, nav: Nav): HTMLElement {
  applyTheme(styleOf(t.deal).palette);
  // This game has ended and its result has not shown (Forward after a Back in the wait before it): the result instead.
  const ended = !t.show && endedRoute(t);
  if (ended) {
    queueMicrotask(() => { resultShown(t); nav.replace(ended.name, ended.params); });
    return h('div', { class: 'frame' });
  }
  // The result replaces the board: from then on, this board starts a new game.
  const shown: Nav = { ...nav, replace: (name, params) => { resultShown(t); nav.replace(name, params); } };
  return gameBoard({
    open: (opts) => createMatch(t, opts),
    view: (game, selected) => ({ ...boardView(game, selected, t), ...(screen && { screen }) }),
    buttons: (match) => ({
      undo: !t.dare && button('Undo', 'second', () => { match.undo(); }),
      others: [button('Poster', 'second', () => {
        if (match.game.end) return; // the result is on its way
        const to = posterRoute(t);
        nav.go(to.name, to.params);
      })],
    }),
    endsOther: () => endsGame(t, 'move'),
    ringed,
  }, shown).el;
}

const title = (t: Table) => (t.dare ? `Beat ${t.dare.moves}` : 'Beat my deal');

export const beatBoard = (name: 'beat-board' | 'beat-check'): Screen<Params> => ({
  sample: () => SAMPLES[name],
  title,
  render,
});

// dare-ring: the dare board with its bishop picked up and c4 tapped once, while a game on the plain deal is saved.
const C4 = 34;
export const dareRing: Screen<Params> = {
  sample: () => {
    const t = SAMPLES['beat-board'];
    sampleInProgress({ deal: t.deal });
    return { ...t, dare: SAMPLES['dare-open'].dare, ringed: C4, screen: 'dare-ring' };
  },
  title,
  render,
};
