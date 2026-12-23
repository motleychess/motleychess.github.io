// The hunt: open squares, place the army from the tray, then check.
// One module, seven pictures: sunday-start, -open, -pick, -place, -woke, -all and -wrong.
// data-screen on <html> follows the last thing that happened, so it always names the matching picture.
import { SIZE } from '../../kit/src/hidden.js';
import {
  canCheck, catchUp, cells, checkHunt, figure, foundParams, huntHeadline, huntNote, huntSample, SAMPLE_ART_DAY, start, tapSquare, tapTray, tray,
  type HuntCell, type HuntResult, type HuntSample, type HuntState,
} from '../game/hunt';
import { dateLine } from '../game/daily';
import { inWords, NAMES } from '../game/puzzle';
import { store as savedStore, type Store } from '../store';
import { button, buttonRow } from '../ui/controls';
import { arrowGrid } from '../ui/grid';
import { bigMark, inkLeft, inkRight, pieceMark, squareMark, sundayTheme, type Mark } from '../ui/hidden';
import { homeRoute } from '../ui/home';
import { liveRegion } from '../ui/live';
import { fitBeside, sideways, type Longest } from '../ui/sideways';
import { ignoreRepeatTap, ignoreRepeats } from '../ui/taps';
import { h } from '../ui/dom';
import type { Nav, Screen } from '../router';
import { foundName, sundayFound } from './sunday-found';

// home: opened from today's home poster, so Poster leads to whatever home is by then (it may be past midnight).
export type HuntParams = { day: number; home?: boolean } | { sample: HuntSample };

const SCREEN = { start: 'sunday-start', opened: 'sunday-open', picked: 'sunday-pick', placed: 'sunday-place', woke: 'sunday-woke', all: 'sunday-all', wrong: 'sunday-wrong', solved: 'sunday-found' } as const;
const TRAY_STATE = { free: 'to place', picked: 'picked up', placed: 'on the board', woken: 'woken' } as const;

const place = (at: number) => `row ${Math.floor(at / SIZE) + 1}, column ${(at % SIZE) + 1}`;
function describe(c: HuntCell): string {
  if (c.kind === 'closed') return 'closed';
  if (c.kind === 'piece') return c.woken ? `${NAMES[c.piece]}, woken` : `your ${NAMES[c.piece]}`;
  return `open, ${c.n} ${c.n === 1 ? 'attacks' : 'attack'}${c.red ? ', does not fit' : ''}`;
}

// The large figure stands on the board at the right, as large as it can be without touching the words or the top.
// Whole if that is at least MIN of full size. Otherwise a piece may run off the right edge a little, like the weekday
// figure. It is decoration, so where even the smallest size does not fit (200% zoom) it is left out.
// The longest lines, for the layout held sideways.
const LONGEST: Longest = { title: ['the bishop', 'the knight', 'the queen', 'to place'], note: ['Red numbers don’t fit.', 'Every number fits.', 'Tap a closed square.', 'You woke the bishop.', 'Twenty-seven looks,'] };
const NATURAL_TOP = 34, MIN = 0.7, SMALLEST = 0.4, CROP = 0.2;
function fitFigure(top: HTMLElement, words: HTMLElement[], svg: SVGSVGElement, m: Mark) {
  const box = top.getBoundingClientRect();
  if (!box.width) return;
  // Held sideways it stands above the tray instead. A number stands on 178.
  if (sideways(top)) return fitBeside(top, top.querySelector('h1')!, top.querySelector('p')!, LONGEST, svg, { right: inkRight(m), bottom: 'piece' in m ? 200 : 178 });
  svg.style.top = '';
  const range = document.createRange();
  const rows = words.filter((w) => w.textContent).map((w) => {
    const line = w.getBoundingClientRect();
    range.selectNodeContents(w);
    return { top: line.top - box.top, bottom: line.bottom - box.top, end: range.getBoundingClientRect().right - box.left + 10 };
  });
  const left = inkLeft(m), right = inkRight(m);
  // Where the figure's left edge goes at size k. In the pictures the frame ends 5 units past the screen edge.
  const at = (k: number) => {
    const y0 = box.height + 2 - 200 * k; // it stands 2 px below the edge
    return Math.max(box.width - 195 * k, ...rows.map((r) => r.end - k * inkLeft(m, (r.top - y0) / k, (r.bottom - y0) / k)));
  };
  // Whole: with most of its usual margin on the right. Cropped: no more than CROP of its width past the edge.
  const isWhole = (k: number) => at(k) + (right + 0.7 * (195 - right)) * k <= box.width;
  const isCropped = (k: number) => 'piece' in m && at(k) + (right - CROP * (right - left)) * k <= box.width;
  const most = Math.min(1, (box.height - NATURAL_TOP) / 198);
  const largest = (from: number, fits: (k: number) => boolean) => {
    for (let k = from; k >= SMALLEST; k -= 0.01) if (fits(k)) return k;
    return 0;
  };
  const enough = Math.min(MIN, most), whole = largest(most, isWhole);
  const k = whole >= enough ? whole : Math.max(whole, largest(enough, isCropped));
  svg.style.display = k ? '' : 'none';
  svg.style.left = `${at(k).toFixed(2)}px`;
  svg.style.width = svg.style.height = `${(200 * k).toFixed(2)}px`;
}

function render(params: HuntParams, nav: Nav): HTMLElement {
  const real = 'day' in params ? params : null;
  let st: HuntState, mem: Store;
  if (real) st = start(real.day, (mem = savedStore()));
  else ({ state: st, store: mem } = huntSample((params as { sample: HuntSample }).sample));

  const result = () => ({ ...foundParams(st, mem), ...(real ? {} : { artDay: SAMPLE_ART_DAY }) });
  if (st.solved) {
    const p = result(), name = foundName(p);
    queueMicrotask(() => { document.documentElement.dataset.screen = name; });
    return sundayFound(name).render(p, nav);
  }
  sundayTheme();

  const lines = [h('span'), h('span')], notes = [h('span'), h('span')];
  const top = h('header', { class: 'play-top' },
    h('h1', { class: 'play-title', tabindex: -1, 'data-focus': true }, ...lines),
    h('p', { class: 'play-note' }, ...notes));
  const { el: live, say } = liveRegion();

  const squares = Array.from({ length: SIZE * SIZE }, (_, at) =>
    h('button', { type: 'button', tabindex: -1, onclick: () => { grid.rove(at); pressSquare(at); } }));
  const board = h('div', { class: 'hunt-board', role: 'group', 'aria-label': `Board, ${SIZE} by ${SIZE}` }, ...squares);
  const grid = arrowGrid(board, squares, SIZE);
  const slots = [...st.puzzle.pieces].map((t, slot) =>
    h('button', { type: 'button', class: 'slot', onclick: () => pressTray(slot) }, pieceMark(t)));

  // Never `disabled`: it stays reachable, and says why it does nothing yet.
  const count = inWords(st.puzzle.pieces.length);
  const why = h('span', { class: 'visually-hidden', id: 'check-why' });
  const check = button('Check', 'main', () => {
    if (!canCheck(st)) return say(`Place all ${count} first.`);
    act(checkHunt(st, mem), 'Nothing has changed since the last check.');
  });
  check.setAttribute('aria-describedby', 'check-why');

  const frame = h('div', { class: 'frame play hunt side' },
    top, board,
    h('div', { class: 'tray', role: 'group', 'aria-label': 'Pieces to place', style: `--slots: ${slots.length}` }, ...slots),
    live, why,
    buttonRow(
      button('Poster', 'second', () => {
        const to = !real ? { name: 'sunday-poster', params: { sample: 'sunday-poster' } }
          : real.home ? homeRoute() : { name: 'sunday-poster', params: { day: real.day } };
        nav.go(to.name, to.params);
      }),
      check));

  let mark: Mark, figureEl: SVGSVGElement;
  const fit = () => fitFigure(top, [...lines, ...notes], figureEl, mark);

  function paint() {
    huntHeadline(st).forEach((t, i) => { lines[i]!.textContent = t; });
    const n = huntNote(st);
    notes.forEach((el, i) => { el.textContent = n[i] ?? ''; });
    const kind = st.event.kind;

    mark = figure(st);
    figureEl?.remove();
    figureEl = bigMark(mark);
    figureEl.classList.add('figure-' + kind);
    top.append(figureEl);

    cells(st).forEach((c, at) => {
      const b = squares[at]!, light = (Math.floor(at / SIZE) + at) % 2 === 0;
      const look = c.kind === 'closed' ? 'closed'
        : c.kind === 'number' ? 'open' + (c.red ? ' is-red' : c.last ? ' is-new' : '')
        : c.woken ? 'woken' : 'placed' + (c.last && kind === 'placed' ? ' is-selected' : '');
      b.className = `sq cell ${light ? 'cell-light' : 'cell-dark'} ${look}`;
      b.setAttribute('aria-label', `${place(at)}, ${describe(c)}`);
      b.replaceChildren(...(c.kind === 'closed' ? [] : [squareMark(c.kind === 'number' ? { number: c.n } : { piece: c.piece })]));
    });

    tray(st).forEach(({ piece, state }, slot) => {
      const b = slots[slot]!, gone = state === 'placed' || state === 'woken';
      b.className = 'slot slot-' + state;
      b.setAttribute('aria-label', `${NAMES[piece]}, ${TRAY_STATE[state]}`);
      b.setAttribute('aria-pressed', String(state === 'picked'));
      if (gone) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
    });

    const ready = canCheck(st);
    if (ready) check.removeAttribute('aria-disabled'); else check.setAttribute('aria-disabled', 'true');
    why.textContent = ready ? '' : `Works once all ${count} are placed.`;

    if (frame.isConnected) {
      document.documentElement.dataset.screen = SCREEN[kind];
      fit();
    }
  }

  const sentence = () => {
    const [a, b] = huntHeadline(st);
    const red = st.red.map(place);
    return `${a} ${b}. ${huntNote(st).join(' ')}${red.length ? ' ' + red.join('; ') + '.' : ''}`;
  };

  const showResult = () => { const p = result(); nav.replace(foundName(p), p); };

  // Everything goes through here. The returned state is always the latest, even when nothing was done.
  function act({ state, outcome }: HuntResult, quiet = '') {
    const before = st;
    st = state;
    if (st.solved) return showResult();
    paint();
    if (outcome === 'none' && state === before) { if (quiet) say(quiet); return; }
    if (outcome === 'put-down') return say(`${NAMES[before.puzzle.pieces[before.picked!]!]} put down.`);
    // Waking a piece whose kind was all placed takes a misplaced one off the board. The woken one uses its place in the
    // tray, so nothing returns there.
    const moved = outcome === 'woke' && before.placed.find((x) => !st.placed.some((y) => y.at === x.at));
    const inTray = moved && tray(st)[moved.slot]!.state === 'free';
    say(sentence() + (!moved ? '' : inTray ? ' The one you had placed goes back.' : ' It was not where you had placed it.'));
  }

  function pressSquare(at: number) {
    const c = cells(st)[at]!;
    act(tapSquare(st, at, mem), c.kind === 'closed' ? '' : c.kind === 'number' ? 'Already open.'
      : c.woken ? 'Woken pieces stay where they are.' : 'There is a piece here.');
  }
  function pressTray(slot: number) {
    act(tapTray(st, slot, mem), 'Already on the board.');
  }

  // Another tab may have played on, or solved it. Samples never look at saved data.
  if (real) {
    const recheck = () => {
      if (!frame.isConnected || document.visibilityState === 'hidden') return;
      const now = catchUp(st, mem);
      if (now !== st) act({ state: now, outcome: 'none' });
    };
    window.addEventListener('storage', recheck);
    document.addEventListener('visibilitychange', recheck);
    frame.addEventListener('leave', () => {
      window.removeEventListener('storage', recheck);
      document.removeEventListener('visibilitychange', recheck);
    });
  }

  paint();
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(fit).observe(top);
  // The router names the screen after this returns; put the right name back for a restored or sample state.
  queueMicrotask(() => { if (frame.isConnected) document.documentElement.dataset.screen = SCREEN[st.event.kind]; });
  return ignoreRepeats(ignoreRepeatTap(frame));
}

export const sundayHunt = (name: HuntSample): Screen<HuntParams> => ({
  sample: () => ({ sample: name }),
  title: (p) => ('day' in p ? dateLine(p.day) : 'Sunday special'),
  render,
});
