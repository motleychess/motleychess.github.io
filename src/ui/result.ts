// Result posters, shared by all modes: the art, a low headline, a note and the buttons.
import { drawPiece, headBeside, headline, HEADLINE_TOP, placeHeadline, roomBeside, sideMargin, tileScale, tilesBeside } from './poster';
import { onResize, sideways } from './sideways';
import { button, buttonRow } from './controls';
import { shareButton } from './share-button';
import { h, s } from './dom';
import { dayMonth } from '../game/daily';
import { drawLook } from '../game/game';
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
export const HEAD = HEADLINE_TOP.low; // 446
const HEAD_H = 218; // to the bottom of the 664 frame
const ROW = 52;
const GAP = 8; // between the date row and the art, when the art keeps fully below it

// The top of the art, and the span (x0 to x1) of whatever rises above the date row's bottom.
// tiles: it runs from side to side.
export interface ArtBox { top: number; rise: [number, number] | null; tiles?: true }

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
  a = P.tiles ? tileScale(a, u) : Math.min(a, (390 * u - 36) / (354 * u)); // on a narrow phone the margins stay 18 px, as the headline's
  svg.setAttribute('viewBox', `0 0 390 ${H.toFixed(2)}`);
  art.setAttribute('transform', `translate(195 ${yH.toFixed(2)}) scale(${a.toFixed(4)}) translate(-195 ${-HEAD})`);
  placeHeadline(head, u, yH);
}

// Held sideways: beside the words, whole, on the foot of the window and in the middle of its room.
function fitSideways(svg: SVGSVGElement, art: SVGGElement, head: SVGGElement, box: DOMRect, P: ArtBox) {
  svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
  headBeside(svg, box, head);
  if (P.tiles) return art.setAttribute('transform', tilesBeside(svg, box, 432).tf);
  const { x, y, width, height } = art.getBBox(); // without its own transform
  const room = roomBeside(svg, box, false), margin = sideMargin(svg);
  const k = Math.min((box.height - 11) / height, (room - margin) / width);
  art.setAttribute('transform', `translate(${(box.width - margin - (room - margin + width * k) / 2 - x * k).toFixed(2)} ${(box.height - (y + height) * k).toFixed(2)}) scale(${k.toFixed(4)})`);
}

// The mating piece, large, with the king of the other side lying at its foot, base to the left.
// The piece stands on y 432 of the poster, above the headline.
// Each piece: its transform, its top, and the span (x0 to x1) of whatever rises above the date row's bottom.
const LARGE = 'translate(-15 12) scale(2.1)';
const PIECES: Record<string, ArtBox & { tf: string }> = {
  n: { tf: LARGE, top: 16.2, rise: [190.6, 241.8] },
  q: { tf: LARGE, top: 12, rise: [165.6, 224.4] },
  b: { tf: LARGE, top: 20.4, rise: [170, 221] },
  p: { tf: 'translate(3.2 48.4) scale(1.918)', top: 60, rise: null }, // its wide head would touch a long date
  k: { tf: LARGE, top: 12, rise: [138, 252] },
  // A little smaller too, so its battlements stay clear of the date row.
  r: { tf: 'translate(-5 32) scale(2)', top: 60, rise: null },
};

// A fallen king, his base to the left. x and y: the top left corner of his base; k: his size. He is 200 k long and
// 136 k wide. turned: his base to the right instead, and x and y its bottom right corner.
export const fallenKing = (fill: string, x: number, y: number, k: number, turned = false) =>
  drawPiece('k', fill, turned ? `translate(${x - 200 * k} ${y + 32 * k}) scale(${k}) rotate(-90)` : `translate(${x + 200 * k} ${y - 32 * k}) scale(${k}) rotate(90)`);

export interface Picture { art: SVGElement; box: ArtBox } // a <g> in poster coordinates, from box.top down to HEAD
export const picture = (box: ArtBox, ...shapes: SVGElement[]): Picture => ({ art: s('g', { 'aria-hidden': 'true', class: 'solved-pieces' }, ...shapes), box });

export function matePicture(piece: string, fill: string, king: string): Picture {
  const p = PIECES[piece] ?? PIECES.q!;
  return picture(p, drawPiece(piece in PIECES ? piece : 'q', fill, p.tf), fallenKing(king, 234, 338.2, 0.69));
}

// A draw: two kings of the same size, in one of three pictures (drawLook). For the colours see drawColours.
export function drawPicture(yours: string, theirs: string, moves: number): Picture {
  const block = (d: string, fill: string) => s('path', { d, fill });
  const look = drawLook(moves), box: ArtBox = { top: 60, rise: null, tiles: true };
  // Both have fallen.
  if (look === 0) return picture({ top: 60, rise: null }, fallenKing(yours, 18, 60, 1.34), fallenKing(theirs, 372, 432, 1.34, true));
  // Two tiles. The first reaches a little way under the second, starting 1 unit in from the corners, and where a foot
  // stands on a tile's edge, the tile leaves that edge to the foot: so no colour shows through as a thin line.
  if (look === 1) return picture(box, // side by side, one king upside down
    block('M0 60H195V61H203V431H195V432H184.9V428H10.1V432H0z', theirs), block('M195 60H205.1V64H379.9V60H390V432H195z', yours),
    drawPiece('k', yours, 'translate(-32.5 172) scale(1.3)'), drawPiece('k', theirs, 'translate(422.5 320) scale(1.3) rotate(180)'));
  return picture(box, // one above the other, both fallen, with 18 on three sides
    block('M0 60H390V246H389V254H1V246H0z', theirs), block('M0 246H390V432H0z', yours),
    fallenKing(yours, 18, 78, 150 / 136), fallenKing(theirs, 372, 414, 150 / 136, true));
}

export interface ResultOpts {
  row: HTMLElement; // a dateRow
  lines: [string, string];
  ink: string;
  picture: Picture | SVGElement; // art to go above the headline, or a poster that has its own and fits itself
  note: (string | Node)[][]; // one entry per line
  actions: HTMLElement;
}

// The frame of every result: the row, the poster with a low headline, the note and the buttons.
export function resultFrame({ row, lines, ink, picture: p, note, actions }: ResultOpts): HTMLElement {
  let svg: SVGElement, held = ''; // for the layout held sideways: flip puts the art on the left
  if ('art' in p) {
    svg = s('svg', { viewBox: `0 0 390 ${HEAD + HEAD_H}`, class: 'solved-art', role: 'img', 'aria-label': lines.join(' '), preserveAspectRatio: 'xMidYMax meet' });
    const head = headline(lines, HEAD, ink) as SVGGElement;
    svg.append(p.art, head);
    onResize(svg, () => fit(svg as SVGSVGElement, p.art as SVGGElement, head, row, p.box));
  } else {
    svg = p;
    if (svg.classList.contains('flip')) held = ' flip';
    svg.setAttribute('class', 'solved-art');
  }
  return h('div', { class: 'frame solved side' + held },
    row,
    h('h1', { class: 'solved-title', tabindex: -1, 'data-focus': true }, svg),
    h('p', { class: 'result-note' }, ...note.flatMap((line, i) => (i ? [h('br'), ...line] : line))),
    actions);
}

export interface DayResultOpts extends Picture {
  label: string; // the left of the date row
  day: number;
  lines: [string, string];
  ink: string;
  note: string[]; // one string per line
  card: ShareCard; // what Share sends
}

// The result of a day, a Daily or a Sunday.
export function resultPoster({ label, day, lines, ink, art, box, note, card }: DayResultOpts, nav: Nav): HTMLElement {
  const share = shareButton(card);
  const frame = resultFrame({
    row: dateRow(label, dayMonth(day)), lines, ink, picture: { art, box }, note: note.map((t) => [t]),
    actions: buttonRow(button('Your posters', 'second', () => nav.go('wall', { month: monthOf(day) })), share.el),
  });
  share.prepare(frame);
  return frame;
}
