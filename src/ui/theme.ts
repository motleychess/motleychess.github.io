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
  // Wide screens: the column sits on the opponent colour, or white in Black (where them equals bg).
  r.setProperty('--outside', P.them === P.bg ? '#ffffff' : P.them);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', P.bg);
}
