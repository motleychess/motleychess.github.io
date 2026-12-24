// "How to hunt": three short rules with small examples. Shown before the first hunt ever, and from help.
import { dayMonth, puzzleOf, type SundayPuzzle } from '../game/daily';
import { markRulesSeen, SAMPLE_PUZZLE, SAMPLE_SUNDAY } from '../game/hunt';
import { inWords } from '../game/puzzle';
import { dateRow } from '../ui/result';
import { headPicture } from '../ui/poster';
import { button, buttonRow } from '../ui/controls';
import { BLACK, squareMark, sundayTheme } from '../ui/hidden';
import { ignoreRepeatTap } from '../ui/taps';
import { h } from '../ui/dom';
import { centreLines, onResize, sideways } from '../ui/sideways';
import type { Screen } from '../router';

// day: before that day's hunt. from help: only to read, so there is no date and no hunt behind it.
export type RulesParams = { day: number; home?: boolean } | { from: 'help' } | { sample: 'sunday-start' };

const LINES: [string, string] = ['How to', 'hunt'];
const SMALL_SQ = 19, LEAST_ROW = 7, LEAST_SQ = 16; // px, held sideways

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
    // The third rule shows the army about to be hunted. From help there is none, so it names no number.
    const pieces = 'day' in params ? (puzzleOf(params.day) as SundayPuzzle).pieces : SAMPLE_PUZZLE.pieces;
    const placeAll = 'from' in params ? 'Place them all.' : `Place all ${inWords(pieces.length)}.`;
    const gotIt = () => {
      if (!('sample' in params)) markRulesSeen();
      if ('from' in params) history.back(); // to help, which opened this
      else nav.replace('sunday-start', params);
    };
    const text = h('div', { class: 'rules-text' },
      rule('11q1', 'Open squares.', 'Each costs one look. The number is how many pieces attack it.'),
      rule('r1n0', 'Pieces block.', 'As in chess, a rook can’t see past a knight.'),
      rule(pieces, placeAll, 'Placing is free. A wrong check costs one look.'),
      h('p', {}, 'Fewest looks wins. Open a square with a piece on it and you wake it: three extra looks.'));
    // Held sideways, the rules fit the window if they can: first the example squares get smaller, down to 19 px, so the
    // text beside them takes fewer lines; then the gaps between the rules close, down to 7 px; then the squares get
    // smaller still, down to 16 px. Text that still does not
    // fit takes its usual sizes and scrolls: then it starts in line with the headline, as in Help. Its lines stand in
    // the middle of the room beside the column.
    onResize(text, () => requestAnimationFrame(() => {
      const frame = text.parentElement;
      if (!frame) return;
      text.classList.remove('is-long');
      text.style.removeProperty('--row');
      text.style.removeProperty('--sq');
      if (sideways(text)) {
        const over = () => frame.getBoundingClientRect().height - parseFloat(getComputedStyle(frame).minHeight);
        let o = over();
        const smaller = (least: number) => {
          for (let sq = Math.ceil(text.querySelector('.rule-strip span')!.getBoundingClientRect().width) - 1; o > 0.5 && sq >= least; sq--) {
            text.style.setProperty('--sq', `${sq}px`);
            o = over();
          }
        };
        smaller(SMALL_SQ);
        if (o > 0.5) {
          const row = parseFloat(getComputedStyle(text.children[1]!).marginTop);
          text.style.setProperty('--row', `${Math.max(LEAST_ROW, row - o / 3)}px`);
          o = over();
        }
        smaller(LEAST_SQ);
        if (o > 0.5) {
          text.style.removeProperty('--row');
          text.style.removeProperty('--sq');
          text.classList.add('is-long');
        }
      }
      centreLines(text);
    }));
    return ignoreRepeatTap(h('div', { class: 'frame rules side' },
      dateRow('Sunday special', 'from' in params ? '' : dayMonth('day' in params ? params.day : SAMPLE_SUNDAY)),
      h('h1', { class: 'poster-title', tabindex: -1, 'data-focus': true }, headPicture(LINES, BLACK.ink)),
      text,
      buttonRow(button('Got it', 'main', gotIt))));
  },
};
