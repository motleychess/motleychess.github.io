// The Sunday poster: "Four hidden", the 3 x 3 grid and who is hiding. Dark until solved, then lit (sunday-back).
// One module, two pictures. data-screen on <html> names the one on screen.
import { WORDS } from '../../kit/src/poster.js';
import { dateLine } from '../game/daily';
import { armyInWords, foundParams, rulesSeen, SAMPLE_ART_DAY, SAMPLE_FOUND, SAMPLE_PUZZLE, SAMPLE_SUNDAY, start } from '../game/hunt';
import { headline, HEADLINE_TOP, keepMargin, posterFrame } from '../ui/poster';
import { button, buttonRow, modeRow } from '../ui/controls';
import { GRID_H, gridArt, pieceMark, BLACK, sundayTheme } from '../ui/hidden';
import { isNew, slideIn } from '../ui/arrive';
import { ignoreRepeatTap } from '../ui/taps';
import { h } from '../ui/dom';
import type { Screen } from '../router';
import { foundName } from './sunday-found';

type Name = 'sunday-poster' | 'sunday-back';
export type SundayPosterParams = { day: number; home?: boolean } | { sample: Name };

const TOP = 268; // of the grid, under the high headline

// In a short window the grid shrinks evenly, so every piece the headline counts stays in the picture.
function fitGrid(svg: SVGElement, grid: SVGGElement) {
  const fit = () => {
    const box = svg.getBoundingClientRect();
    if (!box.width || !box.height) return 1;
    const H = (box.height * 390) / box.width, k = Math.min(1, Math.max(0.05, (H - TOP) / GRID_H));
    svg.setAttribute('viewBox', `0 0 390 ${H.toFixed(2)}`);
    grid.setAttribute('transform', `translate(195 ${TOP}) scale(${k.toFixed(4)}) translate(-195 ${-TOP})`);
    return k;
  };
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(fit).observe(svg);
  return fit;
}

export const sundayPoster = (name: Name): Screen<SundayPosterParams> => ({
  sample: () => ({ sample: name }),
  title: (p) => dateLine('day' in p ? p.day : SAMPLE_SUNDAY),
  render(params, nav) {
    const real = 'day' in params ? params : null;
    const hunt = real && start(real.day);
    const day = real ? real.day : SAMPLE_SUNDAY;
    const pieces = (hunt?.puzzle ?? SAMPLE_PUZZLE).pieces;
    const lit = hunt ? hunt.solved : 'sample' in params && params.sample === 'sunday-back';
    const lines: [string, string] = [WORDS[pieces.length]!, 'hidden'];
    sundayTheme();

    const svg = posterFrame(lines, false);
    const grid = gridArt(pieces, real ? day : SAMPLE_ART_DAY, lit, TOP);
    svg.append(grid, headline(lines, HEADLINE_TOP.high, BLACK.ink));
    const fit = fitGrid(svg, grid);
    // The tiles arrive one by one from beyond the right edge, however small the grid is.
    if (isNew(real ? `sunday ${day}` : 'sunday sample')) queueMicrotask(() => slideIn([...grid.children] as SVGElement[], 195 + 195 / fit()));
    keepMargin(svg);

    const seeResult = () => {
      const p = hunt ? foundParams(start(day)) : SAMPLE_FOUND;
      nav.go(foundName(p), p);
    };
    const findThem = () => nav.go(rulesSeen() ? 'sunday-start' : 'sunday-rules', real ?? { sample: 'sunday-start' });

    const frame = h('div', { class: 'frame poster sunday' },
      modeRow({ current: 'daily', go: (to) => { if (to !== 'daily') nav.go({ beat: 'beat-poster', run: 'run-start', wall: 'wall', help: 'help' }[to]); } }),
      h('h1', { class: 'poster-title', tabindex: -1, 'data-focus': true }, svg),
      h('div', { class: 'hiding' }, h('p', {}, armyInWords(pieces)), h('div', { class: 'hiding-pieces', 'aria-hidden': 'true' }, ...[...pieces].map(pieceMark))),
      buttonRow(
        h('p', { class: 'note' }, dateLine(day), h('br'), 'Sunday special'),
        lit ? button('See result', 'main', seeResult) : button('Find them', 'main', findThem),
      ));

    // Solved in another tab: light up when this one is looked at again.
    if (hunt && !lit) {
      const recheck = () => {
        if (frame.isConnected && document.visibilityState !== 'hidden' && start(day).solved) nav.replace('sunday-poster', params);
      };
      window.addEventListener('storage', recheck);
      document.addEventListener('visibilitychange', recheck);
      frame.addEventListener('leave', () => {
        window.removeEventListener('storage', recheck);
        document.removeEventListener('visibilitychange', recheck);
      });
    }
    // The router names the screen after this returns. A solved Sunday is always sunday-back.
    queueMicrotask(() => { if (frame.isConnected) document.documentElement.dataset.screen = lit ? 'sunday-back' : 'sunday-poster'; });
    return ignoreRepeatTap(frame);
  },
});
