// The Land transition: the poster's pieces drop onto their real squares, and the mating piece grows into the result.
// It moves copies in a layer on top. The real screen underneath is complete and takes taps from the first moment.

type Matrix = { a: number; b: number; c: number; d: number; e: number; f: number };
/** Where a silhouette is. x, y: its top left corner before turning. s: scale. r: degrees. m: -1 when mirrored. */
export interface Pose { x: number; y: number; s: number; r: number; m: 1 | -1 }
export interface Flyer { d: string; fill: string; pose: Pose }
export interface Motion { finished: Promise<void>; finish(): void }

const DONE: Motion = { finished: Promise.resolve(), finish() {} };
const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const both = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

export function poseOf(q: Matrix): Pose {
  const m = q.a * q.d - q.b * q.c < 0 ? -1 : 1;
  return { x: q.e, y: q.f, s: Math.hypot(q.c, q.d), r: (Math.atan2(q.b * m, q.a * m) * 180) / Math.PI, m };
}
/** Part way from one place to another. A mirrored piece turns round late, when it is small, so it never looks paper-thin. */
export function between(a: Pose, b: Pose, t: number): string {
  const s = mix(a.s, b.s, t), r = mix(a.r, b.r, t);
  if (a.m === b.m) return `translate(${mix(a.x, b.x, t)}px, ${mix(a.y, b.y, t)}px) rotate(${r}deg) scale(${s * a.m}, ${s})`;
  const m = mix(a.m, b.m, Math.min(1, Math.max(0, (t - 0.7) / 0.25)));
  const x = mix(a.x + 100 * a.s * a.m, b.x + 100 * b.s * b.m, t) - 100 * s * m; // silhouettes are 200 wide, so 100 is the middle
  return `translate(${x}px, ${mix(a.y, b.y, t)}px) rotate(${r}deg) scale(${s * m}, ${s})`;
}
const path = (a: Pose, b: Pose) => Array.from({ length: 25 }, (_, i) => ({ transform: between(a, b, both(i / 24)) }));

/** Remember where these silhouettes are, before the screen changes. Works for poster art, board pieces and results. */
export function capture(paths: Iterable<SVGPathElement>, stage: Element): Flyer[] {
  const o = stage.getBoundingClientRect();
  return [...paths].map((p) => {
    const q = p.getScreenCTM()!, k = getComputedStyle(p);
    return { d: p.getAttribute('d')!, fill: k.fill, pose: poseOf({ a: q.a, b: q.b, c: q.c, d: q.d, e: q.e - o.left, f: q.f - o.top }) };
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
function flyer(svg: SVGSVGElement, f: Flyer) {
  const e = document.createElementNS(NS, 'path');
  e.setAttribute('d', f.d); e.setAttribute('fill-rule', 'evenodd');
  e.style.fill = f.fill; e.style.transformOrigin = '0 0'; e.style.transform = between(f.pose, f.pose, 0);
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

/**
 * Poster to board. Render the board screen first, then call this at once, in the same task.
 * from: capture() of the poster's pieces, taken before the change.
 * to: the matching pieces on the board, one for each. squares: all 64, a8 first. others: the rest of the pieces.
 * text: headline, small print and buttons. peek: the large piece above the board. pace: 0.5 after a reroll or replay.
 */
export function landOnBoard(o: { stage: HTMLElement; from: Flyer[]; to: SVGPathElement[]; squares: Element[]; others: Element[]; text?: Element[]; peek?: Element | null; pace?: number }): Motion {
  if (still()) return DONE;
  const k = o.pace ?? 1, box = layer(o.stage), svg = sheet(box), parts: Animation[] = [];
  const mid = (p: Pose) => p.x + 100 * p.s * p.m;
  const spots = capture(o.to, o.stage).sort((a, b) => a.pose.x - b.pose.x || a.pose.y - b.pose.y);
  // Leftmost to leftmost, so paths cross as little as possible. The layer keeps the poster's order, front piece on top.
  const order = o.from.map((_, i) => i).sort((a, b) => mid(o.from[a]!.pose) - mid(o.from[b]!.pose)), gap = Math.min(34, 200 / Math.max(1, o.from.length));
  o.from.forEach((f, i) => {
    const n = order.indexOf(i), spot = spots[n], e = flyer(svg, f);
    if (!spot) { parts.push(move(e, [{ opacity: 1 }, { opacity: 0 }], 200 * k)); return; }
    parts.push(e.animate(path(f.pose, spot.pose), { duration: 400 * k, delay: n * gap * k, fill: 'both' }), e.animate([{ fill: f.fill }, { fill: spot.fill }], { duration: 330 * k, delay: n * gap * k, easing: 'ease-in-out', fill: 'both' }));
  });
  o.to.forEach((p) => parts.push(p.animate([{ visibility: 'hidden' }, { visibility: 'hidden' }], { duration: (400 + o.from.length * gap) * k, fill: 'both' })));
  o.squares.forEach((s, i) => parts.push(move(s, [{ opacity: 0 }, { opacity: 1 }], 200 * k, (60 + ((i % 8) + (i >> 3)) * 9) * k)));
  o.others.forEach((p, i) => parts.push(pop(p, 190 * k, (330 + ((i * 7) % 16) * 9) * k)));
  o.text?.forEach((t) => parts.push(arrive(t, -18, 230 * k)));
  if (o.peek) parts.push(move(o.peek, [{ translate: '240px 0' }, { translate: '0 0' }], 260 * k, 300 * k));
  return run(o.stage, parts, () => box.remove());
}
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
