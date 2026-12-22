import { describe, expect, test } from 'vitest';
import { createStore, empty, KEY, upgrade } from '../src/store';

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};
const blocked = { getItem: () => { throw new Error('SecurityError'); }, setItem: () => { throw new Error('SecurityError'); } };

describe('saved data stays in local storage as one versioned record', () => {
  test('empty storage gives an empty record', () => {
    expect(createStore(memory()).get()).toEqual(empty());
  });
  test('a change is written under one key and read back next visit', () => {
    const b = memory();
    createStore(b).update((s) => { s.daily['20819'] = { tries: 2, solved: true }; s.streak.current = 1; });
    expect([...b.m.keys()]).toEqual([KEY]);
    const again = createStore(b).get();
    expect(again.daily['20819']).toEqual({ tries: 2, solved: true });
    expect(again.streak.current).toBe(1);
    expect(JSON.parse(b.m.get(KEY)!).v).toBe(1);
  });
  test('the site still works when storage is blocked', () => {
    const s = createStore(blocked);
    expect(s.get()).toEqual(empty());
    s.update((d) => { d.daily['1'] = { tries: 1, solved: false }; });
    expect(s.get().daily['1']).toEqual({ tries: 1, solved: false });
    expect(s.persistent()).toBe(false);
  });
  test('the site still works with no storage at all', () => {
    const s = createStore(null);
    s.update((d) => { d.seen.rules = true; });
    expect(s.get().seen.rules).toBe(true);
    expect(s.persistent()).toBe(false);
  });
  test('full storage keeps the change in memory', () => {
    const b = { ...memory(), setItem: () => { throw new Error('QuotaExceededError'); } };
    const s = createStore(b);
    s.update((d) => { d.run.best = 4; });
    expect(s.get().run.best).toBe(4);
    expect(s.persistent()).toBe(false);
  });
  test('a damaged or foreign record is replaced, not trusted', () => {
    const b = memory();
    b.m.set(KEY, '{not json');
    expect(createStore(b).get()).toEqual(empty());
    b.m.set(KEY, JSON.stringify({ v: 99, daily: { 1: { tries: 1, solved: true } } }));
    expect(createStore(b).get()).toEqual(empty());
  });
  test('bad parts of a record are dropped and good parts kept', () => {
    const s = upgrade({ v: 1, daily: { 5: { tries: 3, solved: true }, x: { tries: 1, solved: true }, 6: { tries: -1, solved: true }, 7: '<b>' }, streak: { current: 'lots', best: 4 }, seen: { rules: true } });
    expect(s.daily).toEqual({ 5: { tries: 3, solved: true } });
    expect(s.streak).toEqual({ current: 0, best: 4, lastDay: null });
    expect(s.seen.rules).toBe(true);
  });
  test('a failed change does not leave half a record behind', () => {
    const s = createStore(memory());
    expect(() => s.update((d) => { d.run.best = 3; throw new Error('boom'); })).toThrow();
    expect(s.get().run.best).toBe(0);
  });
});
