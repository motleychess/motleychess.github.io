// The top of the chess board screens: a two-line headline, a two-line note and one large silhouette.
import { h, s } from './dom';
import { drawPiece } from './poster';

export interface PlayWords { lines: [string, string]; note: [string, string]; piece: string; fill?: string } // fill: stripe 1 if left out

export function playTop() {
  const title = h('h1', { class: 'play-title', tabindex: -1, 'data-focus': true });
  const note = h('p', { class: 'play-note' });
  const el = h('header', { class: 'play-top' }, title, note);
  let shown = '';
  return {
    el,
    show({ lines, note: words, piece, fill = 'currentColor' }: PlayWords) {
      title.replaceChildren(h('span', {}, lines[0]), h('span', {}, lines[1]));
      note.replaceChildren(words[0], h('br'), words[1]);
      if (shown === piece + fill) return;
      shown = piece + fill;
      el.querySelector('.play-art')?.remove();
      el.append(s('svg', { viewBox: '0 0 200 200', class: 'play-art', 'aria-hidden': 'true' }, drawPiece(piece, fill)));
    },
  };
}
