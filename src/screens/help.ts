// Help: "How it works", on the Paper set. Reached from the question mark in every mode row.
import { PALETTES } from '../../kit/src/poster.js';
import { applyTheme } from '../ui/theme';
import { headPicture } from '../ui/poster';
import { button, modeRow } from '../ui/controls';
import { goMode, homeRoute } from '../ui/home';
import { ignoreRepeatTap } from '../ui/taps';
import { h } from '../ui/dom';
import { centreLines, onResize, sideways } from '../ui/sideways';
import type { Nav, Screen } from '../router';

const PAPER = PALETTES.find((x) => x.name === 'Paper')!;
const LINES: [string, string] = ['How it', 'works'];

const home = (nav: Nav) => { const to = homeRoute(); nav.go(to.name, to.params); };

const MOST = 20, LEAST = 8; // px, the largest gap between the parts, and the least held sideways

// Where the screen has height to spare, it goes to the gaps between the parts first, all the same, in whole pixels:
// upright, the room the button would leave above itself; held sideways, the room between the top of the headline and the
// foot of the button. What is left there centres the text (style.css). It never makes the screen scroll. Held sideways,
// where the text is a little too long for that room, the gaps give way, down to LEAST, so it runs from the one to the other.
function spread(text: HTMLElement) {
  const parts = [...text.children] as HTMLElement[], n = parts.length - 1, css = getComputedStyle(text);
  const base = parseFloat(css.getPropertyValue('--base')), now = parseFloat(getComputedStyle(parts[1]!).marginTop);
  const content = parts[n]!.getBoundingClientRect().bottom - parts[0]!.getBoundingClientRect().top - (now - base) * n; // with the least gaps
  let spare: number, long = false;
  if (sideways(text)) {
    const tall = parseFloat(getComputedStyle(text.parentElement!).minHeight), above = getComputedStyle(text, '::before');
    const room = tall - parseFloat(css.paddingBottom) - parseFloat(above.maxHeight);
    spare = room - content;
    long = content > room + parseFloat(above.maxHeight) - 8; // it does not fit even with the room above it
  } else {
    spare = text.nextElementSibling!.getBoundingClientRect().top - text.getBoundingClientRect().bottom + (now - base) * n; // the button's auto margin
  }
  let gap = Math.min(MOST, Math.max(base, Math.floor(base + spare / n)));
  if (sideways(text) && spare < 0 && !long) gap = Math.max(LEAST, base + spare / n);
  text.classList.toggle('is-long', long);
  if (gap !== base) text.style.setProperty('--gap', `${gap}px`);
  else text.style.removeProperty('--gap');
}

export const help: Screen<null> = {
  sample: () => null,
  title: () => 'How it works',
  render(_p, nav) {
    applyTheme(PAPER);
    // The Sunday rules stay reachable from here (SPEC).
    const rules = h('button', { type: 'button', class: 'text-link', onclick: () => nav.go('sunday-rules', { from: 'help' }) }, 'hunt a hidden army');
    const part = (title: string, ...text: (string | Node)[]) => h('section', {}, h('h2', {}, title), h('p', {}, ...text));
    const text = h('div', { class: 'help-text' },
      h('p', {}, 'Motley Chess is chess with random, unfair armies.'),
      part('Daily', 'One puzzle a day, the same for everyone. Find the move that forces mate in two. On Sundays, ', h('span', { class: 'nowrap' }, rules, '.')),
      part('Beat my deal', 'Win with an unfair army in as few moves as you can, then dare a friend to do better.'),
      part('The Run', 'One army, round after round. Pieces you lose are gone for good.'),
      h('p', {}, 'Pieces move as in chess, without castling or en passant. Pawns become queens.'),
      h('p', {}, 'Your progress is saved in this browser only. Clearing browser data erases it.'));
    onResize(text, () => requestAnimationFrame(() => { spread(text); centreLines(text); })); // after the resize, so it does not start another in the same frame
    return ignoreRepeatTap(h('div', { class: 'frame help side' },
      modeRow({ go: (to) => { if (to !== 'help') goMode(nav, to); } }),
      h('h1', { class: 'poster-title', tabindex: -1, 'data-focus': true }, headPicture(LINES, PAPER.ink)),
      text,
      h('div', { class: 'actions' }, button('Play today’s puzzle', 'main', () => home(nav)))));
  },
};
