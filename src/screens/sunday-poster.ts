// Sunday poster, first version: the dark grid and "Three hidden". The full Sunday flow is step 3 of the plan.
import { PALETTES, WORDS } from '../../kit/src/poster.js';
import { sundayArt } from '../../kit/src/hidden.js';
import { dateLine, puzzleOf, type SundayPuzzle } from '../game/daily';
import { applyTheme } from '../ui/theme';
import { headline, HEADLINE_TOP, keepMargin, posterFrame } from '../ui/poster';
import { button, buttonRow, modeRow } from '../ui/controls';
import { h, s } from '../ui/dom';
import type { Screen } from '../router';

const BLACK = PALETTES.find((x) => x.name === 'Black')!;

export const sundayPoster: Screen<{ day: number }> = {
  sample: () => ({ day: 20828 }), // Sunday 10 January 2027, as in design/screens/sunday-poster.png
  title: ({ day }) => dateLine(day),
  render({ day }, nav) {
    const p = puzzleOf(day) as SundayPuzzle;
    const lines: [string, string] = [WORDS[p.pieces.length]!, 'hidden'];
    applyTheme(BLACK);
    const art = sundayArt(p, day, false);
    const svg = posterFrame(lines, false);
    const g = s('g', { 'aria-hidden': 'true' });
    for (const a of art.paths) g.append(s('path', { d: a.d, fill: a.fill ?? BLACK.bg, transform: a.tf ?? '' }));
    for (const n of art.numbers) g.append(s('text', { x: n.x, y: n.y, 'font-size': n.size, fill: n.fill, 'text-anchor': 'middle', 'font-family': 'Anton, Impact, sans-serif', 'font-weight': 400 }, String(n.text)));
    svg.append(g, headline(lines, HEADLINE_TOP.high, BLACK.ink));
    keepMargin(svg);
    return h('div', { class: 'frame poster' },
      modeRow({ current: 'daily', go: (to) => nav.go(to === 'wall' || to === 'help' ? to : to === 'beat' ? 'beat-poster' : 'run-start') }),
      h('h1', { class: 'poster-title', tabindex: -1, 'data-focus': true }, svg),
      buttonRow(h('p', { class: 'note' }, dateLine(day), h('br'), 'Sunday special'), button('Find them', 'main', () => nav.go('sunday-start', { day }))));
  },
};
