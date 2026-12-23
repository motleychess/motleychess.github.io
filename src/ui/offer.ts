// One panel of "Take one": a whole button in a flat colour, with a name and a piece standing on its foot.
import { SHAPES } from '../../kit/src/poster.js';
import { deeper } from './art';
import { h, s } from './dom';
import { drawShape } from './poster';

// Where each silhouette begins in its 200 x 200 box. It stands at the left of the picture, in line with the name. The
// widest, the knight, is 150 wide and fills it.
const LEFT: Record<string, number> = { n: 28, b: 34, r: 30, q: 32 };

export function offerPanel(piece: string, name: string, fill: string, ink: string, take: () => void): HTMLButtonElement {
  // Its foot goes on below the panel, which is cut there, so no line of the panel's colour shows under it.
  const art = drawShape(deeper({ d: SHAPES[piece as keyof typeof SHAPES], fill: ink, rule: piece === 'b' || piece === 'n' ? 'evenodd' : 'nonzero', tf: `translate(${-LEFT[piece]!} 0) scale(1)` }));
  return h('button', { type: 'button', class: 'offer', style: `--panel: ${fill}; color: ${ink}`, 'aria-label': `Take the ${name.toLowerCase()}`, onclick: take },
    h('span', { class: 'offer-name' }, name),
    s('svg', { viewBox: '0 0 150 200', class: 'offer-art', preserveAspectRatio: 'xMinYMax meet', 'aria-hidden': 'true' }, art));
}
