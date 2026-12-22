// Daily result: "Second try". The mating piece large, the fallen king at its foot, the note and the streak.
import { SHAPES } from '../../kit/src/poster.js';
import { puzzleOf, type DailyPuzzle } from '../game/daily';
import { resultHeadline, SAMPLE_SOLVED, solvedNote, streakNote, type SolvedParams } from '../game/puzzle';
import { applyTheme } from '../ui/theme';
import { headline, HEADLINE_TOP } from '../ui/poster';
import { button, buttonRow } from '../ui/controls';
import { h, s } from '../ui/dom';
import type { Screen } from '../router';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const dayMonth = (day: number) => { const d = new Date(day * 864e5); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };

const path = (t: string, fill: string, tf: string) =>
  s('path', { d: SHAPES[t as keyof typeof SHAPES], fill, 'fill-rule': t === 'b' || t === 'n' ? 'evenodd' : 'nonzero', transform: tf });

// Poster coordinates, as daily-solved.png at 390 x 844: the headline block starts at y 446 (low layout),
// the date row ends at y 52, and the piece stands on y 432.
const HEAD = HEADLINE_TOP.low; // 446
const HEAD_H = 218; // to the bottom of the 664 frame
const ROW = 52;
const GAP = 8; // between the date row and the art, when the art keeps fully below it

// Each piece: its transform, its top, and the span (x0 to x1) of whatever rises above the date row's bottom.
// The rook is a little smaller, so its battlements stay clear of the date row.
const PIECES: Record<string, { tf: string; top: number; rise: [number, number] | null }> = {
  n: { tf: 'translate(-15 12) scale(2.1)', top: 16.2, rise: [190.6, 241.8] },
  q: { tf: 'translate(-15 12) scale(2.1)', top: 16.2, rise: [169.8, 220.2] },
  b: { tf: 'translate(-15 12) scale(2.1)', top: 20.4, rise: [170, 221] },
  p: { tf: 'translate(-15 12) scale(2.1)', top: 24.6, rise: [131, 259] },
  k: { tf: 'translate(-15 12) scale(2.1)', top: 12, rise: [138, 252] },
  r: { tf: 'translate(-5 32) scale(2)', top: 60, rise: null },
};

// The piece large in stripe 1, with the king lying at its foot in the front-piece colour, base to the left.
function art(piece: string, inks: readonly string[]): SVGElement {
  const g = s('g', { 'aria-hidden': 'true', class: 'solved-pieces' });
  g.append(path(piece, inks[1]!, PIECES[piece]!.tf));
  const k = 0.69; // king length 200 x 0.69 = 138, lying on x 244 to 382, y 330 to 424
  g.append(path('k', inks[0]!, `translate(${244 + 200 * k} ${330 - 32 * k}) scale(${k}) rotate(90)`));
  return g;
}

// Fits the poster to its box. The headline keeps its measured size (scaled only with the column, as every poster)
// and sits at the bottom. The art scales evenly into the space above it, never cropped. Only the top of the piece
// may rise into the date row, and only while it stays clear of both words, as at 390 x 844.
function fit(svg: SVGSVGElement, pieces: SVGGElement, head: SVGGElement, row: HTMLElement, piece: string) {
  const box = svg.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const u = box.width / 390; // px per poster unit
  const H = box.height / u;
  const yH = H - HEAD_H; // top of the headline block
  const D = Math.max(ROW, row.getBoundingClientRect().bottom - box.top) / u; // bottom of the date row
  const P = PIECES[piece]!;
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
  pieces.setAttribute('transform', `translate(195 ${yH.toFixed(2)}) scale(${a.toFixed(4)}) translate(-195 ${-HEAD})`);
  // The headline's left edge stays 18 px from the screen edge, whatever the column width.
  head.setAttribute('transform', `translate(${(18 / u - 18).toFixed(2)} ${yH.toFixed(2)})`);
}

export const dailySolved: Screen<SolvedParams> = {
  sample: () => SAMPLE_SOLVED,
  title: (p) => resultHeadline(p.tries).join(' '),
  render(p, nav) {
    const puzzle = puzzleOf(p.day) as DailyPuzzle;
    const P = puzzle.style.palette;
    applyTheme(P);
    const lines = resultHeadline(p.tries);
    const date = dayMonth(p.day);
    const piece = p.matePiece in PIECES ? p.matePiece : 'q';

    const svg = s('svg', { viewBox: `0 0 390 ${HEAD + HEAD_H}`, class: 'solved-art', role: 'img', 'aria-label': lines.join(' '), preserveAspectRatio: 'xMidYMax meet' }) as SVGSVGElement;
    const pieces = art(piece, P.inks) as SVGGElement;
    const head = headline(lines, HEAD, P.ink) as SVGGElement;
    svg.append(pieces, head);
    const row = h('p', { class: 'date-row' }, h('span', {}, 'Daily'), h('span', {}, date));
    const refit = () => fit(svg, pieces, head, row, piece);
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

    const note = [solvedNote(p.firstPiece, p.firstTo, p.matePiece), streakNote(p.streak)].filter(Boolean);
    return h('div', { class: 'frame solved' },
      row,
      h('h1', { class: 'solved-title', tabindex: -1, 'data-focus': true }, svg),
      h('p', { class: 'result-note' }, ...note.flatMap((t, i) => (i ? [h('br'), t] : [t]))),
      buttonRow(button('Your posters', 'second', () => nav.go('wall')), share));
  },
};
