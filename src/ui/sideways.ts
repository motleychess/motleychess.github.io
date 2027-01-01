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

// Help and the Sunday rules held sideways: their text stands in the middle of the room beside the column by its lines as
// seen, which are ragged, not by its box. The room runs from the frame's padding to the column's words; the text keeps
// at least its own gap before those words (its padding at the right), so where it fills the room it stays at the left.
export function centreLines(text: HTMLElement) {
  text.style.removeProperty('translate');
  const frame = text.parentElement, row = frame?.querySelector(':scope > .mode-row, :scope > .date-row');
  if (!frame || !row || !sideways(text)) return;
  const range = document.createRange();
  range.selectNodeContents(text);
  const lines = [...range.getClientRects()].filter((r) => r.width > 1);
  if (!lines.length) return;
  const f = frame.getBoundingClientRect(), from = f.left + parseFloat(getComputedStyle(frame).paddingLeft);
  const words = row.getBoundingClientRect().left + 18, least = parseFloat(getComputedStyle(text).paddingRight) + 18;
  const left = Math.min(...lines.map((r) => r.left)) - from, right = words - Math.max(...lines.map((r) => r.right));
  const move = Math.max(-left, Math.min((right - left) / 2, right - least));
  if (Math.abs(move) >= 0.25) text.style.setProperty('translate', `${move.toFixed(2)}px 0`);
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

// The buttons of a board held sideways. The board fills the window's height where it can, and the buttons share the room
// beside it: side by side where each label fits on one line there (both labels of Resign count, so a tap never changes
// it), else one above the other, as wide as the room ("is-stacked"), where the window is high enough for that without
// making the picture above them smaller than the width allows. Then style.css gives the board more of the width
// ("is-tight"). Lower windows, phones, keep the row with labels on two lines, beside a board that may need to be narrower.
const CLEAR = 12; // px
const stacks = new WeakMap<Element, () => void>();
// Lays the buttons out now, not when the browser next looks: for Land, which measures the board as the screen goes up.
export const stackNow = (frame: Element) => stacks.get(frame)?.();
export function stackButtons(frame: HTMLElement) {
  const row = frame.querySelector<HTMLElement>(':scope > .actions');
  if (!row) return;
  const oneLine = () => {
    row.classList.add('is-measuring');
    const fit = [...row.querySelectorAll<HTMLElement>('.btn')].every((b) => {
      const room = b.clientWidth - 2 * CLEAR; // not crowded: as far from its sides as upright
      const range = document.createRange();
      range.selectNodeContents(b);
      return [...range.getClientRects()].every((r) => r.width <= room + 0.5);
    });
    row.classList.remove('is-measuring');
    return fit;
  };
  const roomy = () => {
    if (document.scrollingElement && document.scrollingElement.scrollHeight > innerHeight + 0.5) return false;
    const top = frame.querySelector<HTMLElement>('.play-top'), note = top?.querySelector('.play-note');
    if (!top || !note) return true;
    const at = top.getBoundingClientRect(), style = getComputedStyle(top);
    const foot = at.bottom - parseFloat(style.paddingBottom), room = foot - note.getBoundingClientRect().bottom - AWAY;
    if (room < 0) return false;
    if (!top.querySelector('.play-art')) return true; // the hunt: its figure stands beside the headline
    const wide = at.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    // The picture may come out a little smaller, by a quarter at most.
    return room >= Math.min(wide / WIDE, (foot - at.top - parseFloat(style.paddingTop)) / HIGH) * HIGH * 0.75;
  };
  const lay = () => {
    frame.classList.remove('is-tight', 'is-stacked');
    if (!sideways(frame)) return;
    frame.classList.add('is-tight');
    if (oneLine()) return;
    frame.classList.add('is-stacked');
    if (!roomy()) frame.classList.remove('is-tight', 'is-stacked');
  };
  stacks.set(frame, lay);
  onResize(row, () => requestAnimationFrame(lay));
}
