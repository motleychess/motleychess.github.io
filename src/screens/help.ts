// Help: "How it works", on the Paper set. Reached from the question mark in every mode row.
import { PALETTES } from '../../kit/src/poster.js';
import { isSunday, today } from '../game/daily';
import { applyTheme } from '../ui/theme';
import { headline, HEADLINE_TOP, keepMargin } from '../ui/poster';
import { button, modeRow } from '../ui/controls';
import { h, s } from '../ui/dom';
import type { Nav, Screen } from '../router';

const PAPER = PALETTES.find((x) => x.name === 'Paper')!;
const LINES: [string, string] = ['How it', 'works'];

const home = (nav: Nav) => {
  const day = today();
  nav.go(isSunday(day) ? 'sunday-poster' : 'daily-poster', { day, home: true });
};

export const help: Screen<null> = {
  sample: () => null,
  title: () => 'How it works',
  render(_p, nav) {
    applyTheme(PAPER);
    // Just the headline block of a high poster: y 0 to 266.
    const svg = s('svg', { viewBox: '0 0 390 266', class: 'help-head', role: 'img', 'aria-label': LINES.join(' ') },
      headline(LINES, HEADLINE_TOP.high, PAPER.ink));
    keepMargin(svg);
    const go = (to: string) => {
      if (to === 'daily') return home(nav);
      if (to !== 'help') nav.go({ beat: 'beat-poster', run: 'run-start', wall: 'wall' }[to]!);
    };
    const part = (title: string, text: string) => h('section', {}, h('h2', {}, title), h('p', {}, text));
    return h('div', { class: 'frame help' },
      modeRow({ go }),
      h('h1', { class: 'poster-title', tabindex: -1, 'data-focus': true }, svg),
      h('div', { class: 'help-text' },
        h('p', {}, 'Motley Chess is chess with random, unfair armies.'),
        part('Daily', 'One puzzle a day, the same for everyone. Find the move that forces mate in two. On Sundays, hunt a hidden army.'),
        part('Beat my deal', 'Win with an unfair army in as few moves as you can, then dare a friend to do better.'),
        part('The Run', 'One army, round after round. Pieces you lose are gone for good.'),
        h('p', {}, 'Pieces move as in chess, without castling or en passant. Pawns become queens.'),
        h('p', {}, 'Your progress is saved in this browser only. Clearing browser data erases it.')),
      h('div', { class: 'actions' }, button('Play today’s puzzle', 'main', () => home(nav))));
  },
};
