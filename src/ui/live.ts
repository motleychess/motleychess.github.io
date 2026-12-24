// Speaks to screen readers. Put `el` on the screen once, then call `say`.
import { h } from './dom';

// tag: a span where it stands among words or buttons, as in the top row.
export function liveRegion(tag: 'p' | 'span' = 'p') {
  const el = h(tag, { class: 'visually-hidden', 'aria-live': 'polite' });
  return {
    el,
    say(text: string) {
      el.textContent = '';
      // A fresh node each time, so the same words twice are still read out.
      requestAnimationFrame(() => { el.textContent = text; });
    },
  };
}
