// One panel of "Take one": a whole button in a flat colour, with a name and a piece standing on its foot.
import { SHAPES } from '../../kit/src/poster.js';
import { deeper } from './art';
import { h, s } from './dom';
import { drawShape } from './poster';

const WIDE = 130, SIZE = 0.72; // the panel's width in poster units, and the piece's scale: a box of 144
const BOX = 200 * SIZE;
// The left and right ends of each silhouette in its 200 x 200 box. It stands in the middle of these.
const ENDS: Record<string, [number, number]> = { n: [28, 178], b: [34, 166], r: [30, 170], q: [32, 168] };

export function offerPanel(piece: string, name: string, fill: string, ink: string, take: () => void): HTMLButtonElement {
  const [from, to] = ENDS[piece]!, x = WIDE / 2 - ((from + to) / 2) * SIZE;
  // Its foot goes on below the panel, which is cut there, so no line of the panel's colour shows under it.
  const art = drawShape(deeper({ d: SHAPES[piece as keyof typeof SHAPES], fill: ink, rule: piece === 'b' || piece === 'n' ? 'evenodd' : 'nonzero', tf: `translate(${x.toFixed(2)} 0) scale(${SIZE})` }));
  return h('button', { type: 'button', class: 'offer', style: `--panel: ${fill}; color: ${ink}`, 'aria-label': `Take the ${name.toLowerCase()}`, onclick: take },
    h('span', { class: 'offer-name' }, name),
    s('svg', { viewBox: `0 0 ${WIDE} ${BOX}`, class: 'offer-art', preserveAspectRatio: 'xMidYMax meet', 'aria-hidden': 'true' }, art));
}
