import { afterEach, expect, test, vi } from 'vitest';
import { runAt, saveRun } from '../src/game/run';
import { goDaily, goMode } from '../src/ui/home';

afterEach(() => vi.useRealTimers());

test('the Daily tab goes to today from a past day or a sample, and does nothing on today', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2027, 0, 10, 12));
  const go = vi.fn(), nav = { go, replace: vi.fn(), goAbove: vi.fn(), back: vi.fn(), has: () => true };
  goDaily(nav, 20828);
  expect(go).not.toHaveBeenCalled();
  goDaily(nav, 20827);
  goDaily(nav);
  expect(go.mock.calls).toEqual(Array(2).fill(['sunday-poster', { day: 20828, home: true }]));
});

test('the Run tab goes to where the run stands, deals one when there is none, and does nothing on that very poster', () => {
  const go = vi.fn(), nav = { go, replace: vi.fn(), goAbove: vi.fn(), back: vi.fn(), has: () => true };
  goMode(nav, 'run', { day: 20827 });
  const [name, at] = go.mock.calls[0]!;
  expect(name).toBe('run-start');
  goMode(nav, 'run', { run: at });
  expect(go).toHaveBeenCalledTimes(1);
  goMode(nav, 'run');
  goMode(nav, 'run', { run: { seed: at.seed ^ 1, round: 1 } }); // an old poster, reached with Back
  expect(go.mock.calls.slice(1)).toEqual([[name, at], [name, at]]);
  const run = runAt('run-board', at)!;
  saveRun(run, { ...run.game!, end: { result: 'won', reason: 'mate', piece: 'q' } }, at);
  goMode(nav, 'run', { run: at }); // that round is over
  expect(go).toHaveBeenLastCalledWith('run-pick', at);
});
