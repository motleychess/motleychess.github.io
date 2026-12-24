// The Sunday poster: "Four hidden", the 3 x 3 grid and who is hiding. Dark until solved, then lit (sunday-back).
// One module, two pictures. data-screen on <html> names the one on screen.
import { WORDS } from '../../kit/src/poster.js';
import { dateLine } from '../game/daily';
import { armyInWords, foundParams, rulesSeen, SAMPLE_ART_DAY, SAMPLE_FOUND, SAMPLE_PUZZLE, SAMPLE_SUNDAY, start } from '../game/hunt';
import { headBeside, headline, HEADLINE_TOP, placeHeadline, posterFrame, tileScale, tilesBeside } from '../ui/poster';
import { onResize, sideways } from '../ui/sideways';
import { button, buttonRow, modeRow, shortDate } from '../ui/controls';
import { TILES_H } from '../ui/art';
import { gridArt, pieceMark, BLACK, sundayTheme } from '../ui/hidden';
import { goMode } from '../ui/home';
import { onLookAgain } from '../ui/look-again';
import { isNew, slideIn } from '../ui/arrive';
import { sounds } from '../ui/sounds';
import { ignoreRepeatTap } from '../ui/taps';
import { besideWords, placeTune, tuneButton } from '../ui/tune';
import { h } from '../ui/dom';
import type { Screen } from '../router';
import { foundName } from './sunday-found';

type Name = 'sunday-poster' | 'sunday-back';
export type SundayPosterParams = { day: number; home?: boolean } | { sample: Name };

const FOOT = 640, TOP = FOOT - TILES_H; // of the grid, under the high headline

// In a short window the grid shrinks evenly, so every piece the headline counts stays in the picture. Held sideways, it
// fills the height beside the words. Returns the grid's scale.
function fitGrid(svg: SVGElement, grid: SVGGElement, head: SVGElement, tune: HTMLElement) {
  const fit = () => {
    const box = svg.getBoundingClientRect();
    if (!box.width || !box.height) return 1;
    if (sideways(svg)) {
      const { k, tf } = tilesBeside(svg, box, FOOT, TILES_H);
      svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
      grid.setAttribute('transform', tf);
      headBeside(svg, box, head);
      placeTune(tune, { left: box.right - 390 * k, top: box.bottom - TILES_H * k, right: box.right, bottom: box.bottom }, besideWords(svg, box));
      return k;
    }
    const H = (box.height * 390) / box.width, k = tileScale(Math.max(0.05, (H - TOP) / TILES_H), box.width / 390);
    svg.setAttribute('viewBox', `0 0 390 ${H.toFixed(2)}`);
    grid.setAttribute('transform', `translate(195 ${H.toFixed(2)}) scale(${k.toFixed(4)}) translate(-195 ${-FOOT})`);
    placeHeadline(head, box.width / 390, HEADLINE_TOP.high);
    const u = box.width / 390, side = 195 * (1 - k) * u;
    placeTune(tune, { left: box.left + side, top: box.bottom - TILES_H * k * u, right: box.right - side, bottom: box.bottom }, box);
    return k;
  };
  onResize(svg, fit);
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

    const key = real ? `sunday ${day}` : 'sunday sample', tune = tuneButton();
    const svg = posterFrame(lines, false);
    const grid = gridArt(pieces, real ? day : SAMPLE_ART_DAY, lit, TOP);
    const head = headline(lines, HEADLINE_TOP.high, BLACK.ink);
    svg.append(grid, head);
    const fit = fitGrid(svg, grid, head, tune);
    // The tiles arrive one by one from beyond the right edge, however small the grid is.
    if (isNew(key)) queueMicrotask(() => slideIn([...grid.querySelectorAll<SVGElement>('.grid-tile')], 195 + 195 / fit()));

    const seeResult = () => {
      const p = hunt ? foundParams(start(day)) : SAMPLE_FOUND;
      nav.go(foundName(p), p);
    };
    const findThem = () => nav.go(rulesSeen() ? 'sunday-start' : 'sunday-rules', real ?? { sample: 'sunday-start' });

    const frame = h('div', { class: 'frame poster sunday side tiled' },
      modeRow({ current: 'daily', go: (to) => goMode(nav, to, { day: real?.day }) }),
      h('h1', { class: 'poster-title', tabindex: -1, 'data-focus': true }, svg),
      tune,
      h('div', { class: 'hiding' }, h('p', {}, armyInWords(pieces)), h('div', { class: 'hiding-pieces', 'aria-hidden': 'true' }, ...[...pieces].map(pieceMark))),
      buttonRow(
        h('p', { class: 'note' }, ...shortDate(day), h('br'), 'Sunday special'),
        lit ? button('See result', 'main', seeResult) : button('Find them', 'main', findThem),
      ));

    // Solved in another tab: light up when this one is looked at again.
    if (hunt && !lit) onLookAgain(frame, () => { if (start(day).solved) nav.replace('sunday-poster', params); });
    // The router names the screen after this returns. A solved Sunday is always sunday-back.
    queueMicrotask(() => { if (frame.isConnected) document.documentElement.dataset.screen = lit ? 'sunday-back' : 'sunday-poster'; });
    // Its tune is only the bass and brush: the board would give the hidden pieces away.
    sounds.poster({ el: frame, key, piece: pieces[0]!, n: pieces.length, board: Array<null>(64).fill(null) });
    return ignoreRepeatTap(frame);
  },
});
