// A new poster: its pieces slide in one by one from the back, the front piece last (SPEC Motion).
import { reducedMotion } from './motion';

const TOTAL = 450, ONE = 210; // ms: all of them, and each piece

// Posters shown since the page was loaded. Going Back to one shows it at rest.
const seen = new Set<string>();
export function isNew(key: string): boolean {
  const fresh = !seen.has(key);
  seen.add(key);
  return fresh;
}

// from: how far to the right they start, in poster units (negative for the left). They only move sideways, so they
// never cross the headline, and the poster's own frame hides what is outside it. The elements themselves are not
// changed, so at any moment the poster can be pressed, resized or left.
export function slideIn(pieces: SVGElement[], from: number) {
  if (reducedMotion()) return;
  const gap = pieces.length > 1 ? (TOTAL - ONE) / (pieces.length - 1) : 0;
  pieces.forEach((p, i) => {
    p.animate?.([{ transform: `translateX(${from}px)` }, { transform: 'translateX(0px)' }],
      { duration: pieces.length > 1 ? ONE : TOTAL, delay: i * gap, easing: 'cubic-bezier(.2, .7, .3, 1)', fill: 'backwards' });
  });
}
