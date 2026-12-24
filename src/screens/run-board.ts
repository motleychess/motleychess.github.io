// A round of The Run on the board. The run is saved after every move, so one button leaves and keeps its place. The
// other resigns: the first tap only asks, and a second within a few seconds ends the run as a loss (SPEC, The Run).
import { createMatch } from '../game/match';
import { resignRun, runBoardView, runHome, SAMPLES, type RunAt } from '../game/run';
import { styleOf } from '../game/beat';
import { applyTheme } from '../ui/theme';
import { button } from '../ui/controls';
import { gameBoard } from '../ui/game-board';
import { homeRoute } from '../ui/home';
import { openStage } from '../ui/run-stage';
import { h } from '../ui/dom';
import type { Screen } from '../router';

const ASKING = 3000; // ms that "Tap again to resign" stays

function resignButton(resign: () => void, say: (words: string) => void): HTMLButtonElement {
  // Both words are always in it, one of them hidden, so it is as wide as the longer and nothing moves when they change.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const b = button('', 'second', () => {
    if (timer) { clearTimeout(timer); timer = undefined; resign(); return; }
    b.classList.add('is-asking');
    say('Tap again to resign. That ends the run.');
    timer = setTimeout(() => { timer = undefined; b.classList.remove('is-asking'); }, ASKING);
  });
  b.classList.add('resign');
  b.append(h('span', {}, 'Resign'), h('span', {}, 'Tap again to resign'));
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
        const to = homeRoute();
        nav.go(to.name, to.params);
      }), resignButton(() => {
        if (m.game.end) return;
        const to = resignRun(at) ?? runHome(at);
        nav.replace(to.name, to.params);
      }, say)] }),
      refused: moveOn,
    }, nav);
    return { el, busy: () => !!match.game.end };
  }),
};
