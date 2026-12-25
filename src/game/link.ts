// The dare link, format version 2. It wraps the kit's version 1 (kit/src/link.js), which checks the armies, the count
// and the name, and adds what version 1 cannot hold: 25 colour sets and six looks.
//
//   #d=2.<16 letters: their army><16 letters: your army>.<moves>.<set><look><flip><low>.<name>
//
// <set> is two digits, 00 to 24 (the index in PALETTES). New sets go at the end, so a link keeps its colours. <look> is one digit, 0 to 5 (the index in LOOKS). <flip> and
// <low> are 0 or 1. A link of any other version is not read: linkRoute (beat.ts) sends it to "Broken link", which says
// it comes from another version of the game.
import { decodeDeal, encodeDeal } from '../../kit/src/link.js';
import { LOOKS, PALETTES } from '../../kit/src/poster.js';
import { OPPONENT_VERSION } from '../opponent/opponent';
import type { Cell } from './puzzle';
import type { LookName } from './daily';

// SPEC: the version goes up whenever the opponent's rules change, and it went up for the new format in step 10.
// So a change to OPPONENT_VERSION raises it by itself.
const FORMAT = 1; // raise when the format changes
export const LINK_VERSION = OPPONENT_VERSION + FORMAT;

export interface LinkDeal { board: Cell[]; moves: number; paletteIndex: number; art: LookName; flip: boolean; low: boolean; name: string }

export function encodeDare({ board, moves, paletteIndex, art, flip, low, name = '' }: Omit<LinkDeal, 'name'> & { name?: string }): string {
  const [, armies, count, , ...rest] = encodeDeal({ board, moves, paletteIndex: 0, flip: false, low: false, tiles: false, name }).split('.');
  const look = String(paletteIndex).padStart(2, '0') + LOOKS.indexOf(art) + (flip ? 1 : 0) + (low ? 1 : 0);
  return `#d=${LINK_VERSION}.${armies}.${count}.${look}.${rest.join('.')}`;
}

// Null for anything malformed, and for any other version. The version is read strictly, as the count is: "02" is not 2.
export function decodeDare(hash: string): LinkDeal | null {
  const m = /^#d=(\d+)\.([^.]*)\.([^.]*)\.(\d\d)(\d)([01])([01])\.(.*)$/.exec(hash);
  if (!m || m[1] !== String(LINK_VERSION) || +m[4]! >= PALETTES.length || +m[5]! >= LOOKS.length) return null;
  const d = decodeDeal(`#d=1.${m[2]}.${m[3]}.000.${m[8]}`);
  if (!d) return null;
  return { board: d.board, moves: d.moves, paletteIndex: +m[4]!, art: LOOKS[+m[5]!]!, flip: m[6] === '1', low: m[7] === '1', name: d.name };
}
