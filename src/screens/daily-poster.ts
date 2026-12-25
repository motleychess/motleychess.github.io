// Daily poster: "Six knights", both armies, the date and Solve it.
import { headline as words } from '../../kit/src/poster.js';
import { parse } from '../../kit/src/chess.js';
import { dateLine, puzzleOf, samplePuzzle, type DailyPuzzle } from '../game/daily';
import { isShown, isSolved, solvedParams, start } from '../game/puzzle';
import { applyTheme } from '../ui/theme';
import { heldAs, posterArt } from '../ui/poster';
import { armyStrip } from '../ui/army';
import { button, buttonRow, modeRow, shortDate } from '../ui/controls';
import { goMode } from '../ui/home';
import { onLookAgain } from '../ui/look-again';
import { sounds } from '../ui/sounds';
import { ignoreRepeatTap } from '../ui/taps';
import { toBoard } from '../ui/to-board';
import { h } from '../ui/dom';
import type { Screen } from '../router';

export interface DailyPosterParams { day: number; home?: boolean; sample?: true }

export const SAMPLE_DAY = 20827; // Saturday 9 January 2027, as in design/screens/daily-poster.png

export const dailyPoster: Screen<DailyPosterParams> = {
  sample: () => ({ day: SAMPLE_DAY, sample: true }),
  title: ({ day }) => dateLine(day),
  render(params, nav) {
    const { day, home } = params;
    const p = (params.sample ? samplePuzzle : puzzleOf)(day) as DailyPuzzle; // a sample in the colours of its picture
    const lines = words(p.piece, p.n) as [string, string];
    const board = parse(p.board);
    applyTheme(p.style.palette);
    const done = (d: number) => isSolved(d) || isShown(d); // a shown day has its result too
    const solved = !params.sample && done(day); // the sample always looks like its picture
    const key = `daily ${day}`;
    const frame = h('div', { class: 'frame poster side' + heldAs(p.piece, p.style) },
      modeRow({ current: 'daily', go: (to) => goMode(nav, to, { day }) }),
      h('h1', { class: 'poster-title', tabindex: -1, 'data-focus': true }, posterArt({ piece: p.piece, n: p.n, style: p.style, lines, key })),
      h('div', { class: 'armies' }, armyStrip(board, true, 'You'), armyStrip(board, false, 'Them')),
      buttonRow(
        h('p', { class: 'note' }, ...shortDate(day), h('br'), 'Mate in two'),
        solved ? button('See result', 'main', () => nav.go('daily-solved', solvedParams(start(day))))
          // The sample leads to the sample board, in the colours of its picture.
          : button('Solve it', 'main', () => toBoard(frame, { piece: p.piece, n: p.n, key }, () => nav.go('daily-board', params.sample ? { sample: 'daily-board' } : home ? { day, home: true } : { day }))),
      ));
    // Solved in another tab: the button changes when this one is looked at again.
    if (!solved && !params.sample) onLookAgain(frame, () => { if (done(day)) nav.replace('daily-poster', params); });
    sounds.poster({ el: frame, key, piece: p.piece, n: p.n, board });
    return ignoreRepeatTap(frame); // a double tap on the wall must not press Solve it
  },
};
