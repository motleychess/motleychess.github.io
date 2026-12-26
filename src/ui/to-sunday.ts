// Sundays, with Land (src/land.ts, SPEC Transitions). The poster's nine tiles turn dark and split into the 36 squares of
// the hunt, all alike, so nothing shows where a piece is hiding; and once solved, the squares gather back into the nine
// tiles, now lit. The new screen is put up at once and whole, as without it, and takes taps from the first moment: the
// first tap or key ends the animation and still counts. Focus and what is said move with the screen, not later.
import { boxes, capture, groupOf, hold, quarters, turnTiles, type Over, type Tile } from '../land';
import { reducedMotion } from './motion';
import { fitResultNow } from './result';
import { stackNow } from './sideways';
import { sounds } from './sounds';

const PLACE = 470; // ms after the press: the roster comes down in the tray

// Things a screen fits to the room it has after it is put up (the hunt's large figure), run now.
const fits = new WeakMap<Element, () => void>();
export const fitsNow = (screen: Element, fit: () => void) => fits.set(screen, fit);

// Where each of the nine tiles is, in the stage, as drawn: from its own path, which reaches a little under the next ones.
// The box is the tile itself, without that.
function tileBoxes(tiles: SVGGElement[], stage: Element): Tile[] {
  const o = stage.getBoundingClientRect();
  return tiles.map((t) => {
    const p = t.firstElementChild as SVGPathElement, d = p.getAttribute('d') ?? '', m = p.getScreenCTM();
    const n = '(-?[\\d.]+)', [x, y] = (new RegExp(`^M${n} ${n}`).exec(d) ?? []).slice(1).map(Number) as [number, number];
    const right = Number(new RegExp(`H${n}`).exec(d)?.[1]), foot = Number(new RegExp(`L${n} ${n}z$`).exec(d)?.[2]);
    const at = (u: number, v: number) => ({ x: m!.a * u + m!.c * v + m!.e - o.left, y: m!.b * u + m!.d * v + m!.f - o.top });
    const a = at(x, y), b = at(right, foot);
    return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y, fill: getComputedStyle(p).fill, drawn: true };
  });
}
const place = (e: HTMLElement, r: { x: number; y: number; w: number; h: number }) => {
  e.style.cssText = `position:absolute;left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;overflow:hidden`;
  return e;
};
// What is on a tile (its number, or the piece hiding on it), without the tile, cut to the tile, in its place in the stage.
function onTile(stage: Element, tile: SVGGElement, r: Tile): HTMLElement {
  const svg = tile.ownerSVGElement!, s = svg.getBoundingClientRect(), o = stage.getBoundingClientRect();
  const k = [...svg.querySelectorAll('.grid-tile')].indexOf(tile), copy = svg.cloneNode(true) as SVGSVGElement;
  let keep: Element = copy.querySelectorAll('.grid-tile')[k]!;
  keep.firstElementChild?.remove(); // the tile itself: the copies of its quarters are it
  for (; keep !== copy; keep = keep.parentElement!) [...keep.parentElement!.children].forEach((e) => { if (e !== keep && e.tagName !== 'defs') e.remove(); });
  for (const a of ['class', 'role', 'aria-label', 'style']) copy.removeAttribute(a);
  copy.setAttribute('aria-hidden', 'true');
  copy.style.cssText = `position:absolute;display:block;margin:0;left:${s.left - o.left - r.x}px;top:${s.top - o.top - r.y}px;width:${s.width}px;height:${s.height}px;overflow:hidden`;
  const box = place(document.createElement('div'), r);
  box.append(copy);
  return box;
}
// What is in a square of the hunt (its number or piece), in its place in the stage.
function onSquare(sq: HTMLElement, r: Tile): HTMLElement {
  const box = place(document.createElement('div'), r);
  box.style.color = getComputedStyle(sq).color;
  box.append(sq.firstElementChild!.cloneNode(true));
  return box;
}
const onSquares = (squares: HTMLElement[], at: Tile[]): Over[] =>
  squares.flatMap((sq, i) => (sq.firstElementChild ? [{ el: onSquare(sq, at[i]!), group: groupOf(i) }] : []));

// Call from the poster's "Find them", when it goes straight to the hunt. change: puts up the hunt (nav.go).
export function toHunt(poster: HTMLElement, change: () => void): void {
  const stage = poster.parentElement, svg = poster.querySelector<SVGSVGElement>('.poster-art');
  const tiles = svg ? [...svg.querySelectorAll<SVGGElement>('.grid-tile')] : [];
  if (!stage || tiles.length !== 9 || reducedMotion()) return change();
  poster.getAnimations({ subtree: true }).forEach((a) => a.finish()); // tiles still sliding in are where they will stay

  // Before the change: the tiles, what is on them, the roster's pieces, and the rest of the poster, which fades.
  const nine = tileBoxes(tiles, stage), from = quarters(nine);
  const away = tiles.map((t, g) => ({ el: onTile(stage, t, nine[g]!), group: g }));
  const minis = [...poster.querySelectorAll<SVGPathElement>('.hiding-pieces path')], roster = capture(minis, stage);
  const held = hold(stage, poster, [...tiles, ...minis]);
  (held.firstElementChild as HTMLElement).style.background = 'none';
  const art = [...held.querySelectorAll('.poster-art > g[aria-hidden]:not(.headline)')]; // what is left of the grid: it goes in one step

  change();
  const screen = stage.firstElementChild as HTMLElement | null, board = screen?.querySelector('.hunt-board');
  if (poster.isConnected || !screen || !board) return;
  stackNow(screen);
  fits.get(screen)?.(); // the large figure, now, before anything is measured
  const squares = [...board.children] as HTMLElement[];
  if (squares.length !== 36) return;
  const to = boxes(squares, stage);
  const slots = [...screen.querySelectorAll<HTMLElement>('.tray .slot')];
  const pieces = slots.map((s) => s.querySelector<SVGPathElement>('path')!);
  const fly = slots.length === roster.length && pieces.every(Boolean) ? { from: roster, to: pieces, boxes: slots } : undefined;
  const text = [...screen.querySelectorAll(':scope > .corner, .play-title, .play-note')];
  const rise = [...screen.querySelectorAll(`:scope > .actions${fly ? '' : ', :scope > .tray'}`)];
  const plain = getComputedStyle(document.documentElement).getPropertyValue('--tile').trim(); // the kit's dark tile

  let live = true, early = false;
  const tapped = () => { if (live) early = true; };
  addEventListener('pointerdown', tapped, true);
  addEventListener('keydown', tapped, true);
  const motion = turnTiles({ stage, from, to, hide: squares, plain, text, rise, held, art, away, come: onSquares(squares, to), fly, peek: screen.querySelector('.hunt-figure') });
  screen.addEventListener('leave', () => motion.finish(), { once: true }); // Back in the middle
  void motion.finished.then(() => {
    live = false;
    removeEventListener('pointerdown', tapped, true);
    removeEventListener('keydown', tapped, true);
  });
  sounds.landing(PLACE, () => live && !early);
}

// Call when Check has found them all. change: puts up the result (nav.replace).
export function toFound(frame: HTMLElement, change: () => void): void {
  const stage = frame.parentElement, board = frame.querySelector('.hunt-board');
  const squares = board ? [...board.children] as HTMLElement[] : [];
  if (!stage || squares.length !== 36 || reducedMotion()) return change();

  // Before the change: the squares and what is on them, the large figure, and the rest of the hunt, which fades.
  const from = boxes(squares, stage), away = onSquares(squares, from);
  const held = hold(stage, frame);
  (held.firstElementChild as HTMLElement).style.background = 'none'; // the result is the same colour underneath
  held.querySelectorAll<HTMLElement | SVGElement>('.hunt-board, .hunt-figure').forEach((e) => { e.style.visibility = 'hidden'; });
  const figure = frame.querySelector<SVGSVGElement>('.hunt-figure'), top = frame.querySelector('.play-top');
  let peekOut: HTMLElement | undefined;
  if (figure && top && getComputedStyle(figure).display !== 'none') {
    const a = stage.getBoundingClientRect(), r = top.getBoundingClientRect();
    peekOut = place(document.createElement('div'), { x: r.left - a.left, y: r.top - a.top, w: r.width, h: r.height });
    const one = hold(stage, figure as unknown as HTMLElement);
    one.style.left = `${parseFloat(one.style.left) - (r.left - a.left)}px`; one.style.top = `${parseFloat(one.style.top) - (r.top - a.top)}px`;
    peekOut.append(one);
  }

  change();
  const screen = stage.firstElementChild as HTMLElement | null;
  if (frame.isConnected || !screen) return;
  fitResultNow(screen); // the layout as it will stay, now, before anything is measured
  const tiles = [...screen.querySelectorAll<SVGGElement>('.solved-art .grid-tile')];
  if (tiles.length !== 9) return;
  const nine = tileBoxes(tiles, stage);
  const text = [...screen.querySelectorAll(':scope > .date-row')];
  const rise = [...screen.querySelectorAll('.solved-title .headline, :scope > .result-note, :scope > .actions')];
  const motion = turnTiles({ stage, from, to: quarters(nine), hide: tiles, text, rise, held, away, come: tiles.map((t, g) => ({ el: onTile(stage, t, nine[g]!), group: g })), peekOut });
  screen.addEventListener('leave', () => motion.finish(), { once: true }); // Back in the middle
}
