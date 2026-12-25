// The top of the chess board screens: a two-line headline, a two-line note and one large silhouette.
import { h, s } from './dom';
import { drawPiece } from './poster';
import { fitBeside, sideways, type Longest } from './sideways';

export interface PlayWords { lines: [string, string]; note: [string, string]; piece: string; fill?: string } // fill: stripe 1 if left out

// Where each silhouette ends at the right in its 200 x 200 box.
const RIGHT: Record<string, number> = { p: 166, r: 170, b: 166, n: 178, q: 168, k: 168 };
// The longest lines of the Daily and of Beat my deal.
const LONGEST: Longest = { title: ['to move', 'finish it', 'Not that', 'Knight', 'Bishop'], note: ['One more to mate.', 'Right first move.', 'Now they answer.', 'Have another go.', 'Move 88. Beat 88.'] };

// Each header's fit, for Land, which measures the screen in the same task as it is put up (ui/to-board.ts).
const fits = new WeakMap<Element, () => void>();
export const fitPlayTop = (root: ParentNode) => { const top = root.querySelector('.play-top'); if (top) fits.get(top)?.(); };

export function playTop() {
  const title = h('h1', { class: 'play-title', tabindex: -1, 'data-focus': true });
  const note = h('p', { class: 'play-note' });
  const el = h('header', { class: 'play-top' }, title, note);
  let shown = '', art: SVGElement | null = null, kind = '';

  // Held sideways, the silhouette stands above the buttons. Upright, style.css places it.
  function fit() {
    if (!art) return;
    if (!sideways(el)) return art.setAttribute('style', `--ink-end: ${RIGHT[kind]! / 200}`);
    fitBeside(el, title, note, LONGEST, art, { right: RIGHT[kind]!, bottom: 200 });
  }
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(fit).observe(el);
  fits.set(el, fit);

  return {
    el,
    show({ lines, note: words, piece, fill = 'currentColor' }: PlayWords) {
      title.replaceChildren(h('span', {}, lines[0]), h('span', {}, lines[1]));
      note.replaceChildren(words[0], h('br'), words[1]);
      if (shown !== piece + fill) {
        shown = piece + fill;
        kind = piece;
        art?.remove();
        art = s('svg', { viewBox: '0 0 200 200', class: 'play-art', 'aria-hidden': 'true' }, drawPiece(piece, fill));
        el.append(art);
      }
      if (el.isConnected) fit();
    },
  };
}
