// Draws a shared poster on a 1080 x 1920 canvas, from the same sources as the screen: the kit's shapes, sets and
// measured headlines. It is drawn directly, not through an SVG image, which would not have the site's fonts.
import { PALETTES } from '../../kit/src/poster.js';
import table from '../../kit/data/headlines.json';
import { fontsReady } from '../fonts';
import { posterPieces, sundayPieces, type Art, type Shape } from './art';
import { drawArt, GROUND, HEAD, mateArt, type ResultArt } from './result-art';
import type { ShareCard } from '../game/share';

export const IMAGE = { width: 1080, height: 1920 } as const;
const U = IMAGE.width / 390; // px for each poster unit
const TABLE = table as unknown as Record<string, [number, number, number, number, number]>;
const ANTON = 'Anton, Impact, sans-serif';

// Poster units. The poster ends at 640 and the foot starts below it. A low headline ends at 658, so that whole poster
// moves up by 18. Under a high one everything is placed as in design/shared-images: the headline starts at 40, or 32 on
// Sundays, whose grid starts at 274.
const LOW_UP = 18;
const TEXT = { size: 16, left: 18, right: 372, line1: 664.5, line2: 682.5 };

// The kit writes transforms as SVG text, such as "translate(390 0) scale(-1 1) translate(0 208)".
export function parseTransform(tf: string): { op: 'translate' | 'scale' | 'rotate'; x: number; y: number }[] {
  return [...tf.matchAll(/(\w+)\(([^)]*)\)/g)].map(([, op, args]) => {
    const [x = 0, y] = args!.trim().split(/[\s,]+/).map(Number);
    if (op !== 'translate' && op !== 'scale' && op !== 'rotate') throw new Error('Unknown transform ' + op);
    return { op, x, y: y ?? (op === 'scale' ? x : 0) };
  });
}

function put(ctx: CanvasRenderingContext2D, shapes: Shape[]) {
  for (const a of shapes) {
    ctx.save();
    for (const t of parseTransform(a.tf)) { if (t.op === 'rotate') ctx.rotate(t.x * Math.PI / 180); else ctx[t.op](t.x, t.y); }
    ctx.fillStyle = a.fill;
    ctx.fill(new Path2D(a.d), a.rule);
    ctx.restore();
  }
}

// Cut at the end with "…" when it is wider than the space it has.
function cut(ctx: CanvasRenderingContext2D, text: string, room: number): string {
  if (ctx.measureText(text).width <= room) return text;
  let t = text;
  while (t && ctx.measureText(t + '…').width > room) t = t.slice(0, -1);
  return t.replace(/[\s.,/-]+$/, '') + '…';
}

function putPoster(ctx: CanvasRenderingContext2D, { pieces, cover }: Art) {
  for (const p of pieces) {
    put(ctx, p.shapes);
    if (!p.digit) continue;
    ctx.fillStyle = p.digit.fill;
    ctx.font = `400 ${p.digit.size}px ${ANTON}`;
    ctx.fillText(String(p.digit.text), p.digit.x, p.digit.y);
  }
  put(ctx, [cover]);
}

// On the screen the tallest pieces rise between the words at the top. Here they shrink a little, evenly, to keep the
// margin at the top edge, and stand on the same line. The fallen king in front keeps his size and his place at the margin.
function putResult(ctx: CanvasRenderingContext2D, { shapes: [first, ...others], box }: ResultArt) {
  const k = Math.min(1, (GROUND - LOW_UP - TEXT.left) / (GROUND - box.top));
  ctx.save();
  ctx.translate(195 - 195 * k, GROUND - GROUND * k);
  ctx.scale(k, k);
  put(ctx, [first!]);
  ctx.restore();
  put(ctx, others);
}

export function drawCard(ctx: CanvasRenderingContext2D, card: ShareCard) {
  const { art, lines, foot } = card;
  const P = art.kind === 'daily' ? art.style.palette : art.kind === 'run' ? art.palette : PALETTES.find((x) => x.name === 'Black')!;
  const low = art.kind === 'run' || (art.kind === 'daily' && art.style.low), up = low ? LOW_UP : 0;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = P.bg;
  ctx.fillRect(0, 0, IMAGE.width, IMAGE.height);
  ctx.setTransform(U, 0, 0, U, 0, 0);
  ctx.textBaseline = 'alphabetic';

  ctx.save();
  ctx.translate(0, -up);
  ctx.textAlign = 'center';
  if (art.kind === 'run') putResult(ctx, art.art ? mateArt(art.art.piece, art.art.fill, art.art.king) : drawArt(...art.draw!));
  else putPoster(ctx, art.kind === 'daily' ? posterPieces(art.piece, art.n, art.style, true) : sundayPieces(art.pieces, art.artDay, true, 274, true));
  ctx.restore();

  const m = TABLE[lines.join('|')];
  if (!m) throw new Error('No measured headline for "' + lines.join(' ') + '"');
  const [size, x1, y1, x2, y2] = m, top = low ? HEAD - up : art.kind === 'sunday' ? 32 : 40;
  ctx.fillStyle = P.ink;
  ctx.textAlign = 'left';
  ctx.font = `400 ${size}px ${ANTON}`;
  ctx.fillText(lines[0], x1, top + y1);
  ctx.fillText(lines[1], x2, top + y2);

  const wide = TEXT.right - TEXT.left;
  ctx.font = `600 ${TEXT.size}px Archivo, system-ui, sans-serif`;
  ctx.fillText(cut(ctx, foot.left, wide - ctx.measureText(foot.right).width - 12), TEXT.left, TEXT.line1);
  ctx.fillText(cut(ctx, foot.below, wide), TEXT.left, TEXT.line2);
  ctx.textAlign = 'right';
  ctx.fillText(foot.right, TEXT.right, TEXT.line1);
}

// A PNG of the poster, or null when this browser cannot make one.
export async function shareImage(card: ShareCard): Promise<Blob | null> {
  try {
    await fontsReady();
    const canvas = document.createElement('canvas');
    canvas.width = IMAGE.width;
    canvas.height = IMAGE.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    drawCard(ctx, card);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
    canvas.width = canvas.height = 0; // iOS keeps the memory of a canvas for a while otherwise
    return blob;
  } catch {
    return null;
  }
}
