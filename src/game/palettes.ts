// Colour sets derived from one of PALETTES, for loss and dare results. Same shape as PALETTES, so applyTheme and the
// posters take them as they are. The jobs stay the same: inks[0] is the front piece, inks[1] and inks[2] the stripes.
// tone, the quiet colour of Sixteen's empty places: no colour of a set is quiet beside the background of its loss or win,
// so it is a new one, QUIET from that background on the way toward the colour of the art, as each set's own tone is.
import type { Style } from './daily';

export type Palette = Style['palette'];

const light = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
// WCAG contrast, 1 to 21.
export const contrast = (a: string, b: string): number => {
  const [x, y] = [light(a), light(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

const WHITE = '#ffffff';
// Sets whose opponent colour is their background, or so near it that nothing in that colour would show on it (Black,
// Neon). There the opponent's pieces and the bars beside the page need another colour.
export const NEAR_BG = 1.2;
export const themIsBg = (P: Pick<Palette, 'bg' | 'them'>): boolean => contrast(P.them, P.bg) < NEAR_BG;
const QUIET = 1.45;
// The colour `t` of the way from `a` to `b`.
const mix = (a: string, b: string, t: number) => '#' + [1, 3, 5].map((i) => {
  const x = parseInt(a.slice(i, i + 2), 16), y = parseInt(b.slice(i, i + 2), 16);
  return Math.round(x + (y - x) * t).toString(16).padStart(2, '0');
}).join('');
// The first colour on the way from bg toward art that is QUIET from bg. Where art itself is nearer than that (Lemon
// won, white beside its yellow), the way goes on from art toward ink, the text colour.
export function quiet(bg: string, art: string, ink: string): string {
  const at = (m: number) => (m <= 1 ? mix(bg, art, m) : mix(art, ink, m - 1));
  let lo = 0, hi = contrast(bg, art) >= QUIET ? 1 : 2;
  for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (contrast(bg, at(m)) < QUIET) lo = m; else hi = m; }
  return at(hi);
}
const readable = (P: Palette, on: string) => (contrast(P.them, on) > contrast(WHITE, on) ? P.them : WHITE);

// The front piece, then the first two of `from` that can be told apart from the background and from each other.
// (In some sets the opponent's colour or a stripe is the new background, or nearly the new front piece.)
function inks(bg: string, front: string, from: string[]): string[] {
  const out = [front];
  for (const c of from) if (out.length < 3 && [bg, ...out].every((o) => contrast(o, c) >= 1.2)) out.push(c);
  return out;
}

// SPEC "Loss screens", also for a dare that is lost and a broken link: the opponent's colour behind white text, and the
// art in the original background colour, or the front piece's where that is the opponent colour too (Black, Neon). The
// fallen king: see lostKing.
// Sixteen's empty places: where the art is drawn in Sixteen (DRAWN or more from the background, as the kit's clear) but
// is under PLAIN from it (Hero, Blockbuster, Cobalt, Green, Olive, Rust, Violet), a tone on the way toward the art would
// be only about 1.6:1 from the filled places, in the same hue. There it is on the way toward white instead.
const DRAWN = 2.2, PLAIN = 3;
export function lostPalette(P: Palette): Palette {
  const bg = P.them, art = themIsBg(P) ? P.inks[0]! : P.bg, near = contrast(art, bg), neutral = near >= DRAWN && near < PLAIN;
  return { ...P, bg, ink: WHITE, inks: inks(bg, art, [WHITE, P.inks[1]!, P.inks[2]!, P.inks[0]!]), btn: art, on: readable(P, art), tone: quiet(bg, neutral ? WHITE : art, WHITE) };
}

// Your king when you have lost. He lies in front of the piece that beat him, so of white and the set's own inks he
// takes the one that stands out most from both that piece and the background. Where none reaches KING_LEAST (Lilac,
// Mint), the board squares join in. P: the set itself, not its lostPalette.
export const KING_LEAST = 1.9;
export function lostKing(P: Palette): string {
  const { bg, inks: [piece] } = lostPalette(P), least = (c: string) => Math.min(contrast(c, bg), contrast(c, piece!));
  const best = (from: string[]) => from.reduce((a, b) => (least(b) > least(a) ? b : a));
  const king = best([WHITE, ...P.inks]);
  return least(king) > KING_LEAST ? king : best([king, P.light, P.dark]);
}

// The two kings of a draw, yours first. Yours has the lighter stripe: your pieces are white, and nearly every set has
// white in it. Theirs has the front piece, unless that is light too (Maroon, Plum): then yours has the front piece and
// theirs the darker stripe. lost: on a screen in the loss colours of P, where white is too close to some sets' own colour.
export function drawColours(P: Palette, lost = false): [yours: string, theirs: string] {
  if (lost) return [lostKing(P), lostPalette(P).inks[0]!];
  const [front, a, b] = P.inks as [string, string, string], [lighter, darker] = contrast(a, WHITE) < contrast(b, WHITE) ? [a, b] : [b, a];
  return contrast(lighter, front) >= DRAW_LEAST ? [lighter, front] : [front, darker];
}
const DRAW_LEAST = 2.5;

// SPEC: "A dare that is won swaps the background and stripe 1, with text in whichever of the opponent colour or white
// reads better." Where stripe 1 is the opponent colour, as in Yellow and Paper, that would look like a lost dare, so
// there it is stripe 2.
// The Board look on a win: where the set's light square is under SQUARE_LEAST from the won background (Villain, Armour,
// Blockbuster, Vermilion, Paper, Ice), the board would melt into it, so the win has its own squares, from the won
// background toward the opponent colour: light the first that is SQUARE_LEAST from it, dark the next that is
// SQUARE_STEP from light.
export function wonPalette(P: Palette): Palette {
  const bg = P.inks[1] === P.them ? P.inks[2]! : P.inks[1]!, ink = readable(P, bg);
  const won = { ...P, bg, ink, inks: inks(bg, P.bg, [P.them, WHITE, P.inks[2]!, P.inks[0]!]), btn: ink, on: bg, tone: quiet(bg, P.bg, ink) };
  return contrast(squaresOf(P)[0], bg) < SQUARE_LEAST ? { ...won, squares: wonSquares(bg, P.them) } : won;
}
const SQUARE_LEAST = 1.6, SQUARE_STEP = 1.2;
export const squaresOf = (P: Palette): [light: string, dark: string] =>
  ((P as { squares?: [string, string] }).squares ?? [P.light, P.dark]);
function wonSquares(bg: string, them: string): [string, string] {
  let t = 0;
  const next = (from: string, least: number) => { while (contrast(mix(bg, them, t), from) < least) t += 0.0005; return mix(bg, them, t); };
  const light = next(bg, SQUARE_LEAST);
  return [light, next(light, SQUARE_STEP)];
}
