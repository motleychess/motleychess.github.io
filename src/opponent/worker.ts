// Runs the opponent off the page, so the page never freezes. Started by client.ts.
import { choose, type Level } from './opponent';
import type { Cell, Move } from '../game/puzzle';

export interface Request { id: number; board: Cell[]; level: Level }
export interface Response { id: number; move: Move | null }

addEventListener('message', (e: MessageEvent<Request>) => {
  const { id, board, level } = e.data;
  postMessage({ id, move: choose(board, level) } satisfies Response);
});
