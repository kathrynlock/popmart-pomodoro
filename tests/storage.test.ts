import { beforeEach, expect, test, vi } from 'vite-plus/test';
import { starterCollection } from '../src/figures/collection';
import { storage } from '../src/state/storage';

const STATE = 'focus-friends-state';
const TIMER = 'focus-friends-timer';
let saves: Map<string, string>;

const save = (key: string, value: unknown) => saves.set(key, JSON.stringify(value));

beforeEach(() => {
  saves = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => saves.get(key) ?? null,
    removeItem: (key: string) => saves.delete(key),
    setItem: (key: string, value: string) => saves.set(key, value),
  });
  return () => vi.unstubAllGlobals();
});

const timer = {
  id: 'session',
  mode: 'timer',
  phase: 'work',
  work: 1500,
  brk: 300,
  total: 1500,
  left: 1200,
  endsAt: 0,
  running: false,
  active: true,
  box: 0,
  changedAt: 7,
  account: null,
};

test('a new browser starts with the starter collection', () => {
  expect(storage.getState()).toMatchObject({ ...starterCollection, account: null });
  expect(storage.getTimer()).toBeNull();
  expect(storage.getTasks()).toBeUndefined();
});

test('a save that is not readable counts as none', () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  for (const text of ['{"boxes":', '"text"', '7', 'null']) {
    saves.set(STATE, text);
    expect(storage.getState(), text).toMatchObject(starterCollection);
  }
  expect(error).toHaveBeenCalled();
  error.mockRestore();
});

test('damaged settings are left out, and the good ones stay', () => {
  save(STATE, { notify: true, pomoWork: 40, sessionMode: 5, sound: 'yes', timerMins: null });
  const state = storage.getState();
  expect(state).toMatchObject({ notify: true, pomoWork: 40 });
  for (const key of ['sessionMode', 'sound', 'timerMins']) expect(state).not.toHaveProperty(key);
});

test('changes Fate has not stored yet are kept for each account until removed', () => {
  const change = { type: 'remove', id: 1 } as const;
  storage.setAccountName('one', 'Sam');
  storage.addUnstored('one', { change, key: 'a' });
  storage.addUnstored('one', { change, key: 'b' });
  storage.removeUnstored('one', 'a');
  storage.removeUnstored('one', 'gone');
  expect(storage.getUnstored('one')).toEqual([{ change, key: 'b' }]);
  expect(storage.getUnstored('two')).toEqual([]);
  save('focus-friends-account:two', { unstored: [{ key: 'c' }, 'text', { change, key: 'd' }] });
  expect(storage.getUnstored('two')).toEqual([{ change, key: 'd' }]);
});

test('damaged boxes, shelf entries, sessions and tasks are skipped', () => {
  const box = { id: 'a', color: 1, figure: 'cat' };
  const session = { id: 's', endedAt: 1, seconds: 60, task: null };
  const task = { id: 1, title: 'one', desc: '', status: 'done' };
  save(STATE, {
    boxes: [box, null, { ...box, color: '1' }, { id: 'b', color: 1 }],
    displayed: ['cat', 7, null],
    sessions: [session, { ...session, seconds: 'long' }],
    tasks: [task, { ...task, status: 'later' }, 'two'],
  });
  expect(storage.getState()).toMatchObject({
    boxes: [box],
    displayed: ['cat'],
    sessions: [session],
  });
  expect(storage.getTasks()).toEqual([task]);
});

test('an old save with only counts gets box ids once, and keeps them', () => {
  save(STATE, { collection: { cat: 2 }, displayed: ['cat'], pending: [3] });
  const first = storage.getState();
  expect(first).toMatchObject({ collection: { cat: 2 }, displayed: ['cat'], pending: [3] });
  expect(storage.getState()).toEqual(first);
});

test('an account’s collection stays apart from the browser’s own', () => {
  const mine = [{ id: 'a', color: 0, figure: 'cat' }];
  const theirs = [{ id: 'b', color: 0, figure: 'dog' }];
  save(STATE, { account: 'one', boxes: mine, displayed: [] });
  save('focus-friends-account:one', { boxes: theirs, displayed: ['dog'] });
  expect(storage.getState()).toMatchObject({ account: 'one', boxes: theirs, displayed: ['dog'] });
  expect(storage.getGuestCollection().boxes).toEqual(mine);
  storage.removeAccountCollection('one');
  expect(storage.getState()).toMatchObject({ account: null, boxes: mine });
});

test('only the first account to sign in gets the browser’s own boxes', () => {
  expect(storage.claimGuestCollection('one')).toEqual(starterCollection);
  expect(storage.claimGuestCollection('two')).toBeNull();
  expect(storage.claimGuestCollection('one')).toEqual(starterCollection);
  storage.releaseGuestCollection();
  expect(storage.claimGuestCollection('two')).toEqual(starterCollection);
});

test('the last agreed shelf tells “never stored” from “none yet”', () => {
  expect(storage.getAgreedShelf('one')).toBeUndefined();
  storage.setAgreedShelf('one', null);
  expect(storage.getAgreedShelf('one')).toBeNull();
  storage.setAgreedShelf('one', ['cat']);
  expect(storage.getAgreedShelf('one')).toEqual(['cat']);
});

test('a timer from before timers were shared still opens', () => {
  const { account: _, changedAt: __, ...old } = timer;
  save(TIMER, { timer: old });
  expect(storage.getTimer()).toEqual({
    focusTask: null,
    timer: { ...old, account: null, changedAt: 1 },
  });
});

test('a damaged timer is dropped, and a damaged task is dropped without it', () => {
  save(TIMER, { focusTask: { id: 1, title: 'one' }, timer });
  expect(storage.getTimer()).toEqual({ focusTask: { id: 1, title: 'one' }, timer });
  save(TIMER, { focusTask: { id: '1', title: 'one' }, timer });
  expect(storage.getTimer()).toEqual({ focusTask: null, timer });
  for (const change of [{ id: '' }, { mode: 'nap' }, { left: null }, { running: 1 }]) {
    save(TIMER, { timer: { ...timer, ...change } });
    expect(storage.getTimer(), JSON.stringify(change)).toBeNull();
  }
});
