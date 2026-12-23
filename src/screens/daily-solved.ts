// Daily result: "Second try". The mating piece large, the fallen king at its foot, the note and the streak.
import { SHAPES } from '../../kit/src/poster.js';
import { puzzleOf, type DailyPuzzle } from '../game/daily';
import { resultHeadline, SAMPLE_SOLVED, solvedNote, streakNote, type SolvedParams } from '../game/puzzle';
import { dailyCard } from '../game/share';
import { applyTheme } from '../ui/theme';
import { resultPoster } from '../ui/result';
import { ignoreRepeatTap } from '../ui/taps';
import { s } from '../ui/dom';
import type { Screen } from '../router';

const path = (t: string, fill: string, tf: string) =>
  s('path', { d: SHAPES[t as keyof typeof SHAPES], fill, 'fill-rule': t === 'b' || t === 'n' ? 'evenodd' : 'nonzero', transform: tf });

// The piece stands on y 432 of the poster, above the headline.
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

export const dailySolved: Screen<SolvedParams> = {
  sample: () => SAMPLE_SOLVED,
  title: (p) => resultHeadline(p.tries).join(' '),
  render(p, nav) {
    const P = (puzzleOf(p.day) as DailyPuzzle).style.palette;
    applyTheme(P);
    const piece = p.matePiece in PIECES ? p.matePiece : 'q';
    return ignoreRepeatTap(resultPoster({
      label: 'Daily', day: p.day, lines: resultHeadline(p.tries), ink: P.ink,
      art: art(piece, P.inks), box: PIECES[piece]!,
      note: [solvedNote(p.firstPiece, p.firstTo, p.matePiece), streakNote(p.streak)].filter(Boolean),
      card: dailyCard(p, location.href),
    }, nav));
  },
};
