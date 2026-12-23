// The top of the chess board screens: a two-line headline, a two-line note and one large silhouette.
import { h, s } from './dom';
import { drawPiece } from './poster';
import { fitBeside, sideways } from './sideways';

export interface PlayWords { lines: [string, string]; note: [string, string]; piece: string; fill?: string } // fill: stripe 1 if left out

// The visible part of each silhouette: left, right and top. All stand on 200.
const INK: Record<string, [number, number, number]> = { p: [34, 166, 6], r: [30, 170, 14], b: [34, 166, 4], n: [28, 178, 2], q: [32, 168, 2], k: [32, 168, 0] };

export function playTop() {
  const title = h('h1', { class: 'play-title', tabindex: -1, 'data-focus': true });
  const note = h('p', { class: 'play-note' });
  const el = h('header', { class: 'play-top' }, title, note);
  let shown = '', art: SVGElement | null = null, kind = '';

  // Held sideways, the silhouette stands above the buttons. Upright, style.css places it.
  function fit() {
    if (!art) return;
    if (!sideways(el)) return art.removeAttribute('style');
    const [left, right, top] = INK[kind]!;
    fitBeside(el, [...title.children, note], art, { left, right, top, bottom: 200 });
  }
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(fit).observe(el);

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
