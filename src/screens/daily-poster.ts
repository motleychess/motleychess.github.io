// Daily poster: "Six knights", both armies, the date and Solve it.
import { headline as words } from '../../kit/src/poster.js';
import { parse } from '../../kit/src/chess.js';
import { dateLine, puzzleOf, type DailyPuzzle } from '../game/daily';
import { isSolved, solvedParams, start } from '../game/puzzle';
import { applyTheme } from '../ui/theme';
import { posterArt } from '../ui/poster';
import { armyStrip } from '../ui/army';
import { button, buttonRow, modeRow, shortDate } from '../ui/controls';
import { goDaily } from '../ui/home';
import { onLookAgain } from '../ui/look-again';
import { ignoreRepeatTap } from '../ui/taps';
import { h } from '../ui/dom';
import type { Screen } from '../router';

export interface DailyPosterParams { day: number; home?: boolean; sample?: true }

export const SAMPLE_DAY = 20827; // Saturday 9 January 2027, as in design/screens/daily-poster.png

export const dailyPoster: Screen<DailyPosterParams> = {
  sample: () => ({ day: SAMPLE_DAY, sample: true }),
  title: ({ day }) => dateLine(day),
  render(params, nav) {
    const { day, home } = params;
    const p = puzzleOf(day) as DailyPuzzle;
    const lines = words(p.piece, p.n) as [string, string];
    const board = parse(p.board);
    applyTheme(p.style.palette);
    const solved = !params.sample && isSolved(day); // the sample always looks like its picture
    const frame = h('div', { class: 'frame poster' },
      modeRow({ current: 'daily', go: (to) => (to === 'daily' ? goDaily(nav, day) : nav.go({ beat: 'beat-poster', run: 'run-start', wall: 'wall', help: 'help' }[to])) }),
      h('h1', { class: 'poster-title', tabindex: -1, 'data-focus': true }, posterArt({ piece: p.piece, n: p.n, style: p.style, lines, key: `daily ${day}` })),
      h('div', { class: 'armies' }, armyStrip(board, true, 'You'), armyStrip(board, false, 'Them')),
      buttonRow(
        h('p', { class: 'note' }, ...shortDate(day), h('br'), 'Mate in two'),
        solved ? button('See result', 'main', () => nav.go('daily-solved', solvedParams(start(day))))
          : button('Solve it', 'main', () => nav.go('daily-board', home ? { day, home: true } : { day })),
      ));
    // Solved in another tab: the button changes when this one is looked at again.
    if (!solved && !params.sample) onLookAgain(frame, () => { if (isSolved(day)) nav.replace('daily-poster', params); });
    return ignoreRepeatTap(frame); // a double tap on the wall must not press Solve it
  },
};
