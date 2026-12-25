// The colour sets (25 since step 10c) and the sets made from them for results: every look shows its count in each.
import { expect, test } from 'vitest';
import { compose, contrast, LOOKS, lookOf, PALETTES } from '../kit/src/poster.js';
import { lostPalette, themIsBg, wonPalette, type Palette } from '../src/game/palettes';
import { mark, outside } from '../src/ui/theme';

const NEW = ['Hero', 'Gamma', 'Villain', 'Armour', 'Blockbuster', 'Neon', 'Noir'];
const KINDS = [...'pnbrq'] as const;
const isBlock = (a: { tf: string }) => !/scale\([\d.]+\)$/.test(a.tf);

test('25 sets, the seven new ones at the end so older dare links keep their sets', () => {
  expect(PALETTES).toHaveLength(25);
  expect(PALETTES.slice(18).map((P) => P.name)).toEqual(NEW);
  expect(new Set(PALETTES.map((P) => P.name)).size).toBe(25);
  for (const P of PALETTES) for (const k of ['bg', 'ink', 'them', 'light', 'dark', 'btn', 'on', 'tone'] as const) expect(P[k], P.name + ' ' + k).toMatch(/^#[0-9a-f]{6}$/);
});

// Each set as a poster, and as a won and a lost result.
const ALL: [string, Palette][] = PALETTES.flatMap((P) => [[P.name, P], [P.name + ' won', wonPalette(P)], [P.name + ' lost', lostPalette(P)]] as [string, Palette][]);
const WON_OWN = ['Vermilion won', 'Ice won'];
const LEAST = { stripes: 1.2, parade: 1.2, sixteen: 1.3, bands: 1.2, board: 3.1 } as const;
test('every look shows its count, 1 to 12, in every set and its won and lost results: each piece or band stands out from what is behind it', () => {
  for (const [name, P] of ALL) for (const asked of LOOKS) for (const t of KINDS) for (let n = 1; n <= 12; n++) {
    const look = lookOf(t, { look: asked }), art = compose(t, n, { palette: P, flip: false, low: false, look }), what = `${name} ${look} ${n}${t}`;
    const pieces = art.filter((a) => !isBlock(a)), blocks = art.filter(isBlock);
    if (look === 'stripes') {
      // The front piece stands out from the background, and each piece from the one in front of it. (Knights end with a cover.)
      const p = t === 'n' ? pieces.slice(0, n) : pieces.filter((a) => a.fill !== P.bg);
      expect(p, what).toHaveLength(n);
      expect(contrast(p[n - 1]!.fill, P.bg), what).toBeGreaterThanOrEqual(LEAST.stripes);
      for (let i = 0; i < n - 1; i++) expect(contrast(p[i]!.fill, p[i + 1]!.fill), what).toBeGreaterThanOrEqual(LEAST.stripes);
    } else if (look === 'tiles') {
      expect(blocks, what).toHaveLength(n);
      art.forEach((a, i) => { if (!isBlock(a)) expect(contrast(a.fill, art[i - 1]!.fill), what).toBeGreaterThanOrEqual(2.5); }); // 3.5 in the sets themselves (the kit check); Olive won 2.93
    } else if (look === 'parade') {
      expect(pieces, what).toHaveLength(n);
      for (const a of pieces) expect(contrast(a.fill, P.bg), what).toBeGreaterThanOrEqual(LEAST.parade);
    } else if (look === 'sixteen') {
      const held = pieces.filter((a) => a.fill !== P.tone);
      expect(held, what).toHaveLength(n);
      for (const a of held) expect(contrast(a.fill, P.tone), what).toBeGreaterThanOrEqual(LEAST.sixteen);
    } else if (look === 'bands') {
      expect(blocks, what).toHaveLength(n);
      blocks.forEach((b, i) => {
        expect(contrast(b.fill, P.bg), what).toBeGreaterThanOrEqual(LEAST.bands);
        if (i) expect(b.fill, what).not.toBe(blocks[i - 1]!.fill);
      });
    } else {
      expect(pieces, what).toHaveLength(n);
      // piece k stands on square k. A won result with its own squares (step 10c) is weaker in Vermilion (white on dark
      // 2.60) and Ice (opponent on light 2.30): the author chose these over squares that melt into the background.
      const least = WON_OWN.includes(name) ? 2.3 : LEAST.board;
      pieces.forEach((a, k) => expect(contrast(a.fill, blocks[k]!.fill), what).toBeGreaterThanOrEqual(least));
    }
  }
});

test('where the opponent colour is the background (Black, Neon), their pieces and the bars beside the page take another colour', () => {
  expect(PALETTES.filter(themIsBg).map((P) => P.name)).toEqual(['Black', 'Neon']);
  for (const P of PALETTES) {
    expect(contrast(outside(P), P.bg), P.name).toBeGreaterThan(1.4);
    const L = lostPalette(P);
    expect(contrast(L.inks[0]!, L.bg), P.name + ' lost art').toBeGreaterThan(1.4);
  }
});

test('the last-move and focus rings on the board are the text colour, white only in Neon, and at least 2:1 from both squares', () => {
  for (const P of PALETTES) {
    expect(mark(P), P.name).toBe(P.name === 'Neon' ? '#ffffff' : P.ink);
    for (const sq of [P.light, P.dark]) expect(contrast(mark(P), sq), P.name).toBeGreaterThanOrEqual(2);
  }
});
