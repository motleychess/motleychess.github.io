// The result poster, shared by the Daily and the Sunday special: the art, a low headline, a note and two buttons.
import { headline, HEADLINE_TOP, placeHeadline } from './poster';
import { button, buttonRow } from './controls';
import { h, s } from './dom';
import type { Nav } from '../router';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const dayMonth = (day: number) => { const d = new Date(day * 864e5); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };

// The line at the very top of results and the Sunday rules.
export const dateRow = (left: string, right = '') => h('p', { class: 'date-row' }, h('span', {}, left), h('span', {}, right));

// Poster coordinates, as the pictures at 390 x 844: the headline block starts at y 446 (low layout),
// the date row ends at y 52.
export const HEAD = HEADLINE_TOP.low; // 446
const HEAD_H = 218; // to the bottom of the 664 frame
const ROW = 52;
const GAP = 8; // between the date row and the art, when the art keeps fully below it

// The top of the art, and the span (x0 to x1) of whatever rises above the date row's bottom.
export interface ArtBox { top: number; rise: [number, number] | null }

// Fits the poster to its box. The headline keeps its measured size (scaled only with the column, as every poster)
// and sits at the bottom. The art scales evenly into the space above it, never cropped. Only the part named in
// `rise` may go up into the date row, and only while it stays clear of both words, as at 390 x 844.
function fit(svg: SVGSVGElement, art: SVGGElement, head: SVGGElement, row: HTMLElement, P: ArtBox) {
  const box = svg.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const u = box.width / 390; // px per poster unit
  const H = box.height / u;
  const yH = H - HEAD_H; // top of the headline block
  const D = Math.max(ROW, row.getBoundingClientRect().bottom - box.top) / u; // bottom of the date row
  // Scale that fits the art from poster y `top` down to 446 into the space from `from` to the headline.
  const placed = (top: number, from: number) => Math.min(1, Math.max(0.05, (yH - from) / (HEAD - top)));
  let a = placed(ROW, D);
  let rises = !!P.rise;
  if (P.rise) {
    // Where the rising part would be, in px from the svg's top left, and is it clear of the words?
    const x0 = (195 + (P.rise[0] - 195) * a) * u, x1 = (195 + (P.rise[1] - 195) * a) * u;
    const y0 = (yH - (HEAD - P.top) * a) * u, y1 = (yH - (HEAD - ROW) * a) * u;
    for (const w of row.children) {
      const r = w.getBoundingClientRect();
      const L = r.left - box.left - 8, R = r.right - box.left + 8, T = r.top - box.top - 4, B = r.bottom - box.top + 6;
      if (x1 > L && x0 < R && y1 > T && y0 < B) rises = false;
    }
  }
  if (!rises) a = placed(P.top, D + GAP);
  svg.setAttribute('viewBox', `0 0 390 ${H.toFixed(2)}`);
  art.setAttribute('transform', `translate(195 ${yH.toFixed(2)}) scale(${a.toFixed(4)}) translate(-195 ${-HEAD})`);
  placeHeadline(head, u, yH);
}

export interface ResultOpts {
  label: string; // the left of the date row
  day: number;
  lines: [string, string];
  ink: string;
  art: SVGElement; // a <g> in poster coordinates, from box.top down to HEAD
  box: ArtBox;
  note: string[]; // one string per line
}

export function resultPoster({ label, day, lines, ink, art, box, note }: ResultOpts, nav: Nav): HTMLElement {
  const date = dayMonth(day);
  const svg = s('svg', { viewBox: `0 0 390 ${HEAD + HEAD_H}`, class: 'solved-art', role: 'img', 'aria-label': lines.join(' '), preserveAspectRatio: 'xMidYMax meet' }) as SVGSVGElement;
  const head = headline(lines, HEAD, ink) as SVGGElement;
  svg.append(art, head);
  const row = dateRow(label, date);
  const refit = () => fit(svg, art as SVGGElement, head, row, box);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(refit).observe(svg);

  const share = button('Share', 'main', async () => {
    const url = location.origin + location.pathname;
    const text = `Motley Chess, ${date}: ${lines.join(' ')}.`;
    if (typeof navigator.share === 'function') {
      try { await navigator.share({ title: 'Motley Chess', text, url }); } catch { /* closed by the player */ }
      return;
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      share.textContent = 'Copied';
    } catch {
      share.textContent = 'Could not copy';
    }
    setTimeout(() => { share.textContent = 'Share'; }, 2500);
  });

  return h('div', { class: 'frame solved' },
    row,
    h('h1', { class: 'solved-title', tabindex: -1, 'data-focus': true }, svg),
    h('p', { class: 'result-note' }, ...note.flatMap((t, i) => (i ? [h('br'), t] : [t]))),
    buttonRow(button('Your posters', 'second', () => nav.go('wall')), share));
}
