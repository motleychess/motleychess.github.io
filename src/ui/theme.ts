import type { PALETTES } from '../../kit/src/poster.js';

export type Palette = (typeof PALETTES)[number];

// Every colour on a screen comes from its set, through these variables.
export function applyTheme(P: Palette) {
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
  // Wide screens: the column sits on the opponent colour, or white in Black (where them equals bg).
  r.setProperty('--outside', P.them === P.bg ? '#ffffff' : P.them);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', P.bg);
}
