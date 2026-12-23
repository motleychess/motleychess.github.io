// The layout for a phone held sideways. style.css alone decides when it applies: it sets --sideways on frames with the
// class "side". Ask again whenever something is resized, as the phone may be turned at any time.
export const sideways = (el: Element) => getComputedStyle(el).getPropertyValue('--sideways').trim() === '1';

// Calls fit when the element is first shown, and when it or the element around it changes size.
export function onResize(el: Element, fit: () => void) {
  if (typeof ResizeObserver === 'undefined') return;
  const watch = new ResizeObserver(() => {
    if (el.parentElement) watch.observe(el.parentElement); // does nothing the second time
    fit();
  });
  watch.observe(el);
}

// The visible part of a picture in its 200 x 200 box.
export interface Ink { left: number; right: number; top: number; bottom: number }
const AWAY = 14; // px between the picture and the words
const LEAST = 130; // px: a smaller picture looks like a stray piece, so it is left out

// The large picture beside the words of a board: at the bottom right of `box`, inside its padding, as large as the words allow.
export function fitBeside(box: HTMLElement, words: Element[], art: SVGElement, ink: Ink) {
  const at = box.getBoundingClientRect(), style = getComputedStyle(box), wide = ink.right - ink.left, high = ink.bottom - ink.top;
  const R = at.right - parseFloat(style.paddingRight), B = at.bottom - parseFloat(style.paddingBottom);
  let k = Math.min((B - at.top - parseFloat(style.paddingTop)) / high, (R - at.left - parseFloat(style.paddingLeft)) / wide);
  const range = document.createRange();
  for (const part of words) {
    range.selectNodeContents(part);
    // Beside each line of words, or below it.
    for (const r of range.getClientRects()) k = Math.min(k, Math.max((R - r.right - AWAY) / wide, (B - r.bottom - AWAY) / high));
  }
  art.setAttribute('style', k * high < LEAST ? 'display: none'
    : `left: ${(R - at.left - ink.right * k).toFixed(2)}px; top: ${(B - at.top - ink.bottom * k).toFixed(2)}px; width: ${(200 * k).toFixed(2)}px; height: ${(200 * k).toFixed(2)}px`);
}
