// A round of The Run on the board. The run is saved after every move, so the one button leaves and keeps its place.
import { createMatch } from '../game/match';
import { runBoardView, SAMPLES, type RunAt } from '../game/run';
import { styleOf } from '../game/beat';
import { applyTheme } from '../ui/theme';
import { button } from '../ui/controls';
import { gameBoard } from '../ui/game-board';
import { homeRoute } from '../ui/home';
import { openStage } from '../ui/run-stage';
import type { Screen } from '../router';

export const runBoard: Screen<RunAt> = {
  sample: () => SAMPLES['run-board'],
  title: () => 'The Run',
  render: (at, nav) => openStage('run-board', at, nav, (run, moveOn) => {
    applyTheme(styleOf(run).palette);
    const { el, match } = gameBoard({
      open: (opts) => createMatch(at, opts),
      view: (game, selected) => runBoardView(game, selected, run),
      buttons: (m) => ({ others: [button('Leave, keep my place', 'second', () => {
        if (m.game.end) return; // the result is on its way
        const to = homeRoute();
        nav.go(to.name, to.params);
      })] }),
      refused: moveOn,
    }, nav);
    return { el, busy: () => !!match.game.end };
  }),
};
