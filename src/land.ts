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
 * out of the art, in the background's colour: it keeps that colour until it is clear of its place, and then takes the
 * board's. alike: the piece is the same on both sides (pawn, rook, queen, king), so a mirrored one need not turn round.
 */
export interface Flyer { d: string; fill: string; rule?: string; c?: Point; pose: Pose; parts?: Part[]; plain?: string; cut?: boolean; alike?: boolean }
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
 * How a mirrored piece faces the other way on its way. late: it turns round late, when small (the mate, to the result).
 * keep: it keeps the first way, end: it faces the last way from the start, which for a piece alike on both sides (pawn,
 * rook, queen, king), mirrored about its middle, is the same picture, so it never turns at all. half: in one frame,
 * halfway (knight, bishop). Never squashed thin.
 */
export type Turn = 'late' | 'keep' | 'end' | 'half';
/**
 * Part way from one place to another. The middle of what is drawn (ca, cb) goes straight, and the piece turns and grows
 * about it, so a turned piece does not swing out and a mirrored one does not jump sideways.
 */
export function between(a: Pose, b: Pose, t: number, ca: Point = MID, cb: Point = ca, how: Turn = 'late', dx = 0): string {
  const { C, s, r, m, c } = poseAt(a, b, t, ca, cb, how);
  const o = centre({ x: 0, y: 0, s, r, m: 1 }, { x: c.x * m, y: c.y });
  return `translate(${C.x + dx - o.x}px, ${C.y - o.y}px) rotate(${r}deg) scale(${s * m}, ${s})`;
}
// Where the middle is, and the size, turn and facing, part way.
function poseAt(a: Pose, b: Pose, t: number, ca: Point, cb: Point, how: Turn) {
  const s = mix(a.s, b.s, t), r = mix(a.r, b.r, t);
  const m = a.m === b.m || how === 'keep' ? a.m : how === 'end' ? b.m : how === 'half' ? (t < 0.5 ? a.m : b.m) : mix(a.m, b.m, Math.min(1, Math.max(0, (t - 0.7) / 0.25)));
  const A = centre(a, ca), B = centre(b, cb);
  return { C: { x: mix(A.x, B.x, t), y: mix(A.y, B.y, t) }, s, r, m, c: { x: mix(ca.x, cb.x, t), y: mix(ca.y, cb.y, t) } };
}
const STEPS = 24;
// The keyframes of a way, at even times, eased. Turning round halfway takes no time: two keyframes at the same moment.
// dx: how far each keyframe moves sideways, to keep inside the window.
function path(a: Pose, b: Pose, ca?: Point, cb?: Point, how: Turn = 'late', dx: number[] = []): Keyframe[] {
  const out: Keyframe[] = [];
  for (let i = 0; i <= STEPS; i++) {
    const t = both(i / STEPS), offset = i / STEPS;
    if (how === 'half' && a.m !== b.m && i === STEPS / 2) out.push({ offset, transform: between(a, b, t, ca, cb, 'keep', dx[i]) });
    out.push({ offset, transform: between(a, b, t, ca, cb, how, dx[i]) });
  }
  return out;
}
// How far a way must move sideways at each keyframe so the box (in its own units) stays inside 0 to wide, or, where it
// started outside, comes in no slower than evenly.
function inside(a: Pose, b: Pose, ca: Point, cb: Point, how: Turn, box: DOMRect, wide: number): number[] {
  const ends = (t: number) => {
    const { C, s, r, m, c } = poseAt(a, b, t, ca, cb, how), q = (r * Math.PI) / 180;
    const xs = [box.x, box.x + box.width].flatMap((x) => [box.y, box.y + box.height].map((y) => C.x + (x - c.x) * s * m * Math.cos(q) - (y - c.y) * s * Math.sin(q)));
    return [Math.min(...xs), Math.max(...xs)] as const;
  };
  const [l0, r0] = ends(0), over0 = Math.max(0, 2 - l0), under0 = Math.max(0, r0 - wide + 2); // 2 px in, for the turn between keyframes
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const u = i / STEPS, t = both(u), [l, r] = ends(t), left = Math.max(0, 2 - l - over0 * (1 - t)), right = Math.max(0, r - wide + 2 - under0 * (1 - t));
    return left - right;
  });
}

/**
 * Where the stage stands once the page is back at its top: a new screen always opens there (router.ts), so what is
 * measured on a page scrolled down (a very small window) is still in its place after the change.
 */
export function stageBox(stage: Element): DOMRect {
  const r = stage.getBoundingClientRect();
  return new DOMRect(r.x, r.y + window.scrollY, r.width, r.height);
}

/** Remember where these silhouettes are, before the screen changes. Works for poster art, board pieces and results. */
export function capture(paths: Iterable<SVGPathElement>, stage: Element): Flyer[] {
  const o = stageBox(stage);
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
/**
 * Ends when every part ends, when finish() is called, or at the first tap or key press, which still counts as a tap.
 * Also when the window is resized: at once if it is narrower or wider (turned), or, given what it lands on, once the
 * layout has settled and that has moved or changed size. A change of height alone (the address bar showing or hiding)
 * that leaves it where it was lets it carry on.
 */
function run(stage: HTMLElement, parts: Animation[], clean: () => void, watch: Element[] = []): Motion {
  running.get(stage)?.finish();
  let over = false, tell: () => void;
  const finished = new Promise<void>((r) => (tell = r));
  const wide = innerWidth, where = () => watch.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }).flat();
  const was = where();
  const turned = () => {
    if (innerWidth !== wide || !watch.length) { end(); return; }
    // Two frames: the screen fits itself to the new height in the first.
    requestAnimationFrame(() => requestAnimationFrame(() => { if (where().some((v, i) => Math.abs(v - was[i]!) > 0.5)) end(); }));
  };
  const end = () => {
    if (over) return;
    over = true;
    parts.forEach((p) => p.cancel());
    clean();
    removeEventListener('pointerdown', end, true); removeEventListener('keydown', end, true); removeEventListener('resize', turned);
    tell();
  };
  addEventListener('pointerdown', end, true); addEventListener('keydown', end, true);
  addEventListener('resize', turned);
  void Promise.allSettled(parts.map((p) => p.finished)).then(end);
  const me = { finished, finish: end };
  running.set(stage, me);
  return me;
}
const move = (e: Element, frames: Keyframe[], duration: number, delay = 0, easing = 'cubic-bezier(.2,.8,.2,1)') => e.animate(frames, { duration, delay, easing, fill: 'both' });
// A filled box (a main button, a slot of the tray): its colour would pass through a muddy one between it and the
// background if it faded, so it goes or comes in one step, and only its label fades.
const filled = (e: Element) => e instanceof HTMLElement && !/^(transparent|rgba\(.*,\s*0\))$/.test(getComputedStyle(e).backgroundColor);
const clear = (c: string) => c.replace(/^rgba?\(([^,]+),([^,]+),([^,)]+).*$/, 'rgba($1,$2,$3, 0)');
// How each part of e fades, by `fade` (opacity, from 1 to 0, for an element that is not a box), or for a box, by `box`
// (its label's colour, from clear to its own) and `show` (all of it at once). Only what holds a box, or art, is split.
// keep: parts that do neither, left to go on their own (the roster's pieces, each as its copy sets off).
function split(e: Element, art: Element[], fade: (e: Element) => Animation, box: (e: Element) => Animation[], step: (e: Element) => Animation, out: Animation[], keep: Element[] = []) {
  if (keep.includes(e)) return;
  if (art.includes(e)) out.push(step(e));
  else if (filled(e)) out.push(...box(e));
  else if ([...art, ...keep].some((a) => e.contains(a)) || [...e.querySelectorAll('*')].some(filled)) [...e.children].forEach((c) => split(c, art, fade, box, step, out, keep));
  else out.push(fade(e));
}
// Words drop in (or come up, dy > 0), fading in. A filled box among them moves with them and is there in one step when
// its label, which fades in, is half shown.
function arrive(e: Element, dy = -18, delay = 230, duration = 220): Animation[] {
  const t = { duration, delay, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both' as const }, from = { translate: `0 ${dy}px` }, to = { translate: '0 0' };
  if (!filled(e) && ![...e.querySelectorAll('*')].some(filled)) return [e.animate([{ opacity: 0, ...from }, { opacity: 1, ...to }], t)];
  const out = [e.animate([from, to], t)];
  split(e, [], (c) => c.animate([{ opacity: 0 }, { opacity: 1 }], t), (c) => {
    const ink = getComputedStyle(c).color;
    // The box is there in one step when its label is half shown: on the label's own timing.
    return [c.animate([{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1, offset: 0.5 }, { opacity: 1 }], t), c.animate([{ color: clear(ink) }, { color: ink }], t)];
  }, (c) => c.animate([{ opacity: 0 }, { opacity: 1 }], t), out);
  return out;
}

/** A copy of something that is about to go, in its place in the stage, without the given parts. It never takes a tap. */
export function hold(stage: HTMLElement, thing: HTMLElement, without: Element[] = []): HTMLElement {
  const a = stageBox(stage), r = thing.getBoundingClientRect(), box = document.createElement('div');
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

/** When square i of a board cols wide changes, in ms at full pace: corner to corner, from the top left, 9 ms apart. */
export const wave = (i: number, cols: number) => 120 + ((i % cols) + Math.floor(i / cols)) * 9;
// How near two straight ways come: 0 where they cross.
function near(p: Point, q: Point, r: Point, s: Point): number {
  const d = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  if (d(p, q, r) * d(p, q, s) < 0 && d(r, s, p) * d(r, s, q) < 0) return 0;
  const to = (a: Point, b: Point, c: Point) => { // from c to the way a b
    const l = (b.x - a.x) ** 2 + (b.y - a.y) ** 2, u = l ? Math.max(0, Math.min(1, ((c.x - a.x) * (b.x - a.x) + (c.y - a.y) * (b.y - a.y)) / l)) : 0;
    return Math.hypot(a.x + u * (b.x - a.x) - c.x, a.y + u * (b.y - a.y) - c.y);
  };
  return Math.min(to(p, q, r), to(p, q, s), to(r, s, p), to(r, s, q));
}
const far2 = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

// The lowest point of a box (in its own units) at a pose.
function lowest(p: Pose, b: DOMRect): number {
  return Math.max(...[[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].map(([x, y]) => centre(p, { x: x!, y: y! }).y));
}

/**
 * Poster to board. Render the board screen first, then call this at once, in the same task.
 * from: the poster's pieces, from capture() or built from it, taken before the change, in the order they are drawn.
 * to: the matching pieces on the board, one for each. squares: all 64, a8 first. others: the rest of the pieces.
 * text: headline, small print and buttons, which drop in; rise: those under the board, which come up from below. peek: the large piece above the board; peekFrom: the x, in the window, its
 * left edge starts at (the board's edge held sideways; past the stage by default). pace: 0.5 after a reroll or replay.
 * held: hold() of the poster without the pieces that travel: its words, which fade, and the rest of its art (art, inside
 * held), which goes in one step as they have faded, so it never passes through a colour between it and the background.
 * ground: the line the poster's art stood on, in the stage. Nothing of a poster piece shows below it, or below its own
 * foot, until it moves, and that line goes down with it to its square.
 *
 * Each piece goes to the square of the same place from the left, then pairs whose ways would cross, or nearly, swap
 * squares, so no two ways cross. They leave in the order they are drawn, the top one first.
 */
export function landOnBoard(o: { stage: HTMLElement; from: Flyer[]; to: SVGPathElement[]; squares: Element[]; others: Element[]; text?: Element[]; rise?: Element[]; peek?: Element | null; peekFrom?: number; pace?: number; held?: HTMLElement; art?: Element[]; ground?: number }): Motion {
  if (still()) return DONE;
  const k = o.pace ?? 1, box = layer(o.stage), parts: Animation[] = [], T = 400 * k, N = o.from.length;
  if (o.held) { box.append(o.held); parts.push(...letGo(o.held, o.art ?? [], 120 * k)); }
  const svg = sheet(box);

  const at = (f: Flyer) => centre(f.pose, f.c);
  const spots = capture(o.to, o.stage).map((f, i) => ({ ...f, square: behind(o.to[i]!) }));
  const byX = <T extends Flyer>(list: T[]) => list.map((_, i) => i).sort((a, b) => at(list[a]!).x - at(list[b]!).x || at(list[a]!).y - at(list[b]!).y || b - a);
  const pair: number[] = [], fx = byX(o.from), sx = byX(spots);
  fx.forEach((f, j) => { pair[f] = sx[j]!; });
  for (let again = true, rounds = 0; again && rounds < 200; rounds++) {
    again = false;
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      const a = spots[pair[i]!], b = spots[pair[j]!];
      if (!a || !b) continue;
      const p = at(o.from[i]!), q = at(o.from[j]!), A = at(a), B = at(b);
      // Crossing, or passing within 6 px: swap, where that makes the ways shorter in all (so it always comes to an end).
      if (near(p, A, q, B) < 6 && far2(p, B) + far2(q, A) < far2(p, A) + far2(q, B) - 0.01) { [pair[i], pair[j]] = [pair[j]!, pair[i]!]; again = true; }
    }
  }
  const gap = Math.min(34, 200 / Math.max(1, N));
  const boxes: ((ms: number) => [number, number, number, number] | null)[] = []; // where each piece is, ms after the start
  o.from.forEach((f, i) => {
    const spot = spots[pair[i]!], delay = (N - 1 - i) * gap * k, time = { duration: T, delay, fill: 'both' as const };
    const shapes: Part[] = f.parts ?? [{ d: f.d, fill: f.fill, rule: f.rule ?? 'nonzero' }];
    const g = document.createElementNS(NS, 'g'), as = document.createElementNS(NS, 'g');
    g.append(as); svg.append(g);
    as.style.transformOrigin = '0 0';
    const drawn = shapes.map((p) => flyer(as, { ...f, ...p }));
    if (!spot) { parts.push(move(g, [{ opacity: 1 }, { opacity: 0 }], 200 * k)); return; }
    const from = turn(f.pose, spot.pose, at(spot).x - at(f).x);
    const b = drawn.reduce((x, e, j) => (shapes[j]!.d.length > shapes[x]!.d.length ? j : x), 0), box0 = (drawn[b] as SVGPathElement).getBBox();
    const wide = o.stage.getBoundingClientRect().width, cut: Turn = f.alike ? 'keep' : 'half', dx = inside(from, spot.pose, f.c ?? MID, spot.c ?? MID, cut, box0, wide);
    const frames = path(from, spot.pose, f.c, spot.c, cut, dx);
    boxes.push((ms) => {
      const u = (ms - delay) / T;
      if (u >= 1) return null;
      const t = both(Math.max(0, u)), { C, s: z, r, m, c } = poseAt(from, spot.pose, t, f.c ?? MID, spot.c ?? MID, cut), q = (r * Math.PI) / 180;
      const d = dx[Math.max(0, Math.min(STEPS, Math.round(u * STEPS)))] ?? 0;
      const pts = [box0.x, box0.x + box0.width].flatMap((x) => [box0.y, box0.y + box0.height].map((y) => [
        C.x + d + (x - c.x) * z * m * Math.cos(q) - (y - c.y) * z * Math.sin(q), C.y + (x - c.x) * z * m * Math.sin(q) + (y - c.y) * z * Math.cos(q)]));
      return [Math.min(...pts.map((p) => p[0]!)), Math.min(...pts.map((p) => p[1]!)), Math.max(...pts.map((p) => p[0]!)), Math.max(...pts.map((p) => p[1]!))];
    });
    const A = at(f), B = at(spot), far = Math.hypot(B.x - A.x, B.y - A.y) + 100 * Math.abs(spot.pose.s - f.pose.s);
    // When it has moved px: its edges (far, with its change of size), or its middle (gone, clear of its place). A share of time.
    const moved = (px: number, by = far) => Math.max(1, Array.from({ length: STEPS + 1 }, (_, j) => j).findIndex((j) => both(j / STEPS) * by >= px)) / STEPS;
    // Colour. A cut-out keeps the background's until it is 12 px clear of its place or the squares begin to change at
    // 120 ms, whichever is first (even if it has not left yet), then takes the board's in one step: never see-through,
    // never a grey between, never a hole in changed squares. Any other piece changes colour once it is small, so no
    // large piece is ever a colour between (navy and orange-red pass through maroon, black and orange-red through brown).
    const end = (p: Part) => (p.to === 'square' ? spot.square : spot.fill);
    const small = (Array.from({ length: STEPS + 1 }, (_, j) => j).find((j) => mix(f.pose.s, spot.pose.s, both(j / STEPS)) <= 1.4 * spot.pose.s) ?? STEPS) / STEPS;
    let start = Math.min(0.9, Math.max(0.55, small)), length = Math.max(0.9, start + 0.1) - start, easing = 'ease-in-out';
    if (f.cut) { start = (Math.min(delay + moved(12, Math.hypot(B.x - A.x, B.y - A.y)) * T, 120 * k) - delay) / T; length = 16 / 400; easing = 'steps(1, start)'; }
    const paint = (e: SVGElement, a: string, b: string) => { if (a !== b) parts.push(e.animate([{ fill: a }, { fill: b }], { duration: length * T, delay: delay + start * T, easing, fill: 'both' })); };
    drawn.forEach((e, j) => { e.style.transform = ''; paint(e, shapes[j]!.fill, end(shapes[j]!)); });
    parts.push(as.animate(frames, time));
    if (f.plain === undefined) return;
    // Once it has moved 2 px it is the board's own silhouette, no longer cut to fit the poster.
    // In its own untransformed group, like the cut copy: a clip is drawn in the space of the element that has it.
    const wrap = document.createElementNS(NS, 'g'), one = document.createElementNS(NS, 'g'), plain = flyer(one, { ...f, d: f.plain });
    plain.style.transform = ''; one.style.transformOrigin = '0 0';
    wrap.append(one); svg.append(wrap);
    paint(plain, f.fill, spot.fill);
    const swap = moved(2), until = (a: number, b: number) => [{ opacity: a }, { opacity: a, offset: swap }, { opacity: b, offset: swap }, { opacity: b }];
    parts.push(one.animate(path(from, spot.pose, f.c, spot.c, f.alike ? 'end' : 'half', dx), time), g.animate(until(1, 0), time), one.animate(until(0, 1), time));
    // The line below which nothing shows: the ground, or its own foot if higher, going down with it to where it lands.
    // A piece that turns over is never cut: its box, turned, may reach lower on the way.
    const pb = plain.getBBox(), foot0 = Math.min(o.ground ?? Infinity, lowest(from, pb)), foot1 = lowest(spot.pose, pb) + 0.5;
    const turning = Math.abs(from.r - spot.pose.r) > 1, R = Math.hypot(pb.width, pb.height) / 2;
    const clip = document.createElementNS(NS, 'clipPath'), rect = document.createElementNS(NS, 'rect');
    clip.id = `land-ground-${++grounds}`;
    Object.entries({ x: -1e4, y: -2e4, width: 3e4, height: 2e4 }).forEach(([a2, v]) => rect.setAttribute(a2, String(v)));
    clip.append(rect); svg.append(clip);
    g.setAttribute('clip-path', `url(#${clip.id})`); wrap.setAttribute('clip-path', `url(#${clip.id})`);
    parts.push(rect.animate(Array.from({ length: STEPS + 1 }, (_, j) => {
      const t = both(j / STEPS), y = mix(foot0, foot1, t);
      return { transform: `translateY(${turning ? Math.max(y, mix(A.y, B.y, t) + R * mix(f.pose.s, spot.pose.s, t)) : y}px)` };
    }), time));
  });
  o.to.forEach((p) => parts.push(p.animate([{ visibility: 'hidden' }, { visibility: 'hidden' }], { duration: (400 + N * gap) * k, fill: 'both' })));
  // The squares come in from the background, diagonally, once the poster has gone, each in one step, so no colour between
  // the two ever shows (blue on yellow would pass through grey). Never see-through: each reaches a pixel under the next,
  // and two see-through squares would show that as a line.
  const base = o.squares[0] ? behind(o.squares[0]) : 'transparent';
  o.squares.forEach((s, i) => parts.push(move(s, [{ backgroundColor: base }, { backgroundColor: getComputedStyle(s).backgroundColor }], 200 * k, wave(i, 8) * k, 'steps(1, start)')));
  o.others.forEach((p, i) => parts.push(pop(p, 190 * k, (330 + ((i * 7) % 16) * 9) * k)));
  // Words and buttons, all at once, at 380 ms, or once the last piece is past them if one is not (held sideways, the
  // pieces cross the column of words on their way to the board, and the words can wait until about 520 ms).
  const st = o.stage.getBoundingClientRect(), words = [...(o.text ?? []).map((e) => [e, -18] as const), ...(o.rise ?? []).map((e) => [e, 18] as const)];
  const spans = words.map(([e, dy]) => { const r = e.getBoundingClientRect(); return [r.left - st.left, r.top - st.top + Math.min(0, dy), r.right - st.left, r.bottom - st.top + Math.max(0, dy)]; });
  let clear = 380 * k;
  for (let ms = 380 * k; ms < (400 + N * gap) * k; ms += 4) {
    if (boxes.some((b) => { const q = b(ms); return q && spans.some((w) => q[0] < w[2]! && q[2] > w[0]! && q[1] < w[3]! && q[3] > w[1]!); })) clear = ms + 4;
  }
  words.forEach(([e, dy]) => parts.push(...arrive(e, dy, clear, 220 * k)));
  if (o.peek) {
    const far = Math.max(240, (o.peekFrom ?? o.stage.getBoundingClientRect().right) - o.peek.getBoundingClientRect().left);
    // Not held there once in: held, it is drawn apart, and its edges would shade differently from the still screen's.
    parts.push(o.peek.animate([{ translate: `${far}px 0` }, { translate: '0 0' }], { duration: 260 * k, delay: 300 * k, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }));
  }
  return run(o.stage, parts, () => box.remove(), [o.squares[0], o.squares[o.squares.length - 1]].filter((e): e is Element => !!e));
}
let grounds = 0;
// The words of a held screen fade by ms. Its art (inside it) goes in one step at ms: a poster's tiles and stripes would
// pass through a muddy colour on the way to the background (Sky's stripes through pink-grey). A filled box (a main
// button) goes in one step when its label, which fades with the words, is half gone, at ms / 2. keep: left as they are.
function letGo(held: HTMLElement, art: Element[], ms: number, keep: Element[] = []): Animation[] {
  const out: Animation[] = [], away = [{ opacity: 1 }, { opacity: 0 }], step = (e: Element) => e.animate(away, { duration: ms, easing: 'steps(1, end)', fill: 'both' });
  split(held, art, (e) => e.animate(away, { duration: ms, fill: 'both' }), (e) => {
    const ink = getComputedStyle(e).color;
    return [e.animate([{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }], { duration: ms, fill: 'both' }), e.animate([{ color: ink }, { color: clear(ink) }], { duration: ms, fill: 'both' })];
  }, step, out, keep);
  return out;
}
function pop(p: Element, ms: number, delay: number, away = false) {
  (p as SVGElement).style.transformBox = 'fill-box'; (p as SVGElement).style.transformOrigin = 'center';
  const f = [{ scale: '0' }, { scale: '1' }];
  return p.animate(away ? f.reverse() : f, { duration: ms, delay, easing: away ? 'ease-in' : 'cubic-bezier(.3,1.4,.6,1)', fill: 'both' });
}

/** Call before leaving the board. Keeps a copy of it to fade, without the two pieces that go on to the result. */
export function holdBoard(stage: HTMLElement, board: HTMLElement, win: SVGPathElement, king: SVGPathElement) {
  const a = stageBox(stage), b = board.getBoundingClientRect(), [w, k] = capture([win, king], stage) as [Flyer, Flyer];
  win.dataset.gone = ''; king.dataset.gone = '';
  const copy = board.cloneNode(true) as HTMLElement;
  delete win.dataset.gone; delete king.dataset.gone;
  copy.querySelectorAll('[data-gone]').forEach((e) => e.remove());
  copy.inert = true; // ids stay, in case styles use them: the copy lives for a third of a second
  copy.style.cssText += `;position:absolute;margin:0;left:${b.left - a.left}px;top:${b.top - a.top}px;width:${b.width}px;height:${b.height}px`;
  return { copy, win: w, king: k };
}
/**
 * Checkmate to result. Render the result screen first, then call this at once. win and king: their paths in the result.
 * text: words that drop in (the date row); rise: those that come up from below (headline, note, buttons). words: hold()
 * of the board screen without the board and its large piece, which fades. peek: hold() of that large piece in a box cut
 * to where it stood, which slides off to the right. alike: the mating piece is the same on both sides.
 *
 * The mating piece grows from its square into the result from 90 ms, and the king falls from his from 210 ms. A piece
 * that changes colour does so while still small, as on the way to the board. The old background goes in one step at
 * 200 ms, once the large piece above the board has slid off, and the board's squares one by one from 214 to 340 ms. The
 * words come once the moving pieces are clear of them, from 300 ms: on a loss, where they pass over the headline, 544.
 */
export function growToResult(o: { stage: HTMLElement; held: ReturnType<typeof holdBoard>; win: SVGPathElement; king: SVGPathElement; text?: Element[]; rise?: Element[]; words?: HTMLElement; peek?: HTMLElement; alike?: boolean }): Motion {
  if (still()) return DONE;
  const box = layer(o.stage), parts: Animation[] = [], OFF = 200; // ms: the large piece above the board has slid off
  if (o.words) {
    // The old background stays whole until the large piece above the board has slid off, which on a loss is often in
    // the new background's colour, and then is gone in one step, so the change to a loss's colours never passes through
    // a muddy colour between. The words fade on it by 120 ms.
    box.append(o.words);
    const page = o.words.firstElementChild as HTMLElement | null, was = document.createElement('div');
    const old = page ? getComputedStyle(page).backgroundColor : 'transparent';
    was.style.cssText = `position:absolute;inset:0;background:${old}`;
    // The footer stands below the stage: it keeps the old colours for as long, and changes in the same step.
    const foot = document.querySelector<HTMLElement>('.site-footer');
    if (page && foot) {
      const kept = { backgroundColor: old, color: getComputedStyle(page).color };
      parts.push(foot.animate([kept, kept], { duration: OFF }));
    }
    if (page) page.style.background = 'none';
    box.prepend(was);
    parts.push(was.animate([{ opacity: 1 }, { opacity: 0 }], { duration: OFF, easing: 'steps(1, end)', fill: 'both' }));
    parts.push(...letGo(o.words, [], 120));
  }
  box.append(o.held.copy);
  // The board, fully there while the background changes. Its pieces fade on their squares from 120 ms, and then the
  // squares go in one step each, corner to corner, the way they came reversed: never a colour between, nothing see-through.
  const squares = [...o.held.copy.children] as HTMLElement[], cols = Math.round(Math.sqrt(squares.length)) || 1;
  const gone = (i: number) => 340 - (wave(i, cols) - 120), first = gone(squares.length - 1); // 340 ms for the top left, 214 for the bottom right
  squares.forEach((s, i) => {
    parts.push(s.animate([{ opacity: 1 }, { opacity: 0 }], { duration: gone(i), easing: 'steps(1, end)', fill: 'both' }));
    [...s.children].forEach((e) => parts.push(move(e, [{ opacity: 1 }, { opacity: 0 }], first - 120, 120, 'ease-in-out')));
    // The last move's ring goes with the pieces, so none stays on an emptied square.
    parts.push(s.animate([{ opacity: 1 }, { opacity: 0 }], { pseudoElement: '::after', duration: first - 120, delay: 120, easing: 'ease-in-out', fill: 'both' }));
  });
  if (o.peek) {
    box.append(o.peek);
    const art = o.peek.firstElementChild as HTMLElement | null, far = o.peek.getBoundingClientRect().right - (art?.getBoundingClientRect().left ?? 0);
    if (art) parts.push(move(art, [{ translate: '0 0' }, { translate: `${Math.max(0, far)}px 0` }], OFF, 0, 'ease-in'));
  }
  const svg = sheet(box), [w, k] = capture([o.win, o.king], o.stage) as [Flyer, Flyer];
  const moving: { at(ms: number): Box | null; end: Box }[] = [];
  const fly = (from: Flyer, to: Flyer, ms: number, delay: number, how: Turn) => {
    const e = flyer(svg, from), a = turn(from.pose, to.pose, centre(to.pose, to.c).x - centre(from.pose, from.c).x), bb = e.getBBox();
    parts.push(e.animate(path(a, to.pose, from.c, to.c, how), { duration: ms, delay, fill: 'both' }));
    const t = tint(from.pose.s, to.pose.s);
    if (from.fill !== to.fill) parts.push(e.animate([{ fill: from.fill }, { fill: to.fill }], { duration: t.length * ms, delay: delay + t.start * ms, easing: 'ease-in-out', fill: 'both' }));
    const where = (t: number) => boxAt(a, to.pose, from.c ?? MID, to.c ?? MID, how, bb, t);
    moving.push({ at: (now) => { const u = (now - delay) / ms; return u >= 1 ? null : where(both(Math.max(0, u))); }, end: where(1) });
  };
  fly(o.held.win, w, 480, 90, o.alike ? 'end' : 'half'); fly(o.held.king, k, 420, 210, 'end');
  for (const p of [o.win, o.king]) parts.push(p.animate([{ visibility: 'hidden' }, { visibility: 'hidden' }], { duration: 630, fill: 'both' }));
  const st = o.stage.getBoundingClientRect(), words = [...(o.text ?? []).map((e) => [e, -18] as const), ...(o.rise ?? []).map((e) => [e, 18] as const)];
  const spans: Span[] = words.map(([e, dy]) => {
    const r = e.getBoundingClientRect(), top = Math.max(r.top, lettersTop(e));
    // Only the date row lets a piece end among its words: the large piece reaches up between them.
    return { box: [r.left - st.left, top - st.top + Math.min(0, dy), r.right - st.left, r.bottom - st.top + Math.max(0, dy)], among: dy < 0 };
  });
  const at = clearAt(moving, spans, 300, 630);
  words.forEach(([e, dy]) => parts.push(...arrive(e, dy, at, 220)));
  return run(o.stage, parts, () => box.remove(), [o.win, o.king]);
}
/** left, top, right, bottom. */
export type Box = [number, number, number, number];
/** Words that wait for the pieces. among: a piece may end among them (the date row), and then they do not wait for it. */
export interface Span { box: Box; among?: boolean }
// Where the letters of a headline drawn in an svg begin: at its own y, not at the top of its box, which is the line box
// of the type, well above the letters.
function lettersTop(e: Element): number {
  const svg = e instanceof SVGGraphicsElement ? e.ownerSVGElement : null, y = e.getAttribute('transform')?.match(/translate\(\s*[-\d.e]+[\s,]+([-\d.e]+)/)?.[1];
  const m = svg?.getScreenCTM();
  return m && y !== undefined ? m.f + m.d * Number(y) : -Infinity;
}
// Where the box bb (in its own units) of a piece is, part way (t, eased) from a to b.
function boxAt(a: Pose, b: Pose, ca: Point, cb: Point, how: Turn, bb: DOMRect, t: number): Box {
  const { C, s, r, m, c } = poseAt(a, b, t, ca, cb, how), q = (r * Math.PI) / 180;
  const pts = [bb.x, bb.x + bb.width].flatMap((x) => [bb.y, bb.y + bb.height].map((y) => [
    C.x + (x - c.x) * s * m * Math.cos(q) - (y - c.y) * s * Math.sin(q), C.y + (x - c.x) * s * m * Math.sin(q) + (y - c.y) * s * Math.cos(q)] as const));
  return [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
}
const meets = (q: Box, w: Box) => q[0] < w[2] && q[2] > w[0] && q[1] < w[3] && q[3] > w[1];
/**
 * The first moment, from `from` ms, at which no moving piece covers any of the spans, at most `until`. In a span marked
 * among, a piece whose box where it ends already meets it (the large piece reaching up between the words of the date
 * row) is not passing it, so that span does not wait for it.
 */
export function clearAt(moving: { at(ms: number): Box | null; end: Box }[], spans: Span[], from: number, until: number): number {
  let clear = from;
  for (let ms = from; ms < until; ms += 4) {
    if (moving.some((b) => { const q = b.at(ms); return q && spans.some((w) => !(w.among && meets(b.end, w.box)) && meets(q, w.box)); })) clear = ms + 4;
  }
  return Math.min(clear, until);
}
/**
 * When a growing piece changes colour, as shares of its way: while it is still small, up to 1.4 times its first size, so
 * it is never large and a colour between; at least a tenth of its way.
 */
export function tint(from: number, to: number): { start: number; length: number } {
  let small = 0;
  while (small < STEPS && mix(from, to, both((small + 1) / STEPS)) <= 1.4 * from) small++;
  return { start: 0, length: Math.max(0.1, small / STEPS) };
}

/** drawn: part of a drawing (a poster's tile), which is not on whole pixels as boxes of the page are. */
export interface Tile { x: number; y: number; w: number; h: number; fill: string; drawn?: boolean }
/** Where these boxes are and their colour, inside the stage. */
export function boxes(list: Iterable<Element>, stage: Element): Tile[] {
  const o = stageBox(stage);
  return [...list].map((e) => { const r = e.getBoundingClientRect(), k = getComputedStyle(e); return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height, fill: e instanceof SVGElement ? k.fill : k.backgroundColor }; });
}
/** Cut the poster's 9 tiles into the 36 squares they become. */
export const quarters = (nine: Tile[]): Tile[] => Array.from({ length: 36 }, (_, i) => {
  const col = i % 6, row = Math.floor(i / 6), t = nine[(row >> 1) * 3 + (col >> 1)]!;
  return { ...t, x: t.x + ((col % 2) * t.w) / 2, y: t.y + ((row % 2) * t.h) / 2, w: t.w / 2, h: t.h / 2 };
});

/** Sundays: how long each part of turnTiles takes, in ms. A group is a poster tile and the four squares it becomes. */
export const SUNDAY = { gap: 12, away: 90, move: 340, come: 120, fly: 90, flight: 380 };
/** When the copies of turnTiles set off, all together, in ms: the last group's things have turned away. */
export const SUNDAY_GO = 8 * SUNDAY.gap + SUNDAY.away;
/** When turnTiles ends, in ms: the copies have landed, all together, and what is on them has turned in. */
export const SUNDAY_END = SUNDAY_GO + SUNDAY.move + SUNDAY.come;
/** How far, in px, a moving copy of a square reaches under the next ones at least, at either end. */
export const REACH = 1.5;
/** A copy of a drawing in its place in the stage with only the nine tiles, in its order. tiles: the nine tile paths. on:
 *  what is on each tile, in a group of its own after its path, which turns over in place (its transform-origin, in the
 *  drawing's units, set); null where nothing is. A tile's group may have a transform: where it is drawn now. */
export interface Drawn { el: Element; tiles: Element[]; on?: (SVGGElement | null)[] }
/** The group (poster tile) of square i of the 6 x 6 board, in reading order. */
export const groupOf = (i: number) => (Math.floor(i / 6) >> 1) * 3 + ((i % 6) >> 1);
/** Something on a square, in a box of its own in the stage, which turns over: away as it goes, or in. It shrinks to, or
 *  grows from, nothing about the middle of the box: what is drawn in its svg, about the middle of the svg's view box. */
export interface Over { el: HTMLElement; group: number }
/**
 * Sundays, both ways. To the board: from quarters(poster tiles) to boxes(squares), with plain set, so every square
 * travels dark alike and nothing shows where a piece is hiding. To the result: from boxes(squares) to quarters(lit tiles).
 *
 * Group by group, in tile order, 12 ms apart: what is on the old tile or squares turns away (away, 90 ms), and then its
 * four copies take plain in one step. Once the last group has, all 36 copies move together to their new places (340 ms),
 * so none ever parts from the one beside it, and land together, each taking its new colour in one step, and what is on
 * them turns in (come, 120 ms), or for a drawing (drawn.on), in it. No colour is ever a mix of two. Each copy is laid out at its square, on the page, and
 * moved from or to its tile's quarter by a transform alone, so it is exactly the square at that end. hide: the real tiles
 * or squares and what is on them, shown all at once at the end, where the copies are exactly them. held: hold() of the
 * old screen without what travels, whose words fade by 120 ms, and whose art (art, inside it) goes in one step then. fly:
 * pieces that travel (the roster into the tray), each taking its new colour in one step as it sets off, and each box
 * shown in one step as its piece lands. peek: the large figure, which slides in from the right; peekOut: a hold() of the
 * old one in a box cut to where it stood, which slides off to the right. text and rise: words that drop in or come up,
 * once the moving copies and pieces are clear of them, from 300 ms. drawn: a copy of the tiles' drawing in its place,
 * shown instead of the copies while they rest at the tile's end, so its first or last frame is the drawing's own; a tile
 * of it still sliding in goes on to its place by 186 ms. fly.left: the old screen's own pieces, each hidden in one step
 * as its copy sets off, which until then is hidden; nothing else of the held screen fades or goes with them.
 */
export function turnTiles(o: {
  stage: HTMLElement; from: Tile[]; to: Tile[]; hide: Element[]; text?: Element[]; rise?: Element[]; plain?: string;
  held?: HTMLElement; art?: Element[]; away?: Over[]; come?: Over[]; fly?: { from: Flyer[]; to: SVGPathElement[]; boxes: Element[]; left?: Element[] };
  peek?: Element | null; peekOut?: HTMLElement; drawn?: Drawn;
}): Motion {
  if (still()) return DONE;
  const { gap, away, move: M, come: C } = SUNDAY, GO = SUNDAY_GO, LAND = GO + M, END = SUNDAY_END, box = layer(o.stage), parts: Animation[] = [];
  if (o.held) { box.append(o.held); parts.push(...letGo(o.held, o.art ?? [], 120, o.fly?.left)); }
  if (o.peekOut) {
    box.append(o.peekOut);
    const art = o.peekOut.firstElementChild as HTMLElement | null, far = o.peekOut.getBoundingClientRect().right - (art?.getBoundingClientRect().left ?? 0);
    // By left, not translate: a box of the page whose translate is animated is drawn apart, and shades its edges
    // differently from the still screen's in the first frame.
    const x = parseFloat(art?.style.left ?? '') || 0;
    if (art) parts.push(move(art, [{ left: `${x}px` }, { left: `${x + Math.max(0, far)}px` }], 200, 0, 'ease-in'));
  }
  // The tiles, their copies and what is on them. At the end the real ones are shown, exactly where these are, and these
  // go, even while words are still coming in: drawn twice, every shaded edge would darken.
  const on = document.createElement('div');
  on.style.cssText = 'position:absolute;inset:0';
  box.append(on);
  parts.push(on.animate([{ visibility: 'visible' }, { visibility: 'hidden' }], { duration: 1, delay: END, easing: 'steps(1, start)', fill: 'forwards' }));
  const ease = 'cubic-bezier(.65,0,.35,1)';
  // Shrinks to nothing, or grows from it, evenly, where it stands: never squashed thin. What is drawn in it turns, by
  // the scale property, so it is drawn as the still screen draws it in the first and last frames; a box of the page
  // with an animated transform is drawn apart and shades its edges differently.
  const turnOver = (f: Over, at: number, ms: number, out: boolean) => {
    const k = out ? [{ scale: '1' }, { scale: '0' }] : [{ scale: '0' }, { scale: '1' }], easing = out ? 'ease-in' : 'cubic-bezier(.2,.8,.2,1)';
    const svg = f.el.querySelector(':scope > svg'), vb = svg instanceof SVGSVGElement ? svg.viewBox.baseVal : null;
    if (svg && vb?.width) {
      // In a group of its own: an origin would move a transform it has itself (a piece is placed by one).
      const g = document.createElementNS(NS, 'g');
      g.append(...svg.childNodes); svg.append(g);
      g.style.transformBox = 'view-box'; g.style.transformOrigin = `${vb.x + vb.width / 2}px ${vb.y + vb.height / 2}px`;
      parts.push(move(g, k, ms, at, easing));
      return;
    }
    if (!f.el.style.transformOrigin) f.el.style.transformOrigin = 'center';
    parts.push(move(f.el, k, ms, at, easing));
  };
  // The tiles at rest, as drawn (drawn: a copy of the drawing with only the nine tiles, in its place), so every edge
  // shades the same pixels: the copies are boxes of the page, whose edges are on whole pixels. They change over as the
  // copies set off, all one colour then, or as they land, when the colours change in one step anyway.
  const toTiles = o.from[0]?.drawn ? false : true, flip = (toTiles ? GO + M : GO) / END;
  // By visibility, not opacity: an element whose opacity is animated is drawn apart, and its edges shade differently.
  // Not held past the end, so they take the hidden of the layer then.
  const by = (v: [number, number]) => { const k = v.map((n) => (n ? 'visible' : 'hidden')); return [{ visibility: k[0], offset: 0 }, { visibility: k[0], offset: flip }, { visibility: k[1], offset: flip }, { visibility: k[1], offset: 1 }]; };
  if (o.drawn) {
    // Under the held screen, as the drawing was under what is drawn after it (held sideways, the words are on the tiles).
    const under = document.createElement('div');
    under.style.cssText = 'position:absolute;inset:0';
    box.insertBefore(under, o.held?.parentElement === box ? o.held : on);
    parts.push(under.animate([{ visibility: 'visible' }, { visibility: 'hidden' }], { duration: 1, delay: END, easing: 'steps(1, start)', fill: 'forwards' }));
    under.append(o.drawn.el);
    parts.push(o.drawn.el.animate(by(toTiles ? [0, 1] : [1, 0]), { duration: END, fill: 'backwards' }));
    if (!toTiles && o.plain) o.drawn.tiles.forEach((t, g) => {
      const was = getComputedStyle(t).fill, at = (g * gap + away) / END;
      if (was !== o.plain) parts.push(t.animate([{ fill: was }, { fill: was, offset: at }, { fill: o.plain!, offset: at }, { fill: o.plain! }], { duration: END, fill: 'both' }));
    });
    // A tile still sliding in goes on to its place, there as the copies set off from it. By an animated transform, as it
    // slid, which draws its edges as they were drawn then.
    if (!toTiles) o.drawn.tiles.forEach((t) => {
      const g = t.parentElement as SVGGElement | null, shift = g?.style.transform;
      if (g && shift && shift !== 'none') parts.push(move(g, [{ transform: shift }, { transform: 'none' }], GO));
    });
    // What is on each tile turns over in place in the drawing, in the drawing's order: away group by group, or in as the
    // copies land. By the scale property, not transform: an animated transform draws the edges of what is in a drawing a
    // little differently from the still drawing.
    o.drawn.on?.forEach((e, g) => {
      if (!e) return;
      const k = [{ scale: '1' }, { scale: '0' }];
      parts.push(toTiles ? move(e, k.reverse(), C, LAND) : move(e, k, away, g * gap, 'ease-in'));
    });
  }
  const moving: { at(ms: number): Box | null; end: Box }[] = [];
  for (let g = 0; g < 9; g++) {
    const plainAt = g * gap + away;
    o.from.forEach((a, i) => {
      const b = o.to[i];
      if (groupOf(i) !== g || !b) return;
      // The square, at the page end (the tile, a part of a drawing, is the other), where the copy is laid out.
      const [sq, tile] = a.drawn && !b.drawn ? [b, a] : [a, b], col = i % 6, row = Math.floor(i / 6), e = document.createElement('div');
      // Each reaches under the ones to its right and below, which are drawn after it, as the board's squares and a
      // poster's tiles do: half as much again as a pixel at either end, so no seam ever shows between two at any size.
      const over = (s: number, t: number) => REACH * Math.max(1, s / Math.max(t, 1e-3));
      const w = sq.w + (col < 5 ? over(sq.w, tile.w) : 0), h = sq.h + (row < 5 ? over(sq.h, tile.h) : 0);
      e.style.cssText = `position:absolute;left:${sq.x}px;top:${sq.y}px;width:${w}px;height:${h}px;transform-origin:0 0`;
      on.append(e);
      if (o.drawn) parts.push(e.animate(by(toTiles ? [1, 0] : [0, 1]), { duration: END, fill: 'backwards' })); // unseen at rest at the tile's end
      const there = { transform: `translate(${tile.x - sq.x}px, ${tile.y - sq.y}px) scale(${tile.w / sq.w}, ${tile.h / sq.h})` }, here = { transform: 'none' };
      parts.push(e.animate(a === tile ? [there, here] : [here, there], { duration: M, delay: GO, easing: ease, fill: 'both' }));
      const mid = o.plain ?? a.fill;
      const paint = (c: string, offset: number) => ({ backgroundColor: c, offset });
      parts.push(e.animate([paint(a.fill, 0), paint(a.fill, plainAt / END), paint(mid, plainAt / END), paint(mid, LAND / END), paint(b.fill, LAND / END), paint(b.fill, 1)], { duration: END, fill: 'both' }));
      const A: Box = [a.x, a.y, a.x + a.w, a.y + a.h], B: Box = [b.x, b.y, b.x + b.w, b.y + b.h];
      moving.push({ at: (ms) => { const u = (ms - GO) / M; if (u >= 1) return null; const t = both(Math.max(0, u)); return A.map((v, j) => mix(v, B[j]!, t)) as Box; }, end: B });
    });
    o.away?.filter((f) => f.group === g).forEach((f) => { on.append(f.el); turnOver(f, g * gap, away, true); });
  }
  o.come?.forEach((f) => { on.append(f.el); turnOver(f, LAND, C, false); });
  o.hide.forEach((e) => parts.push(e.animate([{ opacity: 0 }, { opacity: 0 }], { duration: END })));
  if (o.fly) {
    const svg = sheet(box), to = capture(o.fly.to, o.stage);
    o.fly.from.forEach((f, j) => {
      const t = to[j], real = o.fly!.to[j], slot = o.fly!.boxes[j];
      if (!t || !real) return;
      const delay = SUNDAY.fly + j * gap, ms = SUNDAY.flight, lands = delay + ms, e = flyer(svg, f), bb = e.getBBox(), how: Turn = f.pose.m === t.pose.m ? 'keep' : 'half';
      parts.push(e.animate(path(f.pose, t.pose, f.c, t.c, how), { duration: ms, delay, fill: 'both' }));
      // Until it sets off the piece is the old screen's own, and then it is this copy, in one step.
      const left = o.fly!.left?.[j];
      if (left) {
        parts.push(e.animate([{ visibility: 'hidden' }, { visibility: 'hidden' }], { duration: delay }));
        parts.push(left.animate([{ visibility: 'hidden' }, { visibility: 'hidden' }], { duration: 1, delay, fill: 'forwards' })); // not opacity: see by
      }
      const op = Number(getComputedStyle(real.ownerSVGElement ?? real).opacity) || 1;
      // Its colour, in one step as it sets off, as the copies take theirs: it hardly grows, so a blend would last the way.
      if (f.fill !== t.fill || op !== 1) parts.push(e.animate([{ fill: f.fill, opacity: 1 }, { fill: t.fill, opacity: op }], { duration: ms, delay, easing: 'steps(1, start)', fill: 'both' }));
      // As it lands, the real piece and its box are there in one step, and it goes.
      parts.push(e.animate([{ visibility: 'hidden' }, { visibility: 'hidden' }], { duration: 1, delay: lands, fill: 'forwards' }));
      for (const r of [real, slot]) if (r) parts.push(r.animate([{ opacity: 0 }, { opacity: 0 }], { duration: lands }));
      moving.push({ at: (now) => { const u = (now - delay) / ms; return u >= 1 ? null : boxAt(f.pose, t.pose, f.c ?? MID, t.c ?? MID, how, bb, both(Math.max(0, u))); }, end: boxAt(f.pose, t.pose, f.c ?? MID, t.c ?? MID, how, bb, 1) });
    });
  }
  const st = o.stage.getBoundingClientRect();
  if (o.peek) {
    // From 300 ms, as on the way to a Daily board, or once the copies are clear of its way in (held sideways, they
    // pass over it on their way to the board).
    const r = o.peek.getBoundingClientRect(), far = Math.max(240, st.right - r.left), cut = o.peek.parentElement?.getBoundingClientRect(); // it shows only inside
    const from = clearAt(moving, [{ box: [r.left - st.left, Math.max(r.top, cut?.top ?? -Infinity) - st.top, st.width, Math.min(r.bottom, cut?.bottom ?? Infinity) - st.top - 0.5] }], 300, END - 100);
    // Not held there once in: held, it is drawn apart, and its edges would shade differently from the still screen's.
    parts.push(o.peek.animate([{ translate: `${far}px 0` }, { translate: '0 0' }], { duration: 260, delay: from, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }));
  }
  const words = [...(o.text ?? []).map((e) => [e, -18] as const), ...(o.rise ?? []).map((e) => [e, 18] as const)];
  const spans: Span[] = words.map(([e, dy]) => {
    const r = e.getBoundingClientRect(), top = Math.max(r.top, lettersTop(e));
    return { box: [r.left - st.left, top - st.top + Math.min(0, dy), r.right - st.left, r.bottom - st.top + Math.max(0, dy)] };
  });
  const at = clearAt(moving, spans, 300, END - 100);
  words.forEach(([e, dy]) => parts.push(...arrive(e, dy, at, 220)));
  return run(o.stage, parts, () => box.remove(), [o.hide[0], o.hide[o.hide.length - 1]].filter((e): e is Element => !!e));
}
