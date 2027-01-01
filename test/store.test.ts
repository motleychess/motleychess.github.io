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
    createStore(b).update((s) => { s.daily['20819'] = { tries: 2, solved: true }; s.streak.best = 1; });
    expect([...b.m.keys()]).toEqual([KEY]);
    const again = createStore(b).get();
    expect(again.daily['20819']).toEqual({ tries: 2, solved: true });
    expect(again.streak.best).toBe(1);
    expect(JSON.parse(b.m.get(KEY)!).v).toBe(1);
  });
  test('a record saved by a newer version is never written over', () => {
    const b = memory(), later = JSON.stringify({ v: 2, streak: { best: 40 } });
    b.setItem(KEY, later);
    const s = createStore(b);
    s.update((d) => { d.run.best = 4; });
    expect(b.m.get(KEY)).toBe(later);
    expect(s.get().run.best).toBe(4);
    expect(s.persistent()).toBe(false);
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
  test('full storage keeps every change of the visit, and saves them all once there is room', () => {
    const b = memory(), write = b.setItem;
    createStore(b).update((d) => { d.run.best = 1; });
    b.setItem = () => { throw new Error('QuotaExceededError'); };
    const s = createStore(b);
    s.update((d) => { d.run.best = 4; });
    s.update((d) => { d.seen.rules = true; });
    s.update((d) => { d.daily['5'] = { tries: 1, solved: false }; });
    expect(s.get()).toMatchObject({ run: { best: 4 }, seen: { rules: true }, daily: { 5: { tries: 1, solved: false } } });
    expect(s.persistent()).toBe(false);
    expect(createStore(b).get().run.best).toBe(1);
    b.setItem = write;
    s.update((d) => { d.streak.best = 2; });
    expect(s.persistent()).toBe(true);
    expect(createStore(b).get()).toEqual(s.get());
    expect(createStore(b).get()).toMatchObject({ run: { best: 4 }, seen: { rules: true }, streak: { best: 2 } });
  });
  test('two tabs share one record: a change is made to the latest one, and get sees it', () => {
    const b = memory(), one = createStore(b), two = createStore(b);
    two.update((d) => { d.run.best = 7; });
    expect(one.get().run.best).toBe(7);
    one.update((d) => { d.seen.rules = true; });
    expect(two.get()).toMatchObject({ run: { best: 7 }, seen: { rules: true } });
  });
  test('changes that could not be saved are kept on top of what another tab saves', () => {
    const b = memory(), full = { getItem: b.getItem, setItem: () => { throw new Error('QuotaExceededError'); } };
    const one = createStore(full), two = createStore(b);
    one.update((d) => { d.seen.rules = true; });
    two.update((d) => { d.run.best = 7; });
    expect(one.get()).toMatchObject({ run: { best: 7 }, seen: { rules: true } });
  });
  test('storage that becomes blocked mid-visit keeps what was there', () => {
    const b = memory(), s = createStore(b);
    s.update((d) => { d.run.best = 3; });
    b.getItem = () => { throw new Error('SecurityError'); };
    s.update((d) => { d.seen.rules = true; });
    expect(s.get()).toMatchObject({ run: { best: 3 }, seen: { rules: true } });
    expect(s.persistent()).toBe(false);
  });
  test('a record cleared or damaged elsewhere mid-visit starts again from empty', () => {
    const b = memory(), s = createStore(b);
    s.update((d) => { d.run.best = 3; });
    b.m.clear();
    expect(s.get()).toEqual(empty());
    s.update((d) => { d.run.best = 2; });
    b.m.set(KEY, '{oops');
    s.update((d) => { d.seen.rules = true; });
    expect(createStore(b).get()).toEqual({ ...empty(), seen: { rules: true, help: false } });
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
    expect(s.streak).toEqual({ best: 4 });
    expect(s.seen.rules).toBe(true);
  });
  test('the sound setting is on in a new record, an older one and one where it is damaged, and the rest is kept', () => {
    expect(empty().sound).toBe('sounds');
    const { sound: _, ...older } = { ...empty(), run: { current: null, best: 5 }, seen: { rules: true, help: false } };
    for (const sound of [undefined, null, true, 'loud', 3, ['off']]) {
      const s = upgrade(sound === undefined ? older : { ...older, sound });
      expect(s).toEqual({ ...older, sound: 'sounds' });
    }
    for (const sound of ['sounds', 'music', 'off']) expect(upgrade({ ...older, sound })).toEqual({ ...older, sound });
  });
  test('the sound setting is saved, kept for the visit when storage is blocked, and seen when another tab changes it', () => {
    const b = memory(), one = createStore(b), two = createStore(b);
    two.update((d) => { d.sound = 'off'; });
    expect(one.get().sound).toBe('off');
    const s = createStore(blocked);
    s.update((d) => { d.sound = 'music'; });
    expect(s.get().sound).toBe('music');
  });
  test('a failed change does not leave half a record behind', () => {
    const s = createStore(memory());
    expect(() => s.update((d) => { d.run.best = 3; throw new Error('boom'); })).toThrow();
    expect(s.get().run.best).toBe(0);
  });
});
