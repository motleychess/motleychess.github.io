// The top of the chess board screens: a two-line headline, a two-line note and one large silhouette.
import { h, s } from './dom';
import { drawPiece } from './poster';
import { sideways } from './sideways';

export interface PlayWords { lines: [string, string]; note: [string, string]; piece: string; fill?: string } // fill: stripe 1 if left out

// The visible part of each silhouette in its 200 x 200 box: left, right and top. All stand on 200.
const INK: Record<string, [number, number, number]> = { p: [34, 166, 6], r: [30, 170, 14], b: [34, 166, 4], n: [28, 178, 2], q: [32, 168, 2], k: [32, 168, 0] };
const AWAY = 14, LEAST = 48; // px: its distance from the words, and the smallest height worth showing

export function playTop() {
  const title = h('h1', { class: 'play-title', tabindex: -1, 'data-focus': true });
  const note = h('p', { class: 'play-note' });
  const el = h('header', { class: 'play-top' }, title, note);
  let shown = '', art: SVGElement | null = null, kind = '';

  // Held sideways, the silhouette stands at the bottom right, above the buttons, as large as the words allow.
  // Upright, style.css places it.
  function fit() {
    if (!art) return;
    if (!sideways(el)) return art.removeAttribute('style');
    const box = el.getBoundingClientRect(), style = getComputedStyle(el), [left, right, top] = INK[kind]!;
    const R = box.right - parseFloat(style.paddingRight), B = box.bottom - parseFloat(style.paddingBottom);
    let k = Math.min((B - box.top - parseFloat(style.paddingTop)) / (200 - top), (R - box.left - parseFloat(style.paddingLeft)) / (right - left));
    const range = document.createRange();
    for (const part of [...title.children, note]) {
      range.selectNodeContents(part);
      // Beside each line of words, or below it.
      for (const r of range.getClientRects()) k = Math.min(k, Math.max((R - r.right - AWAY) / (right - left), (B - r.bottom - AWAY) / (200 - top)));
    }
    k = Math.max(k, 0);
    art.setAttribute('style', k * (200 - top) < LEAST ? 'display: none'
      : `left: ${(R - box.left - right * k).toFixed(2)}px; top: ${(B - box.top - 200 * k).toFixed(2)}px; width: ${(200 * k).toFixed(2)}px; height: ${(200 * k).toFixed(2)}px`);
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
