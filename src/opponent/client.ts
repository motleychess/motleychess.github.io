// Asks the worker for replies. If workers are blocked, or this one fails to load, crashes or never answers,
// the page works the reply out itself. The move is the same either way: the time limit decides only where it is worked out.
import { choose, type Level } from './opponent';
import type { Request, Response } from './worker';
import type { Cell, Move } from '../game/puzzle';

export interface Opponent {
  // The reply to this board. Null when the request was cancelled (or the opponent has no legal move). Never hangs.
  ask(board: Cell[], opts?: { signal?: AbortSignal; level?: Level }): Promise<Move | null>;
  close(): void; // cancels every request and stops the worker; a later ask is worked out on the page
}

type WorkerLike = Pick<Worker, 'postMessage' | 'terminate' | 'addEventListener'>;

// Vite finds the worker by this exact form, so keep it on one line.
const start = (): WorkerLike => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });

// How long to wait for the worker, in ms, including its first load. 'run' thinks for up to a few seconds on a slow phone, and
// taking over too early would freeze the page for as long again.
const LIMIT: Record<Level, number> = { beat: 4000, run: 20000 };

// `limit` replaces the limit of every level.
export function createOpponent({ make = start, limit }: { make?: () => WorkerLike; limit?: number } = {}): Opponent {
  interface Waiting { finish(move: Move | null): void; onPage(): void }
  const waiting = new Map<number, Waiting>();
  let lastId = 0;
  let worker: WorkerLike | null = null;

  // The worker is no use: answer everything still open on the page, and stay there.
  function giveUp() {
    if (!worker) return;
    worker.terminate();
    worker = null;
    for (const w of [...waiting.values()]) w.onPage();
  }

  try {
    worker = make();
    worker.addEventListener('message', (e) => {
      const { id, move } = (e as MessageEvent<Response>).data;
      waiting.get(id)?.finish(move); // an unknown id was cancelled or already answered
    });
    worker.addEventListener('error', giveUp);
    worker.addEventListener('messageerror', giveUp);
  } catch {
    worker = null; // blocked, or no workers here
  }

  return {
    ask(board, { signal, level = 'beat' } = {}) {
      return new Promise((resolve, reject) => {
        if (signal?.aborted) return resolve(null);
        const id = ++lastId, asked = [...board];
        let timer: ReturnType<typeof setTimeout> | undefined;
        const settle = (then: () => void) => {
          clearTimeout(timer);
          waiting.delete(id);
          signal?.removeEventListener('abort', cancel);
          then();
        };
        const finish = (move: Move | null) => settle(() => resolve(move));
        const cancel = () => finish(null);
        // A moment later, so the player's move is drawn first and the request can still be cancelled.
        const onPage = () => {
          clearTimeout(timer);
          timer = setTimeout(() => {
            try { finish(choose(asked, level)); } catch (err) { settle(() => reject(err)); }
          });
        };
        waiting.set(id, { finish, onPage });
        signal?.addEventListener('abort', cancel);
        if (!worker) return onPage();
        timer = setTimeout(giveUp, limit ?? LIMIT[level]);
        try {
          worker.postMessage({ id, board: asked, level } satisfies Request);
        } catch {
          giveUp();
        }
      });
    },
    close() {
      worker?.terminate();
      worker = null;
      for (const w of [...waiting.values()]) w.finish(null);
    },
  };
}
