// The art of a poster is a button that plays the poster's tune: its board, read like a page. The button is empty and lies
// over the art, so it changes nothing in the picture.
import { h } from './dom';
import { sounds } from './sounds';
import { ignoreRepeats } from './taps';

export function tuneButton(): HTMLElement {
  const button = h('button', { type: 'button', onclick: () => sounds.toggleTune() });
  const el = ignoreRepeats(h('div', { class: 'tune' }, button));
  sounds.follow('tune', () => {
    button.setAttribute('aria-label', sounds.playing() ? 'Stop the tune' : 'Play today’s tune');
    el.hidden = sounds.setting() === 'off';
  });
  return el;
}

export interface Rect { left: number; top: number; right: number; bottom: number } // px in the window

// Puts it over the art. art: where the pieces are; inside: what they are cut off by.
export function placeTune(el: HTMLElement, art: Rect, inside: Rect) {
  const frame = el.parentElement?.getBoundingClientRect();
  if (!frame) return;
  const left = Math.max(art.left, inside.left), top = Math.max(art.top, inside.top);
  el.style.left = `${(left - frame.left).toFixed(2)}px`;
  el.style.top = `${(top - frame.top).toFixed(2)}px`;
  el.style.width = `${Math.max(0, Math.min(art.right, inside.right) - left).toFixed(2)}px`;
  el.style.height = `${Math.max(0, Math.min(art.bottom, inside.bottom) - top).toFixed(2)}px`;
}
// Held sideways the art may reach a little way into the column of words. The button does not.
export function besideWords(svg: SVGElement, box: DOMRect, flip = false): Rect {
  const words = svg.parentElement!.getBoundingClientRect();
  return flip ? { left: box.left, top: box.top, right: words.left, bottom: box.bottom } : { left: words.right, top: box.top, right: box.right, bottom: box.bottom };
}
