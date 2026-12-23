// The poster wall: one month, three posters per row, with the result on each.
import { PALETTES } from '../../kit/src/poster.js';
import { today } from '../game/daily';
import { cap, inWords } from '../game/puzzle';
import { monthOf, wallMonth, wallSample, type WallDay, type WallMonth, type WallParams } from '../game/wall';
import { posterPieces } from '../ui/art';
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

// A tile shows the poster's art zone at 0.381 of its size, standing on the tile's foot and cropped at the sides. For some
// counts a sliver of background, 1 or 2 px wide, would be left beside a piece that ends almost at the side. Rooks and
// Sundays are shown a little nearer or further away for that, and others moved a little sideways: px in a 130 px tile.
const SCALE: Record<string, number> = { r5: 0.37, r6: 0.39, r7: 0.39, r8: 0.39, r9: 0.39, r10: 0.385, r11: 0.385, r12: 0.385 };
const NUDGE: Record<string, number> = { b3: 0.75, b5: -0.25, b8: 0.75, b9: 2.25, b10: -2, b12: -1.75, p5: -0.5, p9: -0.5, p12: 0.5 };
function tileArt(d: WallDay): SVGElement {
  const key = d.kind === 'daily' ? d.piece + d.n : '', scale = d.kind === 'sunday' ? 0.39 : SCALE[key] ?? 0.381;
  const WIDE = 130 / scale, HIGH = 146 / scale; // the picture's 130 px, and a little above the art
  const foot = d.kind === 'daily' && d.style.low ? 432 : 640;
  const left = 195 - WIDE / 2 - ((NUDGE[key] ?? 0) / scale) * (d.kind === 'daily' && d.style.flip ? -1 : 1);
  // What reaches below the foot goes under the next row of tiles, so it needs no cover.
  const art = d.kind === 'sunday' ? [gridArt(d.pieces, d.artDay, d.lit, 268, false)]
    : posterPieces(d.piece, d.n, d.style).pieces.flatMap((p) => p.shapes).map(drawShape);
  return s('svg', { viewBox: `${left.toFixed(2)} ${(foot - HIGH).toFixed(2)} ${WIDE.toFixed(2)} ${HIGH.toFixed(2)}`, class: 'tile-art', 'aria-hidden': 'true', preserveAspectRatio: 'xMidYMax slice' }, ...art);
}

function tile(d: WallDay, open: () => void): HTMLElement {
  const P: Palette = d.kind === 'daily' ? d.style.palette : BLACK;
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
      const tracks = (count: number, size: number) => Array.from({ length: count }, (_, i) => `${snap((i + 1) * size) - snap(i * size)}px`).join(' ');
      const columns = getComputedStyle(list).gridTemplateColumns.split(' ').length, row = snap(first.getBoundingClientRect().height);
      first.style.gridColumnStart = `var(--from-${columns})`;
      const top = area.getBoundingClientRect().top + window.scrollY;
      list.style.gridTemplateColumns = tracks(columns, area.clientWidth / columns);
      list.style.gridAutoRows = `${row}px`;
      let above = 0;
      if (scrolls()) {
        const room = area.clientHeight, high = row * Math.max(1, Math.floor((room + 1) / row));
        above = Math.max(0, (room - high) / 2);
        area.style.flex = `0 0 ${high}px`;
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

const load = (p: WallParams | null): WallMonth => (p && 'sample' in p ? wallSample() : wallMonth(p?.month));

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
