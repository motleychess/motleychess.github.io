// The posters a round of The Run starts from: "Round one", then "Four left" with the pieces lost so far.
import { boardRoute, roundView, runAt, SAMPLES, type RunAt } from '../game/run';
import { applyTheme } from '../ui/theme';
import { heldAs, posterArt } from '../ui/poster';
import { armyStrip } from '../ui/army';
import { button, buttonRow, modeRow } from '../ui/controls';
import { goMode } from '../ui/home';
import { dateRow } from '../ui/result';
import { openStage } from '../ui/run-stage';
import { sounds } from '../ui/sounds';
import { ignoreRepeatTap } from '../ui/taps';
import { toBoard } from '../ui/to-board';
import { h } from '../ui/dom';
import type { Screen } from '../router';

export const runPoster = (name: 'run-start' | 'run-round'): Screen<RunAt> => ({
  sample: () => SAMPLES[name],
  title: (at) => { const run = runAt(name, at); return run ? roundView(run).lines.join(' ') : 'The Run'; },
  render: (at, nav) => openStage(name, at, nav, (run) => {
    const { lines, left, right, main, piece, n, style, board, lost } = roundView(run);
    applyTheme(style.palette);
    const key = `run ${run.seed} ${run.round}`;
    const play = button(main, 'main', () => toBoard(el, { piece, n, key }, () => { const to = boardRoute(at); nav.goAbove(to.name, to.params); }));
    const el = h('div', { class: 'frame poster deal side' + heldAs(piece, style) },
      name === 'run-start' ? modeRow({ current: 'run', go: (to) => goMode(nav, to, { run: at }) }) : dateRow(left, right),
      h('h1', { class: 'poster-title', tabindex: -1, 'data-focus': true }, posterArt({ piece, n, style, lines, key })),
      h('div', { class: 'armies' }, armyStrip(board, true, 'You', lost), armyStrip(board, false, 'Them')),
      buttonRow(play));
    sounds.poster({ el, key, piece, n, board: name === 'run-start' ? board : undefined });
    // Begun in another tab: "Play round five" becomes "Carry on".
    return { el: ignoreRepeatTap(el), again: (now) => { play.textContent = roundView(now).main; } };
  }),
});
