// Sundays, with Land (src/land.ts, SPEC Transitions). The poster's nine tiles turn dark and split into the 36 squares of
// the hunt, all alike, so nothing shows where a piece is hiding; and once solved, the squares gather back into the nine
// tiles, now lit. The new screen is put up at once and whole, as without it, and takes taps from the first moment: the
// first tap or key ends the animation and still counts. Focus and what is said move with the screen, not later.
import { boxes, capture, groupOf, hold, quarters, turnTiles, type Drawn, type Over, type Tile } from '../land';
import { reducedMotion } from './motion';
import { fitResultNow } from './result';
import { stackNow } from './sideways';
import { sounds } from './sounds';

const PLACE = 470; // ms after the press: the roster comes down in the tray

// Things a screen fits to the room it has after it is put up (the hunt's large figure), run now.
const fits = new WeakMap<Element, () => void>();
export const fitsNow = (screen: Element, fit: () => void) => fits.set(screen, fit);

// The tile itself, in its own units, from its path, which reaches a little under the next ones: left, top, right, foot.
function corners(p: Element): [number, number, number, number] {
  const d = p.getAttribute('d') ?? '', n = '(-?[\\d.]+)', [x, y] = (new RegExp(`^M${n} ${n}`).exec(d) ?? []).slice(1).map(Number) as [number, number];
  return [x, y, Number(new RegExp(`H${n}`).exec(d)?.[1]), Number(new RegExp(`L${n} ${n}z$`).exec(d)?.[2])];
}
// Where each of the nine tiles is, in the stage, as drawn: from its own path, which reaches a little under the next ones.
// The box is the tile itself, without that.
function tileBoxes(tiles: SVGGElement[], stage: Element): Tile[] {
  const o = stage.getBoundingClientRect();
  return tiles.map((t) => {
    const p = t.firstElementChild as SVGPathElement, m = p.getScreenCTM(), [x, y, right, foot] = corners(p);
    const at = (u: number, v: number) => ({ x: m!.a * u + m!.c * v + m!.e - o.left, y: m!.b * u + m!.d * v + m!.f - o.top });
    const a = at(x, y), b = at(right, foot);
    return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y, fill: getComputedStyle(p).fill, drawn: true };
  });
}
const NS = 'http://www.w3.org/2000/svg';
// Where what is on a tile (its number, or the piece hiding on it) turns over, in the drawing's units: the middle of what
// is seen of it across, at its foot, so it shrinks onto and grows from where it stands. A number's foot is its line.
function footOf(t: SVGGElement): string | null {
  const [x0, , x1, y1] = corners(t.firstElementChild!), seen: [number, number, number][] = [];
  for (const e of [...t.children].slice(1)) {
    if (!(e instanceof SVGGraphicsElement)) continue;
    const b = e.getBBox();
    if (!b.width || !b.height) continue;
    if (e instanceof SVGTextElement) { seen.push([b.x, b.x + b.width, Number(e.getAttribute('y'))]); continue; }
    const m = e.transform.baseVal.consolidate()?.matrix ?? new DOMMatrix();
    const pts = [b.x, b.x + b.width].flatMap((x) => [b.y, b.y + b.height].map((y) => new DOMPoint(x, y).matrixTransform(m)));
    seen.push([Math.min(...pts.map((q) => q.x)), Math.max(...pts.map((q) => q.x)), Math.max(...pts.map((q) => q.y))]);
  }
  if (!seen.length || ![x0, x1, y1].every(Number.isFinite)) return null;
  const l = Math.max(x0, Math.min(...seen.map((v) => v[0]))), r = Math.min(x1, Math.max(...seen.map((v) => v[1]))), foot = Math.min(y1, Math.max(...seen.map((v) => v[2])));
  return `${(l + r) / 2}px ${foot}px`;
}
// The nine tiles alone, as drawn, with what is on each and the cover below them, in a copy of their drawing in its place
// in the stage. shifts: where each is drawn now, if on its way in.
function tilesAlone(stage: Element, tiles: SVGGElement[], shifts: string[] = []): Drawn {
  const svg = tiles[0]!.ownerSVGElement!, s = svg.getBoundingClientRect(), o = stage.getBoundingClientRect();
  const all = [...svg.querySelectorAll('.grid-tile')], copy = svg.cloneNode(true) as SVGSVGElement, mine = [...copy.querySelectorAll<SVGGElement>('.grid-tile')];
  const kept = tiles.map((t) => mine[all.indexOf(t)]!), keep = new Set<Element>();
  const on = kept.map((g, k) => {
    if (shifts[k]) g.style.transform = shifts[k]!;
    for (let e: Element | null = g; e && e !== copy; e = e.parentElement) keep.add(e);
    // What is on it, after it, in a group of its own, which turns over in place.
    const rest = [...g.children].slice(1), at = rest.length ? footOf(tiles[k]!) : null;
    if (!rest.length) return null;
    const inner = document.createElementNS(NS, 'g');
    inner.append(...rest); g.append(inner);
    inner.style.transformBox = 'view-box';
    if (at) inner.style.transformOrigin = at;
    return inner;
  });
  // The cover below the line the tiles stand on, which cuts what reaches below them, drawn after them, as in the drawing:
  // only as far down as they reach, so it hides nothing the drawing draws below it (a result's headline).
  const cover = [...kept[0]!.parentElement!.children].find((c) => c.tagName === 'path'), n = '(-?[\\d.]+)';
  if (cover) {
    keep.add(cover);
    const reach = Math.max(...kept.map((g) => Number(/V(-?[\d.]+)/.exec(g.firstElementChild?.getAttribute('d') ?? '')?.[1])));
    const m = new RegExp(`^M${n} ${n}H${n}V${n}H${n}z$`).exec(cover.getAttribute('d') ?? '');
    if (m && Number.isFinite(reach) && reach + 1 < Number(m[4])) cover.setAttribute('d', `M${m[1]} ${m[2]}H${m[3]}V${reach + 1}H${m[5]}z`);
  }
  const prune = (e: Element) => [...e.children].forEach((c) => { if (c.tagName === 'defs') return; if (!keep.has(c)) c.remove(); else if (!kept.includes(c as SVGGElement)) prune(c); });
  prune(copy);
  for (const a of ['class', 'role', 'aria-label', 'style']) copy.removeAttribute(a);
  copy.setAttribute('aria-hidden', 'true');
  // Cut as the drawing is, and drawn whole and then cut, as it is, so every edge shades the same pixels.
  const k = getComputedStyle(svg);
  copy.style.cssText = `position:absolute;display:block;margin:0;left:${s.left - o.left}px;top:${s.top - o.top}px;width:${s.width}px;height:${s.height}px;overflow:${k.overflow};clip-path:${k.clipPath};filter:${k.filter}`;
  return { el: copy, tiles: kept.map((g) => g.firstElementChild!), on };
}
const place = (e: HTMLElement, r: { x: number; y: number; w: number; h: number }, cut = true) => {
  e.style.cssText = `position:absolute;left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px${cut ? ';overflow:hidden' : ''}`;
  return e;
};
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
  // Tiles still sliding in are drawn where they are now, and go on to their places, from which the copies set off.
  const sliding = poster.getAnimations({ subtree: true });
  sliding.forEach((a) => a.pause());
  const shifts = tiles.map((t) => (t.getAnimations().length ? getComputedStyle(t).transform : '')), sh = shifts.map((t) => (t === 'none' ? '' : t));
  const was = sliding.map((a) => a.currentTime);
  sliding.forEach((a) => { a.currentTime = Number(a.effect?.getComputedTiming().endTime ?? 0); });
  tiles.forEach((t) => getComputedStyle(t).transform); // at rest, for the moment it takes to measure them
  const nine = tileBoxes(tiles, stage), from = quarters(nine);
  sliding.forEach((a, i) => { a.currentTime = was[i] ?? null; });

  // Before the change: the tiles and what is on them, and the rest of the poster, which fades but for the roster's pieces,
  // which stay until each sets off.
  const drawn = tilesAlone(stage, tiles, sh);
  const minis = [...poster.querySelectorAll<SVGPathElement>('.hiding-pieces path')], roster = capture(minis, stage);
  // Without the tiles and the cover below them, which the copy of the drawing draws, so it is not drawn twice.
  const cover = [...tiles[0]!.parentElement!.children].filter((c) => c.tagName === 'path');
  const held = hold(stage, poster, [...tiles, ...cover]), left = [...held.querySelectorAll('.hiding-pieces path')];
  (held.firstElementChild as HTMLElement).style.background = 'none';
  const art = [...held.querySelectorAll('.poster-art > g[aria-hidden]:not(.headline)')]; // what is left of the grid: it goes in one step

  change();
  const screen = stage.firstElementChild as HTMLElement | null, board = screen?.querySelector('.hunt-board');
  if (poster.isConnected) { sliding.forEach((a) => a.play()); return; }
  if (!screen || !board) return;
  stackNow(screen);
  fits.get(screen)?.(); // the large figure, now, before anything is measured
  const squares = [...board.children] as HTMLElement[];
  if (squares.length !== 36) return;
  const to = boxes(squares, stage);
  const slots = [...screen.querySelectorAll<HTMLElement>('.tray .slot')];
  const pieces = slots.map((s) => s.querySelector<SVGPathElement>('path')!);
  const fly = slots.length === roster.length && left.length === roster.length && pieces.every(Boolean) ? { from: roster, to: pieces, boxes: slots, left } : undefined;
  const text = [...screen.querySelectorAll(':scope > .corner, .play-title, .play-note')];
  const rise = [...screen.querySelectorAll(`:scope > .actions${fly ? '' : ', :scope > .tray'}`)];
  const plain = getComputedStyle(document.documentElement).getPropertyValue('--tile').trim(); // the kit's dark tile

  let live = true, early = false;
  const tapped = () => { if (live) early = true; };
  addEventListener('pointerdown', tapped, true);
  addEventListener('keydown', tapped, true);
  const motion = turnTiles({ stage, from, to, hide: squares, plain, drawn, text, rise, held, art, come: onSquares(squares, to), fly, peek: screen.querySelector('.hunt-figure') });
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
  const motion = turnTiles({ stage, from, to: quarters(nine), hide: tiles, drawn: tilesAlone(stage, tiles), text, rise, held, away, peekOut });
  screen.addEventListener('leave', () => motion.finish(), { once: true }); // Back in the middle
}
