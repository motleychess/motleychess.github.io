// Daily poster: "Six knights", both armies, the date and Solve it.
import { headline as words } from '../../kit/src/poster.js';
import { parse } from '../../kit/src/chess.js';
import { dateLine, puzzleOf, type DailyPuzzle } from '../game/daily';
import { applyTheme } from '../ui/theme';
import { posterArt } from '../ui/poster';
import { armyStrip } from '../ui/army';
import { button, buttonRow, modeRow } from '../ui/controls';
import { h } from '../ui/dom';
import type { Screen } from '../router';

export interface DailyPosterParams { day: number; home?: boolean }

export const SAMPLE_DAY = 20827; // Saturday 9 January 2027, as in design/screens/daily-poster.png

export const dailyPoster: Screen<DailyPosterParams> = {
  sample: () => ({ day: SAMPLE_DAY }),
  title: ({ day }) => dateLine(day),
  render({ day, home }, nav) {
    const p = puzzleOf(day) as DailyPuzzle;
    const lines = words(p.piece, p.n) as [string, string];
    const board = parse(p.board);
    applyTheme(p.style.palette);
    const goMode = (to: string) => {
      const target = { daily: 'daily-poster', beat: 'beat-poster', run: 'run-start', wall: 'wall', help: 'help' }[to]!;
      if (target !== 'daily-poster') nav.go(target);
    };
    return h('div', { class: 'frame poster' },
      modeRow({ current: 'daily', go: goMode }),
      h('h1', { class: 'poster-title', tabindex: -1, 'data-focus': true }, posterArt({ piece: p.piece, n: p.n, style: p.style, lines, key: `daily ${day}` })),
      h('div', { class: 'armies' }, armyStrip(board, true, 'You'), armyStrip(board, false, 'Them')),
      buttonRow(
        h('p', { class: 'note' }, dateLine(day), h('br'), 'Mate in two'),
        button('Solve it', 'main', () => nav.go('daily-board', home ? { day, home: true } : { day })),
      ));
  },
};
