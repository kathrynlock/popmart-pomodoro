import type { AppState, OwnedBox, SavedTimer, Task } from '../types';
import { boxesFromCounts, type Collection, countBoxes, starterCollection } from './collection';
import { isSession } from './history';

const STORAGE_KEY = 'focus-friends-state';
const TIMER_KEY = 'focus-friends-timer';
const GUEST_OWNER_KEY = 'focus-friends-guest-owner';

// Only these keys are persisted here. The timer has its own key, and modal/UI state always starts
// fresh.
const PERSISTED_KEYS = [
  'sessionMode',
  'timerMins',
  'pomoWork',
  'pomoBreak',
  'sessionBox',
  'sound',
  'notify',
] as const satisfies readonly (keyof AppState)[];

function pickPersisted(state: Partial<AppState>): Partial<AppState> {
  const result: Record<string, unknown> = {};
  for (const key of PERSISTED_KEYS) {
    if (key in state) result[key] = state[key];
  }
  return result as Partial<AppState>;
}

type Save = Partial<AppState> & { agreedShelf?: unknown; name?: unknown; tasks?: unknown };

function readSave(key = STORAGE_KEY): Save | null {
  try {
    const saved = localStorage.getItem(key);
    const data = saved ? JSON.parse(saved) : null;
    return data && typeof data === 'object' ? data : null;
  } catch (error) {
    console.error('Failed to load state from storage:', error);
    return null;
  }
}

function writeSave(patch: Save, key = STORAGE_KEY): void {
  try {
    localStorage.setItem(key, JSON.stringify({ ...readSave(key), ...patch }));
  } catch (error) {
    console.error('Failed to save state to storage:', error);
  }
}

export function isTask(value: unknown): value is Task {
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

function isTimer(value: unknown): value is AppState['timer'] {
  if (typeof value !== 'object' || value === null) return false;
  const timer = value as Partial<Record<keyof AppState['timer'], unknown>>;
  return (
    typeof timer.id === 'string' &&
    timer.id !== '' &&
    (timer.mode === 'timer' || timer.mode === 'pomodoro') &&
    (timer.phase === 'work' || timer.phase === 'break') &&
    [timer.work, timer.brk, timer.total, timer.left, timer.endsAt, timer.box].every(
      Number.isFinite,
    ) &&
    typeof timer.running === 'boolean' &&
    typeof timer.active === 'boolean'
  );
}

function readCollection(key?: string): Collection | null {
  const save = readSave(key);
  if (!Array.isArray(save?.boxes)) return null;
  return {
    boxes: save.boxes.filter(isBox),
    displayed: Array.isArray(save.displayed) ? save.displayed : starterCollection.displayed,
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
    const { account } = readSave() ?? {};
    const saved = typeof account === 'string' ? readCollection(accountKey(account)) : null;
    const { boxes, displayed, sessions } = saved ?? storage.getGuestCollection();
    return {
      ...pickPersisted(readSave() ?? {}),
      ...countBoxes(boxes),
      account: saved && account ? account : null,
      displayed,
      sessions,
    };
  },

  setState(state: AppState): void {
    const { account, boxes, collection, displayed, pending, sessions } = state;
    const settings = { ...pickPersisted(state), account };
    if (account) {
      writeSave(settings);
      writeSave({ boxes, displayed, sessions }, accountKey(account));
    } else {
      writeSave({ ...settings, boxes, collection, displayed, pending, sessions });
    }
  },

  getGuestCollection(): Collection {
    const saved = readCollection();
    if (saved) return saved;
    const save = readSave();
    if (!save?.collection && !save?.pending) return starterCollection;
    const converted = {
      boxes: boxesFromCounts(
        save.collection ?? countBoxes(starterCollection.boxes).collection,
        save.pending ?? [2],
      ),
      displayed: save.displayed ?? starterCollection.displayed,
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
    return agreed === null || Array.isArray(agreed) ? agreed : undefined;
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
    const { account } = readSave() ?? {};
    const tasks = typeof account === 'string' ? readTasks(accountKey(account)) : undefined;
    return account && tasks ? { account, tasks } : null;
  },

  setAccountTasks(account: string, tasks: Task[]): void {
    writeSave({ tasks }, accountKey(account));
  },

  // The account this browser was signed in to when it last saved.
  getLastAccount(): string | null {
    const { account } = readSave() ?? {};
    return typeof account === 'string' ? account : null;
  },

  getAccountName(): string | null {
    const { account } = readSave() ?? {};
    const name = typeof account === 'string' ? readSave(accountKey(account))?.name : null;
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
    const { timer, focusTask } = (readSave(TIMER_KEY) ?? {}) as Partial<SavedTimer>;
    if (!isTimer(timer)) return null;
    const picked = typeof focusTask?.id === 'number' && typeof focusTask.title === 'string';
    return {
      // Timers saved before they were shared have neither of these.
      timer: { ...timer, account: timer.account ?? null, changedAt: timer.changedAt || 1 },
      focusTask: picked ? focusTask : null,
    };
  },

  setTimer: (saved: SavedTimer) => writeSave(saved, TIMER_KEY),

  getTasks: () => readTasks(),

  setTasks(tasks: Task[]): void {
    writeSave({ tasks });
  },
};

// Calls back when another tab of this browser saves. A tab never hears its own saves.
export function onSaveInOtherTab(on: { timer: () => void; collection: () => void }): () => void {
  const listen = ({ key }: StorageEvent) => {
    if (key === TIMER_KEY) on.timer();
    if (key === STORAGE_KEY) on.collection();
  };
  window.addEventListener('storage', listen);
  return () => window.removeEventListener('storage', listen);
}
