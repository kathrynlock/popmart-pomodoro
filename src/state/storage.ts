import type { AppState, OwnedBox, SavedTimer, Task } from './types';
import {
  boxesFromCounts,
  type Collection,
  countBoxes,
  starterCollection,
} from '../figures/collection';
import { isSession } from '../timer/history';
import type { TaskChange } from '../board/taskChanges';
import { isRecord } from './isRecord';

const STORAGE_KEY = 'focus-friends-state';
const TIMER_KEY = 'focus-friends-timer';
const GUEST_OWNER_KEY = 'focus-friends-guest-owner';

// Only these are persisted here. The timer has its own key, and modal/UI state always starts fresh.
type Settings = Pick<
  AppState,
  'sessionMode' | 'timerMins' | 'pomoWork' | 'pomoBreak' | 'sessionBox' | 'sound' | 'notify'
>;
// `key` tells one change apart from every other.
export type KeyedChange = { change: TaskChange; key: string };
type Extras = {
  agreedShelf: string[] | null;
  name: string;
  tasks: Task[];
  unstored: KeyedChange[];
};
type Patch = Partial<AppState & Extras>;
// What was read back. Another version of the app may have written it, so nothing in it is certain.
type Save = { [Key in keyof Patch]?: unknown };

const isBoolean = (value: unknown) => typeof value === 'boolean';
const isNumber = (value: unknown): value is number => Number.isFinite(value);
const isString = (value: unknown) => typeof value === 'string';
const isMode = (value: unknown) => value === 'timer' || value === 'pomodoro';

const pickSettings = (state: Settings): Settings => ({
  sessionMode: state.sessionMode,
  timerMins: state.timerMins,
  pomoWork: state.pomoWork,
  pomoBreak: state.pomoBreak,
  sessionBox: state.sessionBox,
  sound: state.sound,
  notify: state.notify,
});

function readSettings(save: Save): Partial<Settings> {
  const { sessionMode, timerMins, pomoWork, pomoBreak, sessionBox, sound, notify } = save;
  return {
    ...(isMode(sessionMode) && { sessionMode }),
    ...(isNumber(timerMins) && { timerMins }),
    ...(isNumber(pomoWork) && { pomoWork }),
    ...(isNumber(pomoBreak) && { pomoBreak }),
    ...(isNumber(sessionBox) && { sessionBox }),
    ...(isBoolean(sound) && { sound }),
    ...(isBoolean(notify) && { notify }),
  };
}

function readSave(key = STORAGE_KEY): Save | null {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    return isRecord(data) ? data : null;
  } catch (error) {
    console.error('Failed to load state from storage:', error);
    return null;
  }
}

function writeSave(patch: Patch, key = STORAGE_KEY): void {
  try {
    localStorage.setItem(key, JSON.stringify({ ...readSave(key), ...patch }));
  } catch (error) {
    console.error('Failed to save state to storage:', error);
  }
}

function isTask(value: unknown): value is Task {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'number' &&
    Number.isFinite(value.id) &&
    'title' in value &&
    typeof value.title === 'string' &&
    'desc' in value &&
    typeof value.desc === 'string' &&
    'status' in value &&
    (value.status === 'backlog' || value.status === 'progress' || value.status === 'done')
  );
}

export const isKeyedChange = (value: unknown): value is KeyedChange =>
  isRecord(value) && typeof value.key === 'string' && isRecord(value.change);

function isBox(value: unknown): value is OwnedBox {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'string' &&
    'color' in value &&
    typeof value.color === 'number' &&
    'figure' in value &&
    (value.figure === null || typeof value.figure === 'string')
  );
}

const isFocusTask = (value: unknown): value is NonNullable<AppState['focusTask']> =>
  isRecord(value) && typeof value.id === 'number' && typeof value.title === 'string';

function isTimer(value: unknown): value is AppState['timer'] {
  if (!isRecord(value)) return false;
  const timer: { [Key in keyof AppState['timer']]?: unknown } = value;
  return (
    typeof timer.id === 'string' &&
    timer.id !== '' &&
    isMode(timer.mode) &&
    (timer.phase === 'work' || timer.phase === 'break') &&
    [timer.work, timer.brk, timer.total, timer.left, timer.endsAt, timer.box].every(
      Number.isFinite,
    ) &&
    typeof timer.running === 'boolean' &&
    typeof timer.active === 'boolean'
  );
}

const isCounts = (value: unknown): value is AppState['collection'] =>
  isRecord(value) && Object.values(value).every(isNumber);

function readCollection(key?: string): Collection | null {
  const save = readSave(key);
  if (!Array.isArray(save?.boxes)) return null;
  return {
    boxes: save.boxes.filter(isBox),
    displayed: Array.isArray(save.displayed)
      ? save.displayed.filter(isString)
      : starterCollection.displayed,
    sessions: Array.isArray(save.sessions) ? save.sessions.filter(isSession) : [],
  };
}

function readTasks(key?: string): Task[] | undefined {
  const tasks = readSave(key)?.tasks;
  return Array.isArray(tasks) ? tasks.filter(isTask) : undefined;
}

// A signed-in person's collection is kept apart from the browser's own, so signing out or
// switching accounts never mixes them.
const accountKey = (account: string) => `focus-friends-account:${account}`;

export const storage = {
  getState(): Partial<AppState> {
    const account = storage.getLastAccount();
    const saved = account ? readCollection(accountKey(account)) : null;
    const { boxes, displayed, sessions } = saved ?? storage.getGuestCollection();
    return {
      ...readSettings(readSave() ?? {}),
      ...countBoxes(boxes),
      account: saved && account,
      displayed,
      sessions,
    };
  },

  setState(state: AppState): void {
    const { account, boxes, collection, displayed, pending, sessions } = state;
    const settings = { ...pickSettings(state), account };
    if (account) {
      writeSave(settings);
      writeSave({ boxes, displayed, sessions }, accountKey(account));
    } else {
      writeSave({ ...settings, boxes, collection, displayed, pending, sessions });
    }
  },

  getAlerts(): Partial<Pick<Settings, 'sound' | 'notify'>> {
    const { sound, notify } = readSettings(readSave() ?? {});
    return { ...(sound !== undefined && { sound }), ...(notify !== undefined && { notify }) };
  },

  getGuestCollection(): Collection {
    const saved = readCollection();
    if (saved) return saved;
    const save = readSave();
    const collection = isCounts(save?.collection) ? save.collection : undefined;
    const pending = Array.isArray(save?.pending) ? save.pending.filter(isNumber) : undefined;
    if (!collection && !pending) return starterCollection;
    const converted = {
      boxes: boxesFromCounts(
        collection ?? countBoxes(starterCollection.boxes).collection,
        pending ?? [2],
      ),
      displayed: Array.isArray(save?.displayed)
        ? save.displayed.filter(isString)
        : starterCollection.displayed,
      sessions: [],
    };
    // Saved right away, so a second tab reads these ids and doesn't make its own.
    writeSave(converted);
    return converted;
  },

  getAccountCollection: (account: string) => readCollection(accountKey(account)),

  // The shelf order last agreed with the account, kept so a change that wasn't sent before a
  // reload is still sent after it. Undefined when this browser never stored one.
  getAgreedShelf(account: string): string[] | null | undefined {
    const agreed = readSave(accountKey(account))?.agreedShelf;
    if (agreed === null) return null;
    return Array.isArray(agreed) ? agreed.filter(isString) : undefined;
  },

  setAgreedShelf(account: string, displayed: string[] | null): void {
    writeSave({ agreedShelf: displayed }, accountKey(account));
  },

  removeAccountCollection(account: string): void {
    try {
      localStorage.removeItem(accountKey(account));
    } catch {
      // Without storage there is nothing to remove.
    }
  },

  // A copy of the signed-in board, shown on the next visit until the account answers.
  getAccountBoard(): { account: string; tasks: Task[] } | null {
    const account = storage.getLastAccount();
    const tasks = account ? readTasks(accountKey(account)) : undefined;
    return account && tasks ? { account, tasks } : null;
  },

  setAccountTasks(account: string, tasks: Task[]): void {
    writeSave({ tasks }, accountKey(account));
  },

  // Changes to the signed-in board that Fate hasn't stored yet. It takes a moment, and a page closed
  // before then would lose them.
  getUnstored(account: string): KeyedChange[] {
    const unstored = readSave(accountKey(account))?.unstored;
    return Array.isArray(unstored) ? unstored.filter(isKeyedChange) : [];
  },

  addUnstored(account: string, change: KeyedChange): void {
    writeSave({ unstored: [...storage.getUnstored(account), change] }, accountKey(account));
  },

  removeUnstored(account: string, key: string): void {
    const unstored = storage.getUnstored(account);
    const left = unstored.filter((change) => change.key !== key);
    if (left.length < unstored.length) writeSave({ unstored: left }, accountKey(account));
  },

  // The account this browser was signed in to when it last saved.
  getLastAccount(): string | null {
    const { account } = readSave() ?? {};
    return typeof account === 'string' ? account : null;
  },

  getAccountName(): string | null {
    const account = storage.getLastAccount();
    const name = account ? readSave(accountKey(account))?.name : null;
    return typeof name === 'string' ? name : null;
  },

  setAccountName(account: string, name: string): void {
    writeSave({ name }, accountKey(account));
  },

  // Signing out forgets both.
  removeAccountCopies(account: string): void {
    const key = accountKey(account);
    if (readSave(key)) writeSave({ name: undefined, tasks: undefined }, key);
  },

  // The browser's own boxes go to the first account that signs in here, and to no other.
  claimGuestCollection(account: string): Collection | null {
    try {
      const owner = localStorage.getItem(GUEST_OWNER_KEY) ?? account;
      if (owner !== account) return null;
      localStorage.setItem(GUEST_OWNER_KEY, account);
    } catch {
      return null;
    }
    return storage.getGuestCollection();
  },

  // Lets the next account that signs in here have the browser's own boxes.
  releaseGuestCollection(): void {
    try {
      localStorage.removeItem(GUEST_OWNER_KEY);
    } catch {
      // Without storage nothing was claimed.
    }
  },

  getTimer(): SavedTimer | null {
    const { timer, focusTask } = readSave(TIMER_KEY) ?? {};
    if (!isTimer(timer)) return null;
    return {
      // Timers saved before they were shared have neither of these.
      timer: { ...timer, account: timer.account ?? null, changedAt: timer.changedAt || 1 },
      focusTask: isFocusTask(focusTask) ? focusTask : null,
    };
  },

  setTimer: (saved: SavedTimer) => writeSave(saved, TIMER_KEY),

  getTasks: () => readTasks(),

  setTasks(tasks: Task[]): void {
    writeSave({ tasks });
  },
};

// Calls back when another tab of this browser saves. A tab never hears its own saves.
export function onSaveInOtherTab(on: { timer?: () => void; state?: () => void }): () => void {
  const listen = ({ key }: StorageEvent) => {
    if (key === TIMER_KEY) on.timer?.();
    if (key === STORAGE_KEY) on.state?.();
  };
  window.addEventListener('storage', listen);
  return () => window.removeEventListener('storage', listen);
}
