// Opens a screen of The Run for the stage it belongs to. Where the run has moved on (in another tab, or before Back), the
// screen gives its place to where the run stands now.
import { runAt, runHome, type Run, type RunAt, type RunScreen } from '../game/run';
import type { Nav } from '../router';
import { h } from './dom';
import { onLookAgain } from './look-again';

export interface Stage {
  el: HTMLElement;
  again?(run: Run): void; // looked at again, and the stage is still on: show what may have changed
  busy?(): boolean; // the screen is about to leave by itself
}

export function openStage(name: RunScreen, at: RunAt, nav: Nav, build: (run: Run, moveOn: () => void) => Stage): HTMLElement {
  const moveOn = () => { const to = runHome(at); nav.replace(to.name, to.params); };
  const run = runAt(name, at);
  if (!run) {
    const empty = h('div', { class: 'frame' });
    queueMicrotask(() => { if (empty.isConnected) moveOn(); });
    return empty;
  }
  const { el, again, busy } = build(run, moveOn);
  onLookAgain(el, () => {
    if (busy?.()) return;
    const now = runAt(name, at);
    if (now) again?.(now); else moveOn();
  });
  return el;
}
