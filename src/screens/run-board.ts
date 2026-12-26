// A round of The Run on the board. The run is saved after every move, so one button leaves and keeps its place. The
// other resigns: the first tap only asks, and a second within a few seconds ends the run as a loss (SPEC, The Run).
import { createMatch } from '../game/match';
import { resignRun, runBoardView, runHome, SAMPLES, type RunAt } from '../game/run';
import { styleOf } from '../game/beat';
import { applyTheme } from '../ui/theme';
import { button, twoTapButton } from '../ui/controls';
import { gameBoard } from '../ui/game-board';
import { openStage } from '../ui/run-stage';
import type { Screen } from '../router';

// The first tap only asks: "Tap again", and a second within a few seconds resigns.
function resign(go: () => void, say: (words: string) => void): HTMLButtonElement {
  const b = twoTapButton({ text: 'Resign', spoken: 'Tap again to resign. That ends the run.', named: 'Tap again to resign', go, say });
  b.classList.add('resign');
  return b;
}

export const runBoard: Screen<RunAt> = {
  sample: () => SAMPLES['run-board'],
  title: () => 'The Run',
  render: (at, nav) => openStage('run-board', at, nav, (run, moveOn) => {
    applyTheme(styleOf(run).palette);
    const { el, match } = gameBoard({
      open: (opts) => createMatch(at, opts),
      view: (game, selected) => runBoardView(game, selected, run),
      buttons: (m, say) => ({ others: [button('Leave for now', 'second', () => {
        if (m.game.end) return; // the result is on its way
        const to = runHome(at); // back to The Run's poster, where the run stands
        nav.back(to.name, to.params);
      }), resign(() => {
        if (m.game.end) return;
        const to = resignRun(at) ?? runHome(at);
        nav.replace(to.name, to.params);
      }, say)] }),
      refused: moveOn,
    }, nav);
    return { el, busy: () => !!match.game.end };
  }),
};
