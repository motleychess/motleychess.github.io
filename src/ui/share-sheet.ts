// The site's own share sheet, for browsers that cannot hand a picture to the phone's. A native <dialog>, so the focus
// stays inside, Escape closes it and the page behind cannot be pressed.
import type { ShareCard } from '../game/share';
import { button, buttonRow } from './controls';
import { h, s } from './dom';
import { liveRegion } from './live';
import { ignoreRepeats, ignoreRepeatTap } from './taps';

export interface SheetOpts {
  title: string;
  card: ShareCard;
  image: Promise<Blob | null>; // null: it could not be made, and copying still works
  from: HTMLElement; // the button that opened it, focused again afterwards
  cover?: SVGGraphicsElement | null; // the headline behind it: the sheet reaches up over all of it, or it would be cut through
}

const KEEP = 30_000; // ms: a browser may still be reading the picture just after the sheet closes

// "Motley Chess, 9 January: Second try." Keeps the date together, and the result, so neither is split over two lines.
const tidy = (text: string) => text.replace(/(\d) (?=[A-Z])/, '$1\u00a0').replace(/: (.+)$/, (_, result: string) => ': ' + result.replaceAll(' ', '\u00a0'));

// Shows the sheet inside `screen`, so leaving the screen (Back) takes the sheet with it.
export function openSheet(screen: HTMLElement, { title, card, image, from, cover }: SheetOpts): HTMLDialogElement {
  const live = liveRegion();
  let src = '', open = true;

  const copy = button('Copy link', 'second', async () => {
    let done = true;
    try { await navigator.clipboard.writeText(`${card.text} ${card.url}`); } catch { done = false; }
    live.say(done ? 'Copied' : 'Could not copy. The address is shown above the buttons.');
    refused.hidden = done;
    fit();
    clearTimeout(timer);
    copy.textContent = done ? 'Copied' : 'Copy link';
    timer = setTimeout(() => { copy.textContent = 'Copy link'; }, 2500);
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const refused = h('div', { class: 'sheet-refused', hidden: true }, h('p', {}, 'Could not\u00a0copy. The\u00a0address\u00a0is:'), h('p', { class: 'sheet-address' }, ...card.url.split(/(?<=[/.-])(?=[^/])/).flatMap((part) => [part, h('wbr', {})])));

  const save = button('Save image', 'main', async () => {
    await image;
    if (src && open) h('a', { href: src, download: card.file }).click();
  });
  const picture = h('div', { class: 'sheet-picture' });
  const note = h('p', {}, tidy(card.text));
  const close = h('button', { type: 'button', class: 'sheet-close', 'aria-label': 'Close', onclick: () => leave() },
    s('svg', { viewBox: '0 0 20 20', width: 20, height: 20, 'aria-hidden': 'true' }, s('path', { d: 'M2 2L18 18M18 2L2 18', stroke: 'currentColor', 'stroke-width': 3.5 })));

  const sheet = h('dialog', { class: 'sheet', 'aria-labelledby': 'sheet-title' },
    h('h2', { id: 'sheet-title', tabindex: -1, autofocus: true }, title), close,
    h('div', { class: 'sheet-body' }, picture, h('div', { class: 'sheet-text' }, note, refused)),
    buttonRow(copy, save), live.el);
  // A press outside the sheet closes it. (The dialog itself is only hit there: its box is the sheet.)
  sheet.addEventListener('click', (e) => {
    const b = sheet.getBoundingClientRect();
    if (e.target === sheet && e.detail && (e.clientY < b.top || e.clientX < b.left || e.clientX > b.right)) leave();
  });

  // The sheet is a step in the browser's history, so Back closes it and stays on this screen. Every other way of
  // closing takes that same step back, so none is left over.
  let step = false, leaving = false;
  const leave = () => {
    if (!step) { sheet.close(); return; }
    if (!leaving) history.back(); // `onBack` closes it
    leaving = true;
  };
  // Back to this screen's own step: the router sees that it is already showing.
  const onBack = () => {
    step = false;
    window.removeEventListener('popstate', onBack);
    if (open) sheet.close();
  };
  sheet.addEventListener('cancel', (e) => { if (step) { e.preventDefault(); leave(); } }); // Escape

  const end = () => {
    if (!open) return;
    open = false;
    clearTimeout(timer);
    if (src) setTimeout(() => URL.revokeObjectURL(src), KEEP);
    screen.removeEventListener('leave', gone);
    watch?.disconnect();
    document.documentElement.classList.remove('has-sheet');
    sheet.remove();
    if (from.isConnected) from.focus();
  };
  // Closed by the browser itself, before the step back was taken.
  sheet.addEventListener('close', () => { end(); if (step) leave(); });
  const gone = () => { window.removeEventListener('popstate', onBack); step = false; end(); };
  screen.addEventListener('leave', gone);

  let watch: ResizeObserver | undefined;
  const fit = () => {
    const headline = cover?.getScreenCTM()?.f; // the top of the headline block
    if (headline === undefined) return;
    sheet.style.minHeight = '';
    let top = Math.min(headline - 2, window.innerHeight - sheet.offsetHeight);
    // It covers a row of a Sunday's grid whole or not at all.
    const rows = [...cover!.ownerSVGElement!.querySelectorAll('.grid-tile')].map((t) => t.firstElementChild!.getBoundingClientRect().top);
    const above = Math.max(...rows.filter((y) => y < top)), high = rows.length ? rows[3]! - rows[0]! : 0;
    if (rows.length && top < above + high) top = above - 1;
    sheet.style.minHeight = `${Math.ceil(Math.min(window.innerHeight, window.innerHeight - top))}px`;
  };

  image.then((blob) => {
    if (!open) return;
    if (!blob) {
      picture.remove();
      save.remove();
      note.append(h('br'), 'The picture could not be made. You can still copy the link.');
      fit();
      return;
    }
    src = URL.createObjectURL(blob);
    picture.append(h('img', { src, alt: `The poster: ${card.lines.join(' ')}` }));
  });

  screen.append(sheet);
  // Watches the picture behind, which moves its headline first, and then the sheet follows.
  if (cover?.ownerSVGElement && typeof ResizeObserver !== 'undefined') { watch = new ResizeObserver(fit); watch.observe(cover.ownerSVGElement); }
  document.documentElement.classList.add('has-sheet'); // the page behind keeps still
  sheet.showModal();
  fit();
  try { history.pushState({ ...history.state, sheet: true }, ''); step = true; } catch { /* Back then leaves the screen */ }
  window.addEventListener('popstate', onBack);
  ignoreRepeats(sheet);
  ignoreRepeatTap(sheet); // a double tap on Share must not press Save image, which appears in the same place
  return sheet;
}
