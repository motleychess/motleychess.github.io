// The layout for a phone held sideways. style.css alone decides when it applies: it sets --sideways on frames with the
// class "side". Ask again whenever something is resized, as the phone may be turned at any time.
export const sideways = (el: Element) => getComputedStyle(el).getPropertyValue('--sideways').trim() === '1';

// Calls fit when the element is first shown, and when it or the element around it changes size.
export function onResize(el: Element, fit: () => void) {
  if (typeof ResizeObserver === 'undefined') return;
  const watch = new ResizeObserver(fit);
  watch.observe(el);
  queueMicrotask(() => { if (el.parentElement) watch.observe(el.parentElement); }); // by then it has one
}

// The picture beside the words of a board stands at the bottom right of `top`, above the tray or buttons. It has one size
// for each window, whatever the words and the piece are just now, so it is worked out from the longest words the board
// can show. Where it would be too small to look meant, it is left out in every state.
export interface Longest { title: string[]; note: string[] }
export interface Ink { right: number; bottom: number } // where the visible part ends in the picture's 200 x 200 box
const WIDE = 150, HIGH = 200; // the widest piece (the knight) and the tallest (the king)
const AWAY = 14; // px between the picture and the words
const LEAST = 130; // px

const pen = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
function widest(el: Element, words: string[]): number {
  const { fontWeight, fontSize, fontFamily } = getComputedStyle(el);
  if (pen) pen.font = `${fontWeight} ${fontSize} ${fontFamily}`;
  return pen ? Math.max(...words.map((t) => pen.measureText(t).width)) : 0;
}

// How far below the top of `top` the picture beside the words of a board may begin where it stands under the speaker, which
// is in the same corner: 8 px below its icon. Its box is 2 px higher than what is drawn in it.
export const underSpeaker = (top: HTMLElement) => {
  const icon = top.parentElement?.querySelector('.corner svg');
  return icon ? icon.getBoundingClientRect().bottom - 2 + 8 - top.getBoundingClientRect().top : 0;
};
// The highest that any piece reaches at its right, where the speaker is: the rook, in its 200 x 200 box.
export const HIGHEST = 14;

export function fitBeside(top: HTMLElement, title: HTMLElement, note: HTMLElement, longest: Longest, art: SVGElement, ink: Ink) {
  const at = top.getBoundingClientRect(), style = getComputedStyle(top);
  const left = at.left + parseFloat(style.paddingLeft), right = at.right - parseFloat(style.paddingRight), foot = at.bottom - parseFloat(style.paddingBottom);
  let k = Math.min((foot - at.top - parseFloat(style.paddingTop)) / HIGH, (right - left) / WIDE);
  k = Math.min(k, (foot - at.top - underSpeaker(top)) / (HIGH - HIGHEST)); // the same for every piece
  // Beside each block of words, or below it.
  for (const [el, words] of [[title, longest.title], [note, longest.note]] as const) {
    k = Math.min(k, Math.max((right - left - widest(el, words) - AWAY) / WIDE, (foot - el.getBoundingClientRect().bottom - AWAY) / HIGH));
  }
  art.setAttribute('style', k * HIGH < LEAST ? 'display: none'
    : `left: ${(right - at.left - ink.right * k).toFixed(2)}px; top: ${(foot - at.top - ink.bottom * k).toFixed(2)}px; width: ${(200 * k).toFixed(2)}px; height: ${(200 * k).toFixed(2)}px`);
}
