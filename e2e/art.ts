import type { Locator } from '@playwright/test';

// Reads a poster the way an eye would: which pieces can be seen, how much of each, on what colour and which way up.

export interface Seen {
  /** What the headline says, from the picture's label. */
  label: string;
  /** Pieces with enough showing to be counted, as letters. */
  pieces: string;
  /** From the top row down and left to right: letter, colour, the colour under it, and v when upside down. */
  look: string;
  /** Any piece upside down or on its own tile. */
  tiled: boolean;
  /** Pieces whose colour is hard to tell from what is behind them (under 3.5:1). */
  faint: number;
  /** The least of any one piece that shows, 0 to 1. */
  least: number;
  /** Tiles whose sizes differ by more than a pixel from the others. */
  uneven: number;
}

/** The art of a poster, a wall tile or any other svg on the page. */
export const seen = (svg: Locator): Promise<Seen> => svg.evaluate((el) => {
  // The first point and curve of each silhouette in the kit. The site may trim or lengthen the rest.
  const START: [string, string][] = [['p', 'M100 6a42'], ['r', 'M34 14H72'], ['b', 'M100 4L126'], ['n', 'M44 200C44'], ['q', 'M57 92L42'], ['k', 'M89 0H111']];
  const S = 2, box = el.getBoundingClientRect(), w = Math.ceil(box.width * S), h = Math.ceil(box.height * S);
  const pen = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true })!;
  pen.imageSmoothingEnabled = false;
  const paths = [...el.querySelectorAll<SVGPathElement>('path')].filter((p) => !p.closest('defs'));
  const draw = (p: SVGPathElement, colour: string) => {
    const m = p.getScreenCTM()!;
    pen.setTransform(m.a * S, m.b * S, m.c * S, m.d * S, (m.e - box.left) * S, (m.f - box.top) * S);
    pen.fillStyle = colour;
    pen.fill(new Path2D(p.getAttribute('d')!), (p.getAttribute('fill-rule') as CanvasFillRule) ?? 'nonzero');
  };
  const fill = (p: Element) => getComputedStyle(p).fill;
  const letter = (p: Element) => START.find(([, d]) => p.getAttribute('d')!.startsWith(d))?.[0] ?? '';
  const light = (c: string) => c.match(/[\d.]+/g)!.slice(0, 3).reduce((s, v, i) => { const x = +v / 255; return s + (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i]!; }, 0);
  const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };
  // The colour the art stands on: the nearest background that is not transparent.
  let back = 'rgb(255, 255, 255)';
  for (let e: Element | null = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (!/rgba\(.*, 0\)|transparent/.test(c)) { back = c; break; } }
  // Board: the pieces stand on squares of the set's board, at least 3.1:1 from them (SPEC). Tiles: 3.5:1.
  const least = el.getAttribute('data-look') === 'board' ? 3.05 : 3.5;
  // Parade, Sixteen and Bands have no tile under each piece; the others may (data-look: on posters and wall tiles).
  const onTiles = !['parade', 'sixteen', 'bands'].includes(el.getAttribute('data-look') ?? '');
  const sixteen = el.getAttribute('data-look') === 'sixteen';
  // Every path in a grey of its own, so what is left at the end is what shows.
  const area = () => {
    const n = new Array<number>(256).fill(0), px = pen.getImageData(0, 0, w, h).data;
    for (let i = 0; i < px.length; i += 4) if (px[i + 3] === 255 && px[i] === px[i + 1]) n[px[i]!]!++;
    return n;
  };
  const grey = (i: number) => `rgb(${(i + 1) * 3} ${(i + 1) * 3} ${(i + 1) * 3})`;
  for (const [i, p] of paths.entries()) draw(p, grey(i));
  const shows = area();
  const found: { l: string; c: string; under: string; turned: boolean; x: number; y: number; part: number; big: boolean; cut: boolean }[] = [];
  const tiles: string[] = [];
  let faint = 0;
  for (const [i, p] of paths.entries()) {
    const l = letter(p);
    if (!l) continue;
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, w, h);
    draw(p, grey(i));
    const all = area()[(i + 1) * 3]!, vis = shows[(i + 1) * 3]!, r = p.getBoundingClientRect(), m = p.getScreenCTM()!;
    const before = paths[i - 1], t = before && !letter(before) ? before.getBoundingClientRect() : null;
    const tile = t && onTiles && r.left > t.left - 9 && r.right < t.right + 9 ? before! : null;
    if (tile) { tiles.push(fill(tile)); if (contrast(fill(p), fill(tile)) < least) faint++; }
    // Not counted: a quiet piece, in a tone close to the background (Sixteen's empty places), or one in the background
    // colour itself, cut out of the bands behind it (Bands), which are counted instead.
    const quiet = sixteen && contrast(fill(p), back) < 1.6;
    found.push({ l, c: fill(p), under: tile ? fill(tile) : '', turned: m.d < 0, x: r.left + r.width / 2, y: tile ? t!.top + t!.height / 2 : 0, part: vis / Math.max(1, all), big: !quiet && vis / (S * S) > 0.001 * Math.min(box.width, 390) ** 2, cut: !tile && contrast(fill(p), back) < 1.05 });
  }
  // Pieces on tiles by row; stripes all stand in one row.
  const rows = [...found].sort((a, b) => Math.round((a.y - b.y) / (box.width / 14)) || a.x - b.x);
  const sizes = paths.filter((p, i) => !letter(p) && letter(paths[i + 1] ?? p) && found.some((f) => f.under)).map((p) => p.getBoundingClientRect());
  const mid = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1] ?? 0, mw = mid(sizes.map((r) => r.width)), mh = mid(sizes.map((r) => r.height));
  // One piece cut out of bands: as many pieces as bands show.
  const cut = found.length === 1 && found[0]!.cut ? paths.filter((p, i) => !letter(p) && contrast(fill(p), back) > 1.05 && shows[(i + 1) * 3]! / (S * S) > 0.0005 * Math.min(box.width, 390) ** 2).length : 0;
  return {
    label: el.getAttribute('aria-label') ?? '', pieces: cut ? found[0]!.l.repeat(cut) : found.filter((f) => f.big).map((f) => f.l).join(''),
    look: rows.map((f) => f.l + f.c + f.under + (f.turned ? 'v' : '')).join(' ').replaceAll('rgb', ''),
    tiled: found.some((f) => f.turned || f.under), faint, least: Math.min(1, ...found.map((f) => f.part)),
    uneven: sizes.filter((r) => Math.abs(r.width - mw) > box.width * 0.03 || Math.abs(r.height - mh) > box.width * 0.03).length,
  };
});

const WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen'];
const NAMES: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
/** The headline that fits the pieces that can be seen. */
export const fitting = (pieces: string) => {
  const kinds = [...new Set(pieces)];
  return kinds.length === 1 ? `${WORDS[pieces.length]} ${NAMES[kinds[0]!]}${pieces.length > 1 ? 's' : ''}` : `mixed: ${pieces}`;
};
