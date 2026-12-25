// The Land transition: the poster's pieces drop onto their real squares, and the mating piece grows into the result.
// It moves copies in a layer on top. The real screen underneath is complete and takes taps from the first moment.

type Matrix = { a: number; b: number; c: number; d: number; e: number; f: number };
/** Where a silhouette is. x, y: its top left corner before turning. s: scale. r: degrees. m: -1 when mirrored. */
export interface Pose { x: number; y: number; s: number; r: number; m: 1 | -1 }
export interface Point { x: number; y: number }
/** One shape of a piece that travels. to: 'square' when it takes the colour of the square it lands on (the bishop's
 *  notch, which stands for the background seen through the piece), or else it takes the colour of the piece. */
export interface Part { d: string; fill: string; rule: string; to?: 'square' }
/**
 * A silhouette that travels. d, fill, rule: as drawn (the fill rule matters: queens are nonzero). c: the middle of what
 * is drawn, in its own units, which it turns and is mirrored about. parts: everything drawn of this piece, in order, all
 * in the same place (collars, a notch); without it, just d. plain: the piece as the board draws it, which it becomes the
 * moment it has moved a little, so it lands as the board's own piece and no first or last frame jumps. cut: a piece cut
 * out of the art, in the background's colour, which has no colour of its own to keep on the way: it takes the board's
 * at once, as it leaves.
 */
export interface Flyer { d: string; fill: string; rule?: string; c?: Point; pose: Pose; parts?: Part[]; plain?: string; cut?: boolean }
export interface Motion { finished: Promise<void>; finish(): void }

const DONE: Motion = { finished: Promise.resolve(), finish() {} };
const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const both = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
const MID: Point = { x: 100, y: 100 }; // silhouettes are 200 x 200

export function poseOf(q: Matrix): Pose {
  const m = q.a * q.d - q.b * q.c < 0 ? -1 : 1;
  return { x: q.e, y: q.f, s: Math.hypot(q.c, q.d), r: (Math.atan2(q.b * m, q.a * m) * 180) / Math.PI, m };
}
/** Where the point c of a silhouette (in its own units) stands, at pose p. */
export function centre(p: Pose, c: Point = MID): Point {
  const a = (p.r * Math.PI) / 180, x = c.x * p.s * p.m, y = c.y * p.s;
  return { x: p.x + x * Math.cos(a) - y * Math.sin(a), y: p.y + x * Math.sin(a) + y * Math.cos(a) };
}
/**
 * Part way from one place to another. The middle of what is drawn (ca, cb) goes straight, and the piece turns and grows
 * about it, so a turned piece does not swing out and a mirrored one does not jump sideways. A mirrored piece turns round
 * late, when it is small, so it never looks paper-thin.
 */
export function between(a: Pose, b: Pose, t: number, ca: Point = MID, cb: Point = ca): string {
  const s = mix(a.s, b.s, t), r = mix(a.r, b.r, t), m = a.m === b.m ? a.m : mix(a.m, b.m, Math.min(1, Math.max(0, (t - 0.7) / 0.25)));
  const A = centre(a, ca), B = centre(b, cb), c = { x: mix(ca.x, cb.x, t), y: mix(ca.y, cb.y, t) };
  const o = centre({ x: 0, y: 0, s, r, m: 1 }, { x: c.x * m, y: c.y });
  return `translate(${mix(A.x, B.x, t) - o.x}px, ${mix(A.y, B.y, t) - o.y}px) rotate(${r}deg) scale(${s * m}, ${s})`;
}
const path = (a: Pose, b: Pose, ca?: Point, cb?: Point) => Array.from({ length: 25 }, (_, i) => ({ transform: between(a, b, both(i / 24), ca, cb) }));

/** Remember where these silhouettes are, before the screen changes. Works for poster art, board pieces and results. */
export function capture(paths: Iterable<SVGPathElement>, stage: Element): Flyer[] {
  const o = stage.getBoundingClientRect();
  return [...paths].map((p) => {
    const q = p.getScreenCTM()!, k = getComputedStyle(p);
    let c = MID;
    try { const r = p.getBBox(); if (r.width) c = { x: r.x + r.width / 2, y: r.y + r.height / 2 }; } catch { /* not drawn */ }
    return { d: p.getAttribute('d')!, fill: k.fill, rule: k.fillRule, c, pose: poseOf({ a: q.a, b: q.b, c: q.c, d: q.d, e: q.e - o.left, f: q.f - o.top }) };
  });
}

/** A layer on top of the stage that never blocks a tap. The stage needs position: relative and overflow: hidden. */
function layer(stage: HTMLElement) {
  const box = document.createElement('div');
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:10';
  stage.append(box);
  return box;
}
const NS = 'http://www.w3.org/2000/svg';
function sheet(box: HTMLElement) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('style', 'position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible');
  box.append(svg);
  return svg;
}
function flyer(svg: SVGElement, f: Flyer) {
  const e = document.createElementNS(NS, 'path');
  e.setAttribute('d', f.d); e.setAttribute('fill-rule', f.rule ?? 'nonzero');
  e.style.fill = f.fill; e.style.transformOrigin = '0 0'; e.style.transform = between(f.pose, f.pose, 0, f.c);
  svg.append(e);
  return e;
}
const running = new WeakMap<HTMLElement, Motion>();
/** Ends when every part ends, when finish() is called, or at the first tap or key press, which still counts as a tap. */
function run(stage: HTMLElement, parts: Animation[], clean: () => void): Motion {
  running.get(stage)?.finish();
  let over = false, tell: () => void;
  const finished = new Promise<void>((r) => (tell = r));
  const end = () => {
    if (over) return;
    over = true;
    parts.forEach((p) => p.cancel());
    clean();
    removeEventListener('pointerdown', end, true); removeEventListener('keydown', end, true);
    tell();
  };
  addEventListener('pointerdown', end, true); addEventListener('keydown', end, true);
  void Promise.allSettled(parts.map((p) => p.finished)).then(end);
  const me = { finished, finish: end };
  running.set(stage, me);
  return me;
}
const move = (e: Element, frames: Keyframe[], duration: number, delay = 0, easing = 'cubic-bezier(.2,.8,.2,1)') => e.animate(frames, { duration, delay, easing, fill: 'both' });
const arrive = (e: Element, dy = -18, delay = 230) => move(e, [{ opacity: 0, translate: `0 ${dy}px` }, { opacity: 1, translate: '0 0' }], 220, delay);

/** A copy of something that is about to go, in its place in the stage, without the given parts. It never takes a tap. */
export function hold(stage: HTMLElement, thing: HTMLElement, without: Element[] = []): HTMLElement {
  const a = stage.getBoundingClientRect(), r = thing.getBoundingClientRect(), box = document.createElement('div');
  without.forEach((e) => e.setAttribute('data-gone', ''));
  const copy = thing.cloneNode(true) as HTMLElement;
  without.forEach((e) => e.removeAttribute('data-gone'));
  copy.querySelectorAll('[data-gone]').forEach((e) => e.remove());
  copy.querySelectorAll('[data-focus], [id]').forEach((e) => { e.removeAttribute('data-focus'); e.removeAttribute('id'); });
  copy.style.cssText += ';position:static;margin:0;width:100%;height:100%';
  box.style.cssText = `position:absolute;left:${r.left - a.left}px;top:${r.top - a.top}px;width:${r.width}px;height:${r.height}px`;
  box.inert = true;
  box.append(copy);
  return box;
}

// The colour behind an element: of the first box around it that has one.
function behind(e: Element): string {
  for (let p = e.parentElement; p; p = p.parentElement) {
    const c = getComputedStyle(p).backgroundColor;
    if (c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c)) return c;
  }
  return 'transparent';
}
// How a piece turns on its way: the short way round, and a piece upside down rolls the way it goes.
function turn(f: Pose, t: Pose, dx: number): Pose {
  let r = ((((f.r - t.r) % 360) + 540) % 360) - 180;
  if (Math.abs(Math.abs(r) - 180) < 1) r = dx < 0 ? 180 : -180;
  return { ...f, r: t.r + r };
}

/**
 * Poster to board. Render the board screen first, then call this at once, in the same task.
 * from: the poster's pieces, from capture() or built from it, taken before the change.
 * to: the matching pieces on the board, one for each. squares: all 64, a8 first. others: the rest of the pieces.
 * text: headline, small print and buttons. peek: the large piece above the board. pace: 0.5 after a reroll or replay.
 * held: hold() of the poster without the pieces that travel: its words and the rest of its art, which fade.
 * ground: the line the poster's art stood on, in the stage. Nothing of a poster piece shows below it until it has moved.
 */
export function landOnBoard(o: { stage: HTMLElement; from: Flyer[]; to: SVGPathElement[]; squares: Element[]; others: Element[]; text?: Element[]; peek?: Element | null; pace?: number; held?: HTMLElement; ground?: number }): Motion {
  if (still()) return DONE;
  const k = o.pace ?? 1, box = layer(o.stage), parts: Animation[] = [];
  if (o.held) { box.append(o.held); parts.push(o.held.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180 * k, fill: 'both' })); }
  const svg = sheet(box);
  // What is above the ground, as a clip in the layer's own px.
  const id = `land-ground-${++grounds}`, clip = document.createElementNS(NS, 'clipPath'), rect = document.createElementNS(NS, 'rect');
  clip.id = id;
  Object.entries({ x: -1e4, y: -1e4, width: 3e4, height: 1e4 + (o.ground ?? 1e5) }).forEach(([a, v]) => rect.setAttribute(a, String(v)));
  clip.append(rect); svg.append(clip);

  const at = (f: Flyer) => centre(f.pose, f.c);
  const left = (a: Flyer, b: Flyer) => at(a).x - at(b).x || at(a).y - at(b).y;
  const spots = capture(o.to, o.stage).map((f, i) => ({ ...f, square: behind(o.to[i]!) })).sort(left);
  // Leftmost to leftmost, column by column, so paths cross as little as possible. The layer keeps the poster's order,
  // front piece on top.
  const order = o.from.map((_, i) => i).sort((a, b) => left(o.from[a]!, o.from[b]!) || b - a), /* stacked alike: the one on top first */ gap = Math.min(34, 200 / Math.max(1, o.from.length));
  o.from.forEach((f, i) => {
    const n = order.indexOf(i), spot = spots[n], time = { duration: 400 * k, delay: n * gap * k, fill: 'both' as const };
    const shapes: Part[] = f.parts ?? [{ d: f.d, fill: f.fill, rule: f.rule ?? 'nonzero' }];
    const g = document.createElementNS(NS, 'g'), as = document.createElementNS(NS, 'g');
    g.setAttribute('clip-path', `url(#${id})`); g.append(as); svg.append(g);
    as.style.transformOrigin = '0 0';
    const drawn = shapes.map((p) => flyer(as, { ...f, ...p }));
    if (!spot) { parts.push(move(g, [{ opacity: 1 }, { opacity: 0 }], 200 * k)); return; }
    const from = turn(f.pose, spot.pose, at(spot).x - at(f).x), frames = path(from, spot.pose, f.c, spot.c);
    const tint = f.cut ? { duration: 200 * k, easing: 'ease-out' } : { duration: 330 * k, easing: 'ease-in-out' };
    const paint = (e: SVGElement, a: string, b: string) => { if (a !== b) parts.push(e.animate([{ fill: a }, { fill: b }], { ...time, ...tint })); };
    drawn.forEach((e, j) => { e.style.transform = ''; paint(e, shapes[j]!.fill, shapes[j]!.to === 'square' ? spot.square : spot.fill); });
    parts.push(as.animate(frames, time));
    if (f.plain === undefined) return;
    // Once it has moved 2 px it is the board's own silhouette, no longer cut to fit the poster.
    const one = document.createElementNS(NS, 'g'), plain = flyer(one, { ...f, d: f.plain });
    plain.style.transform = ''; one.style.transformOrigin = '0 0';
    svg.append(one);
    const A = at(f), B = at(spot), far = Math.hypot(B.x - A.x, B.y - A.y) + 100 * Math.abs(spot.pose.s - f.pose.s);
    const swap = Math.max(1, frames.findIndex((_, j) => both(j / 24) * far >= 2)) / 24;
    const until = (a: number, b: number) => [{ opacity: a }, { opacity: a, offset: swap }, { opacity: b, offset: swap }, { opacity: b }];
    paint(plain, f.fill, spot.fill);
    parts.push(one.animate(frames, time), g.animate(until(1, 0), time), one.animate(until(0, 1), time));
  });
  o.to.forEach((p) => parts.push(p.animate([{ visibility: 'hidden' }, { visibility: 'hidden' }], { duration: (400 + o.from.length * gap) * k, fill: 'both' })));
  // The squares come in from the background, diagonally. Their colour changes, not how see-through they are: each
  // reaches a pixel under the next, and two see-through squares would show that as a line.
  const base = o.squares[0] ? behind(o.squares[0]) : 'transparent';
  o.squares.forEach((s, i) => parts.push(move(s, [{ backgroundColor: base }, { backgroundColor: getComputedStyle(s).backgroundColor }], 200 * k, (60 + ((i % 8) + (i >> 3)) * 9) * k)));
  o.others.forEach((p, i) => parts.push(pop(p, 190 * k, (330 + ((i * 7) % 16) * 9) * k)));
  o.text?.forEach((t) => parts.push(arrive(t, -18, 230 * k)));
  if (o.peek) {
    // From just past the right of the stage, wherever it stands.
    const far = Math.max(240, o.stage.getBoundingClientRect().right - o.peek.getBoundingClientRect().left);
    parts.push(move(o.peek, [{ translate: `${far}px 0` }, { translate: '0 0' }], 260 * k, 300 * k));
  }
  return run(o.stage, parts, () => box.remove());
}
let grounds = 0;
function pop(p: Element, ms: number, delay: number, away = false) {
  (p as SVGElement).style.transformBox = 'fill-box'; (p as SVGElement).style.transformOrigin = 'center';
  const f = [{ scale: '0' }, { scale: '1' }];
  return p.animate(away ? f.reverse() : f, { duration: ms, delay, easing: away ? 'ease-in' : 'cubic-bezier(.3,1.4,.6,1)', fill: 'both' });
}

/** Call before leaving the board. Keeps a copy of it to fade, without the two pieces that go on to the result. */
export function holdBoard(stage: HTMLElement, board: HTMLElement, win: SVGPathElement, king: SVGPathElement) {
  const a = stage.getBoundingClientRect(), b = board.getBoundingClientRect(), [w, k] = capture([win, king], stage) as [Flyer, Flyer];
  win.dataset.gone = ''; king.dataset.gone = '';
  const copy = board.cloneNode(true) as HTMLElement;
  delete win.dataset.gone; delete king.dataset.gone;
  copy.querySelectorAll('[data-gone]').forEach((e) => e.remove());
  copy.inert = true; // ids stay, in case styles use them: the copy lives for a third of a second
  copy.style.cssText += `;position:absolute;margin:0;left:${b.left - a.left}px;top:${b.top - a.top}px;width:${b.width}px;height:${b.height}px`;
  return { copy, win: w, king: k };
}
/** Checkmate to result. Render the result screen first, then call this at once. win and king: their paths in the result. */
export function growToResult(o: { stage: HTMLElement; held: ReturnType<typeof holdBoard>; win: SVGPathElement; king: SVGPathElement; text?: Element[] }): Motion {
  if (still()) return DONE;
  const box = layer(o.stage), parts: Animation[] = [];
  box.append(o.held.copy);
  const svg = sheet(box), [w, k] = capture([o.win, o.king], o.stage) as [Flyer, Flyer];
  parts.push(move(o.held.copy, [{ opacity: 1 }, { opacity: 0 }], 280, 60, 'ease-in-out'));
  const fly = (from: Flyer, to: Flyer, ms: number, delay: number) => { const e = flyer(svg, from); parts.push(e.animate(path(from.pose, to.pose), { duration: ms, delay, fill: 'both' }), e.animate([{ fill: from.fill }, { fill: to.fill }], { duration: ms * 0.8, delay, easing: 'ease-in-out', fill: 'both' })); };
  fly(o.held.win, w, 480, 90); fly(o.held.king, k, 420, 210);
  for (const p of [o.win, o.king]) parts.push(p.animate([{ visibility: 'hidden' }, { visibility: 'hidden' }], { duration: 630, fill: 'both' }));
  o.text?.forEach((t) => parts.push(arrive(t, 18, 300)));
  return run(o.stage, parts, () => box.remove());
}

export interface Tile { x: number; y: number; w: number; h: number; fill: string }
/** Where these boxes are and their colour, inside the stage. */
export function boxes(list: Iterable<Element>, stage: Element): Tile[] {
  const o = stage.getBoundingClientRect();
  return [...list].map((e) => { const r = e.getBoundingClientRect(), k = getComputedStyle(e); return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height, fill: e instanceof SVGElement ? k.fill : k.backgroundColor }; });
}
/** Cut the poster's 9 tiles into the 36 squares they become. */
export const quarters = (nine: Tile[]): Tile[] => Array.from({ length: 36 }, (_, i) => {
  const col = i % 6, row = Math.floor(i / 6), t = nine[(row >> 1) * 3 + (col >> 1)]!;
  return { x: t.x + ((col % 2) * t.w) / 2, y: t.y + ((row % 2) * t.h) / 2, w: t.w / 2, h: t.h / 2, fill: t.fill };
});
/**
 * Sundays, both ways. To the board: from quarters(poster tiles) to the 36 squares, with plain set, so that every square
 * turns dark alike and nothing shows where a piece is hiding. To the result: from the squares to quarters(lit tiles).
 * hide: the real tiles or squares and what is on them, kept out of sight until the copies arrive.
 */
export function turnTiles(o: { stage: HTMLElement; from: Tile[]; to: Tile[]; hide: Element[]; text?: Element[]; plain?: string }): Motion {
  if (still()) return DONE;
  const box = layer(o.stage), parts: Animation[] = [];
  o.from.forEach((a, i) => {
    const b = o.to[i]!, e = document.createElement('div'), nine = Math.floor(Math.floor(i / 6) / 2) * 3 + Math.floor((i % 6) / 2);
    e.style.cssText = `position:absolute;left:0;top:0;width:${b.w + 0.4}px;height:${b.h + 0.4}px;transform-origin:0 0`;
    box.append(e);
    parts.push(e.animate([{ transform: `translate(${a.x}px, ${a.y}px) scale(${a.w / b.w}, ${a.h / b.h})`, backgroundColor: a.fill }, { transform: `translate(${b.x}px, ${b.y}px)`, backgroundColor: o.plain ?? b.fill }], { duration: 340, delay: 60 + nine * 14, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'both' }));
  });
  parts.push(move(box, [{ opacity: 1 }, { opacity: 0 }], 190, 430, 'linear')); // the copies fade to show the real ones
  o.hide.forEach((e) => parts.push(e.animate([{ opacity: 0 }, { opacity: 0, offset: 0.62 }, { opacity: 1, offset: 0.66 }, { opacity: 1 }], { duration: 640, fill: 'both' })));
  o.text?.forEach((t) => parts.push(arrive(t)));
  return run(o.stage, parts, () => box.remove());
}
