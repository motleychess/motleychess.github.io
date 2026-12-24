// The poster wall: one month, three posters per row, with the result on each.
import { isTiled, PALETTES } from '../../kit/src/poster.js';
import { today } from '../game/daily';
import { cap, inWords } from '../game/puzzle';
import { monthOf, wallMonth, wallSample, type WallDay, type WallMonth, type WallParams } from '../game/wall';
import { posterPieces, type Shape } from '../ui/art';
import { button, modeRow, type Mode } from '../ui/controls';
import { h, s } from '../ui/dom';
import { BLACK, gridArt } from '../ui/hidden';
import { goDaily, goMode } from '../ui/home';
import { onLookAgain } from '../ui/look-again';
import { reducedMotion } from '../ui/motion';
import { drawShape } from '../ui/poster';
import { ignoreRepeatTap } from '../ui/taps';
import { applyTheme } from '../ui/theme';
import type { Nav, Screen } from '../router';

type Palette = (typeof PALETTES)[number];

// A weekday not solved yet looks like a Sunday not found: on Black, its art a dark silhouette in the Sunday greys
// (style.css); tiles are dark squares with their pieces cut out in the background. data-shut says which: "bg", or the
// ink it stands for, 0 to 2.
const shut = (d: Extract<WallDay, { kind: 'daily' }>, tiled: boolean) => (a: Shape, i: number): Shape & { shut: string } => {
  const P = d.style.palette, ink = P.inks.indexOf(a.fill);
  return { ...a, shut: tiled ? (i === 0 ? '0' : 'bg') : a.fill === P.bg || ink < 0 ? 'bg' : String(ink) };
};

// A tile shows the poster's art at one third of its size, from side to side, standing on the tile's foot.
function tileArt(d: WallDay): SVGElement {
  const foot = d.kind === 'daily' && d.style.low ? 432 : 640;
  const art = d.kind === 'sunday' ? [gridArt(d.pieces, d.artDay, d.lit, 280, true)]
    : posterPieces(d.piece, d.n, d.style, true).pieces.flatMap((p) => d.solved ? p.shapes : p.shapes.map(shut(d, isTiled(d.piece, d.style))))
      .map((a) => { const el = drawShape(a); if ('shut' in a) el.setAttribute('data-shut', String(a.shut)); return el; });
  return s('svg', { viewBox: `0 ${foot - 438} 390 438`, class: 'tile-art', 'aria-hidden': 'true', preserveAspectRatio: 'xMidYMax slice' }, ...art);
}

function tile(d: WallDay, open: () => void): HTMLElement {
  const P: Palette = d.kind === 'daily' && d.solved ? d.style.palette : BLACK;
  const b = h('button', { type: 'button', class: 'tile', 'aria-label': d.label, 'data-day': d.day, style: `--bg:${P.bg};--ink:${P.ink}`, onclick: open },
    h('span', { class: 'tile-head' }, h('span', {}, d.date), d.result && h('span', { class: 'tile-result', 'data-word': d.result }, d.result)));
  b.append(tileArt(d));
  return h('li', {}, b);
}

// A long number of looks ("Twenty-seven", or "Seventeen" on a narrow phone) does not fit beside the date at 16 px,
// so it becomes a figure. The label still says it in words.
function fitResults(list: HTMLElement) {
  for (const el of list.querySelectorAll<HTMLElement>('.tile-result')) {
    const word = el.dataset.word!;
    if (word.length < 9) continue;
    el.textContent = word;
    const head = el.parentElement!, css = getComputedStyle(head);
    const room = head.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
    const beside = css.flexDirection === 'column' ? 0 : (head.firstElementChild as HTMLElement).offsetWidth + 6;
    if (el.offsetWidth + beside <= room) continue;
    for (let n = 1; n <= 60; n++) if (cap(inWords(n)) === word) el.textContent = String(n);
  }
}

// The month on one line at 80 px, smaller only where it would not fit, its visible left edge in line with "Daily" and the streak.
function measure(name: string): string {
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return '';
  ctx.font = '400 100px Anton, Impact, sans-serif';
  const m = ctx.measureText(name);
  return `--left-ink:${(-m.actualBoundingBoxLeft / 100).toFixed(4)};--wide:${((m.actualBoundingBoxLeft + m.actualBoundingBoxRight) / 100).toFixed(4)}`;
}

// Where the wall is scrolled to: the poster in the middle of the view, and how far down it the middle is (1 is its
// foot). It means the same whether the tiles scroll or the whole page does, so turning the phone keeps the posters.
// Empty: as it opens. It is kept with this step of the browser's history, so Back returns to it.
interface Place { day?: string; at?: number }
const savedPlace = (): Place | null => (history.state?.name === 'wall' && history.state.place) || null;

export const wall: Screen<WallParams | null> = {
  sample: () => ({ sample: 'wall' }),
  title: (p) => { const w = load(p); return `${w.name} ${w.year}`; },
  render(params, nav) {
    applyTheme(BLACK);
    const sample = !!params && 'sample' in params;
    let shown = load(params);
    const title = h('h1', { class: 'wall-title', tabindex: -1, 'data-focus': true });
    const streak = h('p', { class: 'wall-streak' });
    const list = h('ul', { class: 'wall-list', role: 'list' });
    const area = h('div', { class: 'wall-days' }, list);
    const actions = h('div', { class: 'actions' });

    let place: Place = savedPlace() ?? {}, still = -1; // still: where `put` last scrolled to
    const scrolls = () => getComputedStyle(area).overflowY === 'auto'; // the tiles, or else the whole page
    const tiles = () => [...list.querySelectorAll<HTMLElement>('.tile')];
    // The part of the screen the tiles are seen in, and how far down it is scrolled.
    const view = () => {
      if (!scrolls()) return { top: 0, height: window.innerHeight, y: window.scrollY, max: document.documentElement.scrollHeight - window.innerHeight };
      return { top: area.getBoundingClientRect().top, height: area.clientHeight, y: area.scrollTop, max: area.scrollHeight - area.clientHeight };
    };
    const scrollTo = (y: number) => {
      if (scrolls()) area.scrollTop = y; else window.scrollTo(0, y);
      still = view().y;
    };
    // It opens on the latest day, scrolled as far as it goes, but never with a date or result, or the month, cut through.
    const opening = () => {
      const { top, y, max } = view(), all = tiles();
      if (scrolls()) return max; // whole rows, see `fitRows`
      const from = (t: HTMLElement) => t.getBoundingClientRect().top - top + y; // where it would touch the top of the view
      if (max <= 0 || !all.length) return 0;
      if (max < from(all[0]!)) { // a short page: from the top, or else from the month or the streak line
        if (from(all.at(-1)!) + 0.6 * all[0]!.offsetHeight < view().height) return 0;
        return [title, streak].map(from).filter((stop) => stop <= max).at(-1) ?? 0;
      }
      const cut = from(all.find((t) => from(t) + t.offsetHeight - 1 > max + 1) ?? all[0]!);
      const head = all[0]!.querySelector<HTMLElement>('.tile-head')!, words = head.offsetTop + head.offsetHeight + 2;
      return max - cut < words ? cut : max;
    };
    const read = () => {
      const { top, height, y } = view(), middle = top + height / 2;
      if (Math.abs(y - still) < 1) return; // not moved by the player
      const t = tiles().find((x) => x.getBoundingClientRect().bottom > middle) ?? tiles().at(-1);
      if (t) place = { day: t.dataset.day!, at: (middle - t.getBoundingClientRect().top) / t.offsetHeight };
    };
    const put = () => {
      const { top, height, y } = view(), t = tiles().find((x) => x.dataset.day === place.day);
      scrollTo(t ? t.getBoundingClientRect().top + place.at! * t.offsetHeight - top - height / 2 + y : opening());
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const save = () => {
      clearTimeout(timer);
      if (history.state?.name !== 'wall') return;
      try { history.replaceState({ ...history.state, place }, ''); } catch { /* only the place is lost */ }
    };
    const onScroll = () => { read(); clearTimeout(timer); timer = setTimeout(save, 200); };

    const fill = (w: WallMonth) => {
      shown = w;
      title.textContent = w.name;
      title.setAttribute('style', measure(w.name));
      streak.textContent = w.streak;
      list.setAttribute('aria-label', `Posters of ${w.name} ${w.year}`);
      list.replaceChildren(...w.days.map((d) => tile(d, () => { read(); save(); nav.go(d.route.name, d.route.params); })));
      // Blanks go before the first day, so the latest one ends the last row.
      const first = list.firstElementChild as HTMLElement | null, blanks = (columns: number) => 1 + ((columns - (w.days.length % columns)) % columns);
      first?.setAttribute('style', `--from-3:${blanks(3)};--from-2:${blanks(2)}`);
      const before = w.previous;
      actions.replaceChildren(
        ...(before ? [button(before.name, 'second', () => { read(); save(); nav.go('wall', { month: before.month }); })] : []),
        button('Today', 'second', () => { read(); save(); goDaily(nav); }));
      fitResults(list);
    };
    // Puts every edge of a tile on a whole pixel of the screen. Inside one, the tile beside it would show through as a line.
    // Where the tiles scroll, the list is a whole number of rows high, with the height left over shared above and below it.
    const fitRows = () => {
      list.classList.remove('snapped');
      list.removeAttribute('style');
      const first = list.firstElementChild as HTMLElement;
      first.style.gridColumnStart = '';
      area.removeAttribute('style');
      const ratio = window.devicePixelRatio || 1, px = Number.isInteger(ratio) ? 1 : ratio; // whole CSS px where those are whole too
      const snap = (v: number) => Math.round(v * px) / px;
      const tracks = (count: number, size: number) => Array.from({ length: count }, (_, i) => snap((i + 1) * size) - snap(i * size));
      const columns = getComputedStyle(list).gridTemplateColumns.split(' ').length, row = snap(first.getBoundingClientRect().height);
      first.style.gridColumnStart = `var(--from-${columns})`;
      const top = area.getBoundingClientRect().top + window.scrollY;
      const wide = tracks(columns, area.clientWidth / columns);
      list.style.gridTemplateColumns = wide.map((w) => `${w}px`).join(' ');
      list.style.setProperty('--art-high', `${(Math.max(...wide) * 146) / 130}px`); // the art fits the widest column
      list.style.gridAutoRows = `${row}px`;
      let above = 0;
      if (scrolls()) {
        const room = area.clientHeight, high = row * Math.max(1, Math.floor((room + 1) / row));
        above = Math.max(0, (room - high) / 2);
        // Scrolling stops on whole CSS px only. Where rows do not, 1 px less keeps out the foot of the row above.
        area.style.flex = `0 0 ${Number.isInteger(ratio) ? high : high - 1}px`;
      }
      area.style.marginTop = `${Math.ceil((top + above) * px - 0.1) / px - top}px`;
      list.classList.add('snapped');
    };
    fill(shown);

    const frame = h('div', { class: 'frame wall side' },
      modeRow({ current: 'daily', go: (to) => modeFromWall(to, shown, nav, () => { read(); save(); }) }),
      h('div', { class: 'wall-top' }, title, streak), area, actions);

    // Turning the phone, or a window of another size. When only the height of a scrolling page changes, it is the
    // browser's address bar coming or going, and the page stays as it is.
    let shape = '', watch: ResizeObserver | undefined;
    const refit = () => {
      const now = window.devicePixelRatio + (scrolls() ? `list ${area.clientWidth} ${frame.clientHeight}` : `page ${area.clientWidth}`);
      if (now === shape) return;
      shape = now;
      fitRows();
      fitResults(list);
      put();
    };
    // Once the router has put the wall on the page and scrolled it to the top.
    queueMicrotask(() => {
      if (!frame.isConnected) return;
      const fresh = !savedPlace();
      try { history.scrollRestoration = 'manual'; } catch { /* the browser may then move it as well */ }
      refit();
      if (fresh && scrolls() && view().max > 1) settle(list, list.firstElementChild!.getBoundingClientRect().height);
      area.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', refit);
      if (typeof ResizeObserver !== 'undefined') { watch = new ResizeObserver(refit); watch.observe(frame); }
    });
    // The watcher too: it would see the wall taken away as a new size, and scroll the screen that came after it.
    frame.addEventListener('leave', () => {
      clearTimeout(timer);
      watch?.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', refit);
    });

    // Solved in another tab, or a new day: the tiles change, and the same ones stay in view.
    if (!sample) onLookAgain(frame, () => {
      const now = load(params);
      if (JSON.stringify(now) === JSON.stringify(shown)) return;
      read();
      if (now.month !== shown.month) place = {};
      const focused = (document.activeElement as HTMLElement | null)?.dataset.day;
      const heldButton = [...actions.children].indexOf(document.activeElement!);
      fill(now);
      fitRows();
      put();
      if (focused) tiles().find((t) => t.dataset.day === focused)?.focus({ preventScroll: true });
      if (heldButton >= 0) (actions.children[heldButton] as HTMLElement | undefined)?.focus({ preventScroll: true });
    });
    return ignoreRepeatTap(frame);
  },
};

// The sample keeps the stripes of its picture, which is older than the tiles.
const striped = (w: WallMonth): WallMonth => ({ ...w, days: w.days.map((d) => (d.kind === 'daily' ? { ...d, style: { ...d.style, tiles: false } } : d)) });
const load = (p: WallParams | null): WallMonth => (p && 'sample' in p ? striped(wallSample()) : wallMonth(p?.month));

function modeFromWall(to: Mode | 'wall' | 'help', shown: WallMonth, nav: Nav, keep: () => void) {
  if (to === 'wall' && shown.month === monthOf(today())) return; // already here
  keep();
  goMode(nav, to);
}

// The tiles settle down into place, so the row above shows for a moment: there is more to scroll to.
function settle(list: HTMLElement, row: number) {
  if (reducedMotion()) return;
  list.animate?.([{ transform: `translateY(${Math.round(row * 0.5)}px)` }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.2, .7, .3, 1)' });
}
