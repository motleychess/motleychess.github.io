// What a shared poster and its message say. Pure; the drawing is done elsewhere.
import { headline } from '../../kit/src/poster.js';
import { dayMonth, puzzleOf, samplePuzzle, type DailyPuzzle, type Piece, type Style } from './daily';
import { foundHeadline, type FoundParams } from './hunt';
import type { Palette } from './palettes';
import { resultHeadline, type SolvedParams } from './puzzle';
import type { EndView } from './run';

export type ShareArt =
  | { kind: 'daily'; piece: Piece; n: number; style: Style }
  | { kind: 'sunday'; pieces: string; artDay: number } // sundayArt({ pieces }, artDay, true), in Black
  | { kind: 'run'; palette: Palette } & Pick<EndView, 'art' | 'draw'>; // as run-end: matePicture(piece, fill, king) or drawPicture(...draw)

export interface ShareCard {
  lines: [string, string]; // the headline; always in kit/data/headlines.json
  art: ShareArt;
  foot: { left: string; right: string; below: string }; // two lines of small type: left and right, then below
  text: string; // the message, without the address
  url: string; // the full address
  file: string; // a name for the saved image
}

// Where the site runs, without query, hash or index.html: https://motleychess.github.io/
export function siteUrl(href: string): string {
  const u = new URL(href);
  return u.origin + u.pathname.replace(/\/index\.html$/, '/');
}

// As printed on the image: "motleychess.github.io"
export const siteAddress = (href: string): string => siteUrl(href).replace(/^\w+:\/\//, '').replace(/\/+$/, '');

// result: the result screen's headline, which the message repeats.
function card(day: number, href: string, result: string, lines: [string, string], art: ShareArt, left: string): ShareCard {
  const date = dayMonth(day);
  return {
    lines, art,
    foot: { left, right: date, below: `Motley Chess, ${siteAddress(href)}` },
    text: `Motley Chess, ${date}: ${result}.`,
    url: siteUrl(href),
    file: `motley-chess-${date.toLowerCase().replace(' ', '-')}.png`,
  };
}

// That day's Beat my deal, once won: the best count and the dare link for it (beat.ts dareMessage), which Share sends too.
export interface WonDeal { moves: number; url: string; today: boolean }

// href: location.href. won: that day's Beat deal, if won; then the message dares the friend to beat it.
export function dailyCard(p: SolvedParams, href: string, won?: WonDeal): ShareCard {
  const { piece, n, style } = (p.sample ? samplePuzzle : puzzleOf)(p.day) as DailyPuzzle, result = resultHeadline(p.tries, p.shown).join(' ');
  const c = card(p.day, href, result, headline(piece, n) as [string, string], { kind: 'daily', piece, n, style }, `Mate in two. ${result}.`);
  if (!won) return c;
  const count = `${won.moves} ${won.moves === 1 ? 'move' : 'moves'}`;
  return { ...c, text: `${c.text} I also won ${won.today ? 'today’s' : 'that day’s'} deal in ${count}. Can you beat it?`, url: won.url };
}

export function sundayCard(p: FoundParams, href: string): ShareCard {
  const lines = foundHeadline(p.looks);
  return card(p.day, href, lines.join(' '), lines, { kind: 'sunday', pieces: p.pieces, artDay: p.artDay }, `Sunday special. Par ${p.par}.`);
}

// end: endView of the run
export function runCard({ lines, style, art, draw, round, score, right }: EndView, href: string): ShareCard {
  const measured = lines[0] === 'Fell at';
  return {
    lines, art: { kind: 'run', palette: style.palette, art, draw },
    // "Got there" does not name the round, so the foot does.
    foot: { left: `The Run${measured ? '' : ', ' + round}. Score ${score}.`, right, below: `Motley Chess, ${siteAddress(href)}` },
    text: `Motley Chess, The Run: fell at ${round}. Score ${score}.`,
    url: siteUrl(href),
    file: `motley-chess-${round.replace(' ', '-')}.png`,
  };
}
