// Result posters, shared by all modes: the art, a low headline, a note and the buttons.
import { drawShape, headBeside, headline, placeHeadline, roomBeside, sideMargin, tileScale, tilesBeside, UNDER_ROW } from './poster';
import { onResize, sideways } from './sideways';
import { drawArt, GROUND, HEAD, mateArt, type ArtBox, type ResultArt } from './result-art';
import { TILES_H } from './art';
import { button, buttonRow } from './controls';
import { shareButton } from './share-button';
import { h, s } from './dom';
import { dayMonth } from '../game/daily';
import type { ShareCard } from '../game/share';
import { monthOf } from '../game/wall';
import type { Nav } from '../router';

// A dare's sender names himself, so his name is kept apart: it stays text, cannot turn the words around it (as some
// scripts would), and is cut short with "…" where the row has no room for all of it.
export function named(text: string, name = ''): (string | Node)[] {
  const at = name ? text.indexOf(name) : -1;
  return at < 0 ? [text] : [text.slice(0, at), h('bdi', {}, name), text.slice(at + name.length)].filter((part) => part !== '');
}

// The line at the very top of results, dares and the Sunday rules.
export function dateRow(left: string, right = '', name = ''): HTMLElement {
  const words = h('span', {}, ...named(left, name)), row = h('p', { class: 'date-row' }, words, h('span', {}, right));
  const bdi = words.querySelector('bdi');
  if (bdi && typeof ResizeObserver !== 'undefined') new ResizeObserver(() => fitName(row, words, bdi, name)).observe(row);
  return row;
}

// A name too long for the row: first the row goes from 17 to 16 px, then the name loses its end. (The browser's own "…"
// would leave a gap before the next word.) Screen readers still get all of it.
function fitName(row: HTMLElement, words: HTMLElement, bdi: HTMLElement, name: string) {
  const over = () => words.scrollWidth > words.clientWidth;
  row.classList.remove('is-small');
  bdi.replaceChildren(name);
  if (!over()) return;
  row.classList.add('is-small');
  if (!over()) return;
  const seen = h('span', { 'aria-hidden': 'true' });
  bdi.replaceChildren(seen, h('span', { class: 'visually-hidden' }, name));
  for (let n = [...name].length - 1; n > 0; n--) {
    seen.textContent = [...name].slice(0, n).join('').trimEnd() + '…';
    if (!over()) return;
  }
}

// Poster coordinates, as the pictures at 390 x 844: the headline block starts at y 446 (low layout),
// the date row ends at y 52.
const HEAD_H = 218; // to the bottom of the 664 frame
const ROW = 52;
const GAP = 8; // between the date row and the art, when the art keeps fully below it

// Fits the poster to its box. The headline keeps its measured size (scaled only with the column, as every poster)
// and sits at the bottom. The art scales evenly into the space above it, never cropped. Only the part named in
// `rise` may go up into the date row, and only while it stays clear of both words, as at 390 x 844.
function fit(svg: SVGSVGElement, art: SVGGElement, head: SVGGElement, row: HTMLElement, P: ArtBox) {
  const box = svg.getBoundingClientRect();
  if (!box.width || !box.height) return;
  if (sideways(svg)) return fitSideways(svg, art, head, box, P);
  const u = box.width / 390; // px per poster unit
  const H = box.height / u;
  const yH = H - HEAD_H; // top of the headline block
  const ground = yH - (HEAD - GROUND); // the line the art stands on, always as far above the headline
  const wide = (390 * u - 36) / (354 * u); // the margins stay 18 px, as the headline's
  const D = Math.max(ROW, row.getBoundingClientRect().bottom - box.top) / u; // bottom of the date row
  // Scale that fits the art from poster y `top` down to the ground into the space below `from`.
  const placed = (top: number, from: number) => Math.min(Math.max(1, wide), Math.max(0.05, (ground - from) / (GROUND - top)));
  let a = placed(ROW, D);
  let rises = !!P.rise;
  if (P.rise) {
    // Where the rising part would be, in px from the svg's top left, and is it clear of the words?
    const x0 = (195 + (P.rise[0] - 195) * a) * u, x1 = (195 + (P.rise[1] - 195) * a) * u;
    const y0 = (ground - (GROUND - P.top) * a) * u, y1 = (ground - (GROUND - ROW) * a) * u;
    for (const w of row.children) {
      const r = w.getBoundingClientRect();
      const L = r.left - box.left - 8, R = r.right - box.left + 8, T = r.top - box.top - 4, B = r.bottom - box.top + 6;
      if (x1 > L && x0 < R && y1 > T && y0 < B) rises = false;
    }
  }
  if (!rises) a = placed(P.top, D + (P.tiles === TILES_H ? UNDER_ROW / u : GAP)); // Sundays as tiled posters
  a = P.tiles ? tileScale(a, u) : Math.min(a, wide);
  svg.setAttribute('viewBox', `0 0 390 ${H.toFixed(2)}`);
  art.setAttribute('transform', `translate(195 ${ground.toFixed(2)}) scale(${a.toFixed(4)}) translate(-195 ${-GROUND})`);
  placeHeadline(head, u, yH);
}

// Held sideways: beside the words, whole, on the foot of the window and in the middle of its room. The scale is the one
// that fits the largest of them, so the fallen king, say, is as large on every result.
const TALLEST = 420, WIDEST = 328; // poster units: the king, and the knight
function fitSideways(svg: SVGSVGElement, art: SVGGElement, head: SVGGElement, box: DOMRect, P: ArtBox) {
  svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
  headBeside(svg, box, head);
  if (P.tiles) return art.setAttribute('transform', tilesBeside(svg, box, GROUND, P.tiles).tf);
  const { x, y, width, height } = art.getBBox(); // without its own transform
  const room = roomBeside(svg, box), margin = sideMargin(svg);
  const k = Math.min((box.height - 11) / TALLEST, (room - margin) / Math.max(WIDEST, width)); // one size for every result; a draw of
  // two fallen kings, 354 wide, is made smaller where the room is too narrow for it, rather than running under the words
  art.setAttribute('transform', `translate(${(margin + (room - margin - width * k) / 2 - x * k).toFixed(2)} ${(box.height - (y + height) * k).toFixed(2)}) scale(${k.toFixed(4)})`);
}

// Every note stays on two lines where it can, so the headline stands at the same height on every result. Where its own
// lines would make three, they run on as one text; where that is still too long, it goes from 19 to 16 px.
// smallFirst (the Daily's results): its own lines go to 16 px first, so they keep their breaks, and run on only if
// they still make three.
function fitNote(note: HTMLElement, smallFirst = false) {
  note.classList.remove('is-flowing', 'is-small');
  if (sideways(note)) return;
  const long = () => { const { lineHeight, paddingTop } = getComputedStyle(note); return note.clientHeight - parseFloat(paddingTop) > 2.5 * parseFloat(lineHeight); };
  const [first, then] = smallFirst ? ['is-small', 'is-flowing'] : ['is-flowing', 'is-small'];
  if (long()) note.classList.add(first);
  if (long()) note.classList.add(then);
}

export interface Picture { art: SVGElement; box: ArtBox } // a <g> in poster coordinates, from box.top down to HEAD
export const picture = ({ shapes, box }: ResultArt): Picture => ({ art: s('g', { 'aria-hidden': 'true', class: 'solved-pieces' }, ...shapes.map(drawShape)), box });
// The mating piece and the fallen king are marked for Land, which grows them from the board (ui/to-result.ts).
export function matePicture(piece: string, fill: string, king: string): Picture {
  const p = picture(mateArt(piece, fill, king)), [win, fallen] = p.art.children;
  win?.setAttribute('data-land', 'win'); fallen?.setAttribute('data-land', 'king');
  return p;
}
export const drawPicture = (yours: string, theirs: string, moves: number) => picture(drawArt(yours, theirs, moves));

// Each result's note and art fit, for Land, which measures the screen in the same task as it is put up.
const fits = new WeakMap<Element, () => void>();
export function fitResultNow(root: ParentNode) {
  const note = root.querySelector('.result-note'), art = root.querySelector('.solved-art');
  if (note) fits.get(note)?.();
  if (art) fits.get(art)?.();
}

export interface ResultOpts {
  row: HTMLElement; // a dateRow
  lines: [string, string];
  ink: string;
  picture: Picture | SVGElement; // art to go above the headline, or a poster that has its own and fits itself
  note: (string | Node)[][]; // one entry per line
  actions: HTMLElement;
  smallFirst?: boolean; // the note goes to 16 px before its lines run on (fitNote)
}

// The frame of every result: the row, the poster with a low headline, the note and the buttons.
export function resultFrame({ row, lines, ink, picture: p, note, actions, smallFirst }: ResultOpts): HTMLElement {
  let svg: SVGElement, held = ''; // for the layout held sideways, see heldAs
  if ('art' in p) {
    svg = s('svg', { viewBox: `0 0 390 ${HEAD + HEAD_H}`, class: 'solved-art', role: 'img', 'aria-label': lines.join(' '), preserveAspectRatio: 'xMidYMax meet' });
    const head = headline(lines, HEAD, ink) as SVGGElement;
    svg.append(p.art, head);
    if (p.box.tiles === TILES_H) held = ' tiled';
    const fitArt = () => fit(svg as SVGSVGElement, p.art as SVGGElement, head, row, p.box);
    onResize(svg, fitArt);
    fits.set(svg, fitArt);
  } else {
    svg = p;
    held = svg.classList.contains('tiled') ? ' tiled' : '';
    svg.setAttribute('class', 'solved-art');
  }
  const words = h('p', { class: 'result-note' }, ...note.flatMap((line, i) => (i ? [' ', h('br'), ...line] : line)));
  const measure = () => fitNote(words, smallFirst);
  fits.set(words, measure);
  queueMicrotask(measure); // before the art is fitted to what the note leaves
  window.addEventListener('resize', measure); // it comes before anything is drawn or fitted again
  const frame = h('div', { class: 'frame solved side' + held },
    row,
    h('h1', { class: 'solved-title', tabindex: -1, 'data-focus': true }, svg),
    words,
    actions);
  frame.addEventListener('leave', () => window.removeEventListener('resize', measure));
  return frame;
}

export interface DayResultOpts extends Picture {
  label: string; // the left of the date row
  day: number;
  lines: [string, string];
  ink: string;
  note: (string | Node)[][]; // one entry per line
  card: ShareCard; // what Share sends
  smallFirst?: boolean; // see ResultOpts
}

// The result of a day, a Daily or a Sunday.
export function resultPoster({ label, day, lines, ink, art, box, note, card, smallFirst }: DayResultOpts, nav: Nav): HTMLElement {
  const share = shareButton(card);
  const frame = resultFrame({
    row: dateRow(label, dayMonth(day)), lines, ink, picture: { art, box }, note, smallFirst,
    actions: buttonRow(button('Your posters', 'second', () => nav.go('wall', { month: monthOf(day) })), share.el),
  });
  share.prepare(frame);
  return frame;
}
