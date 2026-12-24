// The white panel at the foot of a screen: a native <dialog>, so the focus stays inside, Escape closes it and the page
// behind cannot be pressed. It is a step in the browser's history, so Back closes it too.
import { button } from './controls';
import { h, s } from './dom';
import { liveRegion } from './live';
import { sideways } from './sideways';
import { sounds } from './sounds';
import { ignoreRepeats, ignoreRepeatTap } from './taps';

export interface SheetOpts {
  title: string;
  body: Node[];
  actions: HTMLElement;
  from: HTMLElement; // the button that opened it, focused again afterwards
  cover?: SVGGraphicsElement | null; // the headline behind it: the sheet reaches up over all of it, or it would be cut through
  below?: number; // it starts this many px below the headline's top instead, and the headline is hidden meanwhile
  end?(): void; // it has closed
}
export interface Sheet {
  el: HTMLDialogElement;
  isOpen(): boolean;
  fit(): void; // call when what is inside has changed
  say(text: string): void; // to screen readers
}

// The address on one line, all of it selected as soon as it is reached, by key or by touch.
const address = (url: string) => {
  const all = (e: Event) => (e.target as HTMLInputElement).select();
  return h('input', { type: 'text', id: 'sheet-address', class: 'sheet-address', readonly: true, value: url, onfocus: all, onclick: all });
};

// "Copy link", and the address to select by hand where copying is refused. message: asked for at each press.
export function copyLink(kind: 'main' | 'second', message: () => { text: string; url: string }, sheet: () => Sheet) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const refused = h('div', { class: 'sheet-refused', hidden: true });
  const el = button('Copy link', kind, () => copy());
  const show = (on: boolean) => { refused.hidden = !on; sheet().el.classList.toggle('is-refused', on); };
  async function copy() {
    const { text, url } = message();
    let done = true;
    try { await navigator.clipboard.writeText(`${text} ${url}`); } catch { done = false; }
    sheet().say(done ? 'Copied' : 'Could not copy. The address is shown above the buttons.');
    if (!done) refused.replaceChildren(h('label', { for: 'sheet-address' }, 'Could not\u00a0copy. The\u00a0address\u00a0is:'), address(url));
    show(!done);
    sheet().fit();
    clearTimeout(timer);
    el.textContent = done ? 'Copied' : 'Copy link';
    timer = setTimeout(() => { el.textContent = 'Copy link'; }, 2500);
  }
  // The message is another one now, so what was said about the last one goes.
  const reset = () => {
    clearTimeout(timer);
    el.textContent = 'Copy link';
    if (!refused.hidden) { show(false); sheet().fit(); }
  };
  return { el, refused, copy, reset };
}

// Shows the sheet inside `screen`, so leaving the screen takes the sheet with it.
export function openSheet(screen: HTMLElement, { title, body, actions, from, cover, below, end: ended }: SheetOpts): Sheet {
  const live = liveRegion();
  let open = true;
  const close = h('button', { type: 'button', class: 'sheet-close', 'aria-label': 'Close', onclick: () => leave() },
    s('svg', { viewBox: '0 0 20 20', width: 20, height: 20, 'aria-hidden': 'true' }, s('path', { d: 'M2 2L18 18M18 2L2 18', stroke: 'currentColor', 'stroke-width': 3.5 })));
  const sheet = h('dialog', { class: 'sheet', 'aria-labelledby': 'sheet-title' },
    h('h2', { id: 'sheet-title', tabindex: -1, autofocus: true }, title), close, ...body, actions, live.el);
  // A press outside the sheet closes it. (The dialog itself is only hit there: its box is the sheet.)
  sheet.addEventListener('click', (e) => {
    const b = sheet.getBoundingClientRect();
    if (e.target === sheet && e.detail && (e.clientY < b.top || e.clientX < b.left || e.clientX > b.right)) leave();
  });

  // The sheet is a step in the browser's history, so Back closes it and stays on this screen. Every other way of
  // closing takes that same step back, so none is left over.
  let step = false, leaving = false, going = false; // going: with its screen
  const leave = () => {
    if (!step) { sheet.close(); return; }
    if (!leaving) history.back(); // `onBack` closes it
    leaving = true;
  };
  // Back to this screen's own step: the router sees that it is already showing.
  const onBack = () => {
    step = false;
    window.removeEventListener('popstate', onBack);
    if (open) { sheet.close(); end(); } // at once: the close event comes later, and would take the focus back from where Tab has moved it
  };
  sheet.addEventListener('cancel', (e) => { if (step) { e.preventDefault(); leave(); } }); // Escape

  const end = () => {
    if (!open) return;
    open = false;
    if (!going) sounds.close();
    ended?.();
    screen.removeEventListener('leave', gone);
    watch?.disconnect();
    window.visualViewport?.removeEventListener('resize', fit);
    window.visualViewport?.removeEventListener('scroll', fit);
    if (below !== undefined && cover) cover.style.visibility = '';
    document.documentElement.classList.remove('has-sheet');
    sheet.remove();
    if (from.isConnected) from.focus();
  };
  // Closed by the browser itself, before the step back was taken.
  sheet.addEventListener('close', () => { end(); if (step) leave(); });
  const gone = () => { window.removeEventListener('popstate', onBack); step = false; going = true; end(); };
  screen.addEventListener('leave', gone);

  // An on-screen keyboard covers the foot of the page without changing its size. The sheet then stands on the keyboard,
  // with less around the field and buttons if it must. (Zoomed in, the player moves the view himself.) Returns its foot.
  const field = sheet.querySelector('input');
  if (field) sheet.classList.add('has-field');
  const aboveKeyboard = (foot: number): number => {
    const view = window.visualViewport;
    sheet.style.marginBottom = sheet.style.maxHeight = '';
    sheet.classList.remove('is-tight');
    if (!view || view.scale > 1.01) return foot;
    const seen = view.offsetTop + view.height, hidden = sheet.getBoundingClientRect().bottom - seen;
    if (hidden < 1) return foot;
    sheet.style.marginBottom = `${hidden}px`;
    sheet.style.maxHeight = `${view.height}px`;
    sheet.classList.toggle('is-tight', sheet.scrollHeight > view.height + 1);
    return seen;
  };

  // Held sideways the sheet covers the words, from top to bottom. A keyboard leaves it little height: it then fills what
  // is left and scrolls, with the field in view.
  const fitSideways = () => {
    const view = window.visualViewport;
    sheet.style.marginBottom = sheet.style.maxHeight = '';
    sheet.classList.remove('is-tight');
    if (!field || !view || view.scale > 1.01) return;
    if (view.offsetTop + view.height < window.innerHeight - 1) {
      sheet.style.marginTop = `${view.offsetTop}px`;
      sheet.style.maxHeight = `${view.height}px`;
    }
    sheet.classList.toggle('is-tight', sheet.scrollHeight > sheet.clientHeight + 1);
    if (document.activeElement === field) field.scrollIntoView({ block: 'nearest' });
  };

  let watch: ResizeObserver | undefined;
  const fit = () => {
    let foot = window.innerHeight;
    sheet.style.minHeight = sheet.style.marginTop = '';
    if (sideways(screen)) return fitSideways();
    if (field) foot = aboveKeyboard(foot);
    const headline = cover?.getScreenCTM()?.f; // the top of the headline block
    if (headline === undefined) return;
    let top = Math.min(headline + (below ?? -2), foot - sheet.offsetHeight);
    // It covers a row of a Sunday's grid whole or not at all.
    const rows = [...cover!.ownerSVGElement!.querySelectorAll('.grid-tile')].map((t) => t.firstElementChild!.getBoundingClientRect().top);
    const above = Math.max(...rows.filter((y) => y < top)), high = rows.length ? rows[3]! - rows[0]! : 0;
    if (rows.length && top < above + high) top = above - 1;
    sheet.style.minHeight = `${Math.ceil(Math.min(foot, foot - top))}px`;
  };

  screen.append(sheet);
  // Watches the picture behind, which moves its headline first, and then the sheet follows.
  if (cover?.ownerSVGElement && typeof ResizeObserver !== 'undefined') { watch = new ResizeObserver(fit); watch.observe(cover.ownerSVGElement); }
  if (field) {
    window.visualViewport?.addEventListener('resize', fit);
    window.visualViewport?.addEventListener('scroll', fit);
  }
  if (below !== undefined && cover) cover.style.visibility = 'hidden';
  document.documentElement.classList.add('has-sheet'); // the page behind keeps still
  sheet.showModal();
  sounds.open();
  fit();
  try { history.pushState({ ...history.state, sheet: true }, ''); step = true; } catch { /* Back then leaves the screen */ }
  window.addEventListener('popstate', onBack);
  ignoreRepeats(sheet);
  ignoreRepeatTap(sheet); // a double tap on the button must not press the one that appears in the same place
  return { el: sheet, isOpen: () => open, fit, say: live.say };
}
