import type { PALETTES } from '../../kit/src/poster.js';
import { contrast, themIsBg } from '../game/palettes';
import { sounds } from './sounds';

export type Palette = (typeof PALETTES)[number];

// Every colour on a screen comes from its set, through these variables. So does the key it sounds in, by the set's name,
// which the sets made from it for a won or a lost game keep.
export function applyTheme(P: Palette) {
  sounds.colours(P.name);
  const r = document.documentElement.style;
  r.setProperty('--bg', P.bg);
  r.setProperty('--ink', P.ink);
  r.setProperty('--btn', P.btn);
  r.setProperty('--on', P.on);
  r.setProperty('--them', P.them);
  r.setProperty('--front', P.inks[0]!);
  r.setProperty('--stripe', P.inks[1]!);
  r.setProperty('--stripe-2', P.inks[2]!);
  r.setProperty('--light', P.light);
  r.setProperty('--dark', P.dark);
  // Sheets are white with the opponent's colour, which is dark in every set. Their main button is the poster's own
  // colour where that is dark too, or else the set's button.
  const pale = P.ink === P.them;
  r.setProperty('--sheet-btn', pale ? P.btn : P.bg);
  r.setProperty('--sheet-on', pale ? P.on : P.ink);
  r.setProperty('--outside', outside(P));
  r.setProperty('--mark', mark(P));
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', P.bg);
}

// The last-move and keyboard rings on the board: the text colour, or white where that is under MARK_LEAST from either
// square (Neon's pink on its pink squares).
const MARK_LEAST = 2;
export const mark = (P: Palette) => ([P.light, P.dark].every((sq) => contrast(P.ink, sq) >= MARK_LEAST) ? P.ink : '#ffffff');

// Wide screens: the column sits on the opponent colour, or white where that is the background (Black, Neon).
export const outside = (P: Palette) => (themIsBg(P) ? '#ffffff' : P.them);

// The inks of the three panels of "Take one", from the left. One in the colour of the bars beside the page goes in the
// middle, so it never runs into a bar and looks wider than the others.
export function panelOrder(P: Palette): number[] {
  const mid = P.inks.findIndex((c) => c.toLowerCase() === outside(P).toLowerCase());
  if (mid < 0) return [0, 1, 2];
  const rest = [0, 1, 2].filter((k) => k !== mid);
  return [rest[0]!, mid, rest[1]!];
}

// The colour of the name and the piece on panel k of "Take one", which has the set's colour inks[k]: the one that reads
// best. On three panels no colour of the set reaches 4.5 to 1 (Yellow's red, Peach's red, Lemon's green): this best is
// then 4.15 to 4.42, enough for the name, which is large bold text. But a panel in the button's colour looks like the button, as in run-pick.png, unless the piece would then be the
// colour of the ground it stands on.
export function panelInk(P: Palette, k: number): string {
  const panel = P.inks[k]!;
  if (panel === P.btn && P.on !== P.bg) return P.on;
  return [P.ink, P.them, ...P.inks, P.on].reduce((a, b) => (contrast(b, panel) > contrast(a, panel) ? b : a));
}
