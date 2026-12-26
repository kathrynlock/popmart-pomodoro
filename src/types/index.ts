export type TaskStatus = 'backlog' | 'progress' | 'done';
export type Rarity = 'common' | 'rare' | 'secret';
export type SessionMode = 'timer' | 'pomodoro';
type SessionPhase = 'work' | 'break';
type BlindBoxPhase = 'ready' | 'shake' | 'reveal' | 'empty';

export interface Task {
  id: number;
  title: string;
  desc: string;
  status: TaskStatus;
}

export interface Figure {
  id: string;
  name: string;
  rarity: Rarity;
  img: string;
  color: string;
  weight: number; // for randomization
}

// A figure with how many the person has.
export type OwnedFigure = Figure & { count: number };

export interface FigureSet {
  id: string;
  name: string;
  series: string;
  active: boolean;
  box?: string; // product image of the blind box
  figures: Figure[];
}

// A box someone earned. `figure` is the id of what was inside, or null until it's opened.
export interface OwnedBox {
  id: string;
  color: number; // index into BLIND_BOXES
  figure: string | null;
}

interface Session {
  id: string; // becomes the id of the box it earns, so finishing it twice earns one
  mode: SessionMode;
  phase: SessionPhase;
  work: number; // seconds
  brk: number; // seconds
  total: number; // seconds
  left: number; // seconds, to the ms, as of the last tick or pause
  endsAt: number; // wall-clock ms when a running timer reaches 0
  running: boolean;
  active: boolean;
  box: number; // index into BOX array
  changedAt: number; // orders changes from different tabs and devices: the newest wins
  account: string | null; // the account it's synced with; null = only this browser
}

// A finished focus session. It has the id of the box it earned.
export interface FocusSession {
  id: string;
  endedAt: number; // milliseconds since 1970
  seconds: number;
  task: string | null; // the title, so it outlives the task
}

export type SavedTimer = Pick<AppState, 'timer' | 'focusTask'>;

// What an account's devices share.
export type SyncedTimer = Omit<SavedTimer, 'timer'> & { timer: Omit<Session, 'account'> };

export interface AppState {
  account: string | null; // whose collection this is; null = this browser's own
  boxes: OwnedBox[]; // `collection` and `pending` are worked out from these
  collection: Record<string, number>; // figureId -> count
  displayed: string[]; // figured ids on shelf
  selectedFigureId: string | null;
  spotlight: string | null; // the figure the collection opens at
  pending: number[]; // colors of the boxes still to open
  timer: Session;
  sessions: FocusSession[]; // finished ones, oldest first
  focusTask: Pick<Task, 'id' | 'title'> | null; // what the timer is for
  sessionMode: SessionMode;
  timerMins: number;
  pomoWork: number;
  pomoBreak: number;
  sessionBox: number;
  sound: boolean; // play a chime when the time is up
  notify: boolean; // wanted; the browser must allow it too
  showSessionPopup: boolean;
  showSessionComplete: boolean;
  showCollection: boolean;
  showHistory: boolean;
  showAddTask: boolean;
  showBlindbox: boolean;
  showFigureDetail: boolean;
  addTarget: TaskStatus;
  newTaskTitle: string;
  newTaskDesc: string;
  bbPhase: BlindBoxPhase;
  bbFigure: Figure | null;
  bbBox: number;
  completeKind: 'timer-work' | 'pomo-work' | 'pomo-break' | null;
}
