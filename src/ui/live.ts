// Speaks to screen readers. Put `el` on the screen once, then call `say`.
import { h } from './dom';

export function liveRegion() {
  const el = h('p', { class: 'visually-hidden', 'aria-live': 'polite' });
  return {
    el,
    say(text: string) {
      el.textContent = '';
      // A fresh node each time, so the same words twice are still read out.
      requestAnimationFrame(() => { el.textContent = text; });
    },
  };
}
