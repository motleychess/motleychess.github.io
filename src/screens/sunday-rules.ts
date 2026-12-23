// "How to hunt": three short rules with small examples. Shown before the first hunt ever, and from help.
import { dayMonth, puzzleOf, type SundayPuzzle } from '../game/daily';
import { markRulesSeen, SAMPLE_PUZZLE, SAMPLE_SUNDAY } from '../game/hunt';
import { inWords } from '../game/puzzle';
import { dateRow } from '../ui/result';
import { headline, HEADLINE_TOP, keepMargin } from '../ui/poster';
import { button, buttonRow } from '../ui/controls';
import { BLACK, squareMark, sundayTheme } from '../ui/hidden';
import { ignoreRepeatTap } from '../ui/taps';
import { h, s } from '../ui/dom';
import type { Screen } from '../router';

// day: before that day's hunt. from help: only to read, so there is no date and no hunt behind it.
export type RulesParams = { day: number; home?: boolean } | { from: 'help' } | { sample: 'sunday-start' };

const LINES: [string, string] = ['How to', 'hunt'];

// A strip of up to four squares: a digit is an open square, a letter is a piece.
const strip = (cells: string) => h('div', { class: 'rule-strip', 'aria-hidden': 'true' }, ...[...cells].map((c) =>
  (/\d/.test(c) ? h('span', { class: 'rule-open' }, squareMark({ number: Number(c) })) : h('span', { class: 'rule-piece' }, squareMark({ piece: c })))));
const rule = (cells: string, title: string, text: string) =>
  h('section', { class: 'rule' }, strip(cells), h('div', {}, h('h2', {}, title), h('p', {}, text)));

export const sundayRules: Screen<RulesParams> = {
  sample: () => ({ sample: 'sunday-start' }),
  title: () => LINES.join(' '),
  render(params, nav) {
    sundayTheme();
    const svg = s('svg', { viewBox: '0 0 390 266', class: 'help-head', role: 'img', 'aria-label': LINES.join(' ') },
      headline(LINES, HEADLINE_TOP.high, BLACK.ink));
    keepMargin(svg);
    // The third rule shows the army about to be hunted. From help there is none, so it names no number.
    const pieces = 'day' in params ? (puzzleOf(params.day) as SundayPuzzle).pieces : SAMPLE_PUZZLE.pieces;
    const placeAll = 'from' in params ? 'Place them all.' : `Place all ${inWords(pieces.length)}.`;
    const gotIt = () => {
      if (!('sample' in params)) markRulesSeen();
      if ('from' in params) history.back(); // to help, which opened this
      else nav.replace('sunday-start', params);
    };
    return ignoreRepeatTap(h('div', { class: 'frame rules' },
      dateRow('Sunday special', 'from' in params ? '' : dayMonth('day' in params ? params.day : SAMPLE_SUNDAY)),
      h('h1', { class: 'poster-title', tabindex: -1, 'data-focus': true }, svg),
      h('div', { class: 'rules-text' },
        rule('11q1', 'Open squares.', 'Each costs one look. The number is how many pieces attack it.'),
        rule('r1n0', 'Pieces block.', 'As in chess, a rook can’t see past a knight.'),
        rule(pieces, placeAll, 'Placing is free. A wrong check costs one look.'),
        h('p', {}, 'Fewest looks wins. Open a square with a piece on it and you wake it: three extra looks.')),
      buttonRow(button('Got it', 'main', gotIt))));
  },
};
