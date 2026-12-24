// A quick double tap on a button that opens a screen must not press whatever is in the same place on that screen.
const SETTLE = 400; // ms
const REACH = 40; // px: a double tap lands about where the first one did

// The latest tap, forgotten once it is too old to be the first half of a double tap.
// A keyboard or screen reader press has no position (detail 0).
let tap: { x: number; y: number } | null = null;
window.addEventListener('click', (e) => {
  if (!e.detail) return;
  const now = (tap = { x: e.clientX, y: e.clientY });
  setTimeout(() => { if (tap === now) tap = null; }, SETTLE);
}, true);

// Call while building a screen. Taps elsewhere on it, and all key presses, work at once.
export function ignoreRepeatTap<T extends HTMLElement>(screen: T): T {
  const from = tap;
  if (!from) return screen;
  const stop = () => screen.removeEventListener('click', guard, true);
  let timer = setTimeout(stop, SETTLE);
  function guard(e: MouseEvent) {
    if (!e.detail || Math.hypot(e.clientX - from!.x, e.clientY - from!.y) > REACH) return;
    e.stopPropagation();
    e.preventDefault();
    clearTimeout(timer); // a third tap counts from the second
    timer = setTimeout(stop, SETTLE);
  }
  screen.addEventListener('click', guard, true);
  return screen;
}

// Counts a double tap, or a held Enter key, on one button inside `el` as a single press, so it cannot pick a piece up
// and put it down again. Quick presses on different buttons all count.
export function ignoreRepeats<T extends HTMLElement>(el: T): T {
  let last: Element | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  el.addEventListener('keydown', (e) => { if (e.repeat && e.key === 'Enter') e.preventDefault(); }, true);
  el.addEventListener('click', (e) => {
    const b = (e.target as Element).closest('button');
    if (!b || b.matches('.mode-icon')) return; // the speaker goes on with every tap, as on a poster
    if (b === last) { e.stopPropagation(); e.preventDefault(); }
    last = b;
    clearTimeout(timer); // a third tap counts from the second
    timer = setTimeout(() => { last = null; }, SETTLE);
  }, true);
  return el;
}
