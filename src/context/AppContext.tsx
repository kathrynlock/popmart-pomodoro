import {
  createContext,
  type Dispatch,
  type ReactNode,
  useContext,
  useEffect,
  useEffectEvent,
  useReducer,
} from 'react';
import type { AppState, SavedTimer, Task, TaskStatus, Figure, SessionMode } from '../types';
import { storage } from '../services/storage';
import {
  type Collection,
  countBoxes,
  mergeBoxes,
  openNextBox,
  starterCollection,
} from '../services/collection';
import { mergeSessions, TITLE_LIMIT } from '../services/history';
import { offerUndo } from '../services/undo';

type Action =
  | { type: 'SET_TIMER'; payload: Partial<AppState['timer']>; now: number }
  | { type: 'TICK_TIMER'; now: number }
  | { type: 'PAUSE_TIMER'; now: number }
  | { type: 'RESUME_TIMER'; now: number }
  | { type: 'ADOPT_TIMER'; payload: SavedTimer; now: number }
  | { type: 'CLAIM_TIMER'; payload: { account: string; after: number } }
  | { type: 'RESET_TIMER'; now: number }
  | { type: 'RESTORE_TIMER'; payload: SavedTimer & { endedAt: number }; now: number }
  | { type: 'SET_SESSION_MODE'; payload: SessionMode }
  | { type: 'SET_TIMER_MINS'; payload: number }
  | { type: 'SET_POMO_WORK'; payload: number }
  | { type: 'SET_POMO_BREAK'; payload: number }
  | { type: 'SET_SESSION_BOX'; payload: number }
  | { type: 'SET_ALERTS'; payload: Partial<Pick<AppState, 'sound' | 'notify'>> }
  | { type: 'SET_MODAL'; payload: { key: string; value: boolean } }
  | { type: 'SET_ADD_TASK_MODAL'; payload: { visible: boolean; target?: TaskStatus } }
  | { type: 'UPDATE_NEW_TASK'; payload: { title?: string; desc?: string } }
  | { type: 'TOGGLE_SESSION_POPUP' }
  | { type: 'TOGGLE_COLLECTION'; payload?: string }
  | { type: 'TOGGLE_BLINDBOX' }
  | { type: 'TOGGLE_FIGURE_DETAIL'; payload?: string }
  | {
      type: 'COMPLETE_WORK_PHASE';
      payload: { kind: 'timer-work' | 'pomo-work'; endedAt: number };
    }
  | { type: 'COMPLETE_BREAK_PHASE' }
  | { type: 'OPEN_BLINDBOX'; payload: number }
  | { type: 'USE_COLLECTION'; payload: Collection & { account: string | null } }
  | {
      type: 'MERGE_COLLECTION';
      payload: Partial<Collection> &
        Pick<Collection, 'boxes' | 'sessions'> & { archived: string[] };
    }
  | { type: 'SET_FOCUS_TASK'; payload: AppState['focusTask'] }
  | { type: 'TASK_MOVED'; payload: Pick<Task, 'id' | 'title' | 'status'> }
  | { type: 'TOGGLE_HISTORY' }
  | { type: 'TOGGLE_SHELF'; payload: string }
  | { type: 'REORDER_SHELF'; payload: string[] }
  | { type: 'BLIND_BOX_SHAKE' }
  | { type: 'BLIND_BOX_REVEAL'; payload: Figure }
  | { type: 'BLIND_BOX_NEXT' };

const initialState: AppState = {
  account: null,
  ...countBoxes(starterCollection.boxes),
  displayed: starterCollection.displayed,
  selectedFigureId: null,
  spotlight: null,
  timer: {
    id: '',
    mode: 'timer',
    phase: 'work',
    work: 45 * 60,
    brk: 5 * 60,
    total: 45 * 60,
    left: 45 * 60,
    endsAt: 0,
    running: false,
    active: false,
    box: 0,
    changedAt: 0,
    account: null,
  },
  sessions: [],
  focusTask: null,
  sessionMode: 'timer',
  timerMins: 45,
  pomoWork: 25,
  pomoBreak: 5,
  sessionBox: 0,
  sound: true,
  notify: false,
  showSessionPopup: false,
  showSessionComplete: false,
  showCollection: false,
  showHistory: false,
  showAddTask: false,
  showBlindbox: false,
  showFigureDetail: false,
  addTarget: 'backlog',
  newTaskTitle: '',
  newTaskDesc: '',
  bbPhase: 'ready',
  bbFigure: null,
  bbBox: 0,
  completeKind: null,
};

// Seconds left at `now`, read from the end time. Hidden tabs and sleep delay or skip timer callbacks,
// so counting them loses time. Never more than the last reading: setting the clock back adds no time.
function secondsLeft(timer: AppState['timer'], now: number): number {
  if (!timer.running) return timer.left;
  return Math.min(timer.left, Math.max(0, (timer.endsAt - now) / 1000));
}

// Later than the change it follows, even if this device's clock is behind the one that made it.
const stamp = (timer: AppState['timer'], now: number) => Math.max(now, timer.changedAt + 1);

// Every device works out the same stamp for the same ending. Anything done since is newer.
const finish = (timer: AppState['timer']) => ({
  ...timer,
  running: false,
  active: false,
  changedAt: timer.changedAt + 1,
});

function restoreTimer({ timer, focusTask }: SavedTimer, now: number): SavedTimer {
  return { focusTask, timer: { ...timer, left: secondsLeft(timer, now) } };
}

function appReducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'SET_TIMER': {
      const timer = { ...state.timer, ...action.payload };
      return {
        ...state,
        showSessionComplete: false,
        timer: {
          ...timer,
          endsAt: action.now + timer.left * 1000,
          changedAt: stamp(state.timer, action.now),
        },
      };
    }

    case 'TICK_TIMER': {
      const left = secondsLeft(state.timer, action.now);
      // A clock set back moves the end back too, so the timer never stalls; past the end, endsAt stays put.
      const endsAt = Math.min(state.timer.endsAt, action.now + left * 1000);
      return { ...state, timer: { ...state.timer, left, endsAt } };
    }

    case 'PAUSE_TIMER':
      return {
        ...state,
        timer: {
          ...state.timer,
          running: false,
          left: secondsLeft(state.timer, action.now),
          changedAt: stamp(state.timer, action.now),
        },
      };

    case 'RESUME_TIMER':
      return {
        ...state,
        timer: {
          ...state.timer,
          running: true,
          endsAt: action.now + state.timer.left * 1000,
          changedAt: stamp(state.timer, action.now),
        },
      };

    case 'ADOPT_TIMER': {
      const { timer } = action.payload;
      const mine = state.timer;
      const finished = !timer.active && timer.left === 0;
      if (finished && mine.active && mine.id === timer.id && mine.phase === timer.phase) {
        // It ended there a moment before it did here, so end it here too.
        const endsAt = Math.min(action.now, mine.running ? mine.endsAt : action.now);
        return { ...state, timer: { ...mine, running: true, left: 0, endsAt } };
      }
      return {
        ...state,
        ...restoreTimer(action.payload, action.now),
        ...(timer.active && { showSessionPopup: false, showSessionComplete: false }),
      };
    }

    case 'CLAIM_TIMER': {
      const { account, after } = action.payload;
      const { active, changedAt } = state.timer;
      return {
        ...state,
        timer: {
          ...state.timer,
          account,
          changedAt: active ? Math.max(changedAt, after + 1) : changedAt,
        },
      };
    }

    case 'RESET_TIMER':
      return {
        ...state,
        timer: {
          ...state.timer,
          running: false,
          active: false,
          phase: 'work',
          left: state.timer.work,
          changedAt: stamp(state.timer, action.now),
        },
      };

    // Takes back RESET_TIMER. The time in between doesn't count.
    case 'RESTORE_TIMER': {
      const { endedAt, focusTask, timer } = action.payload;
      // Another session has started, or someone else has signed in.
      if (state.timer.active || state.timer.account !== timer.account) return state;
      const left = secondsLeft(timer, endedAt);
      return {
        ...state,
        focusTask,
        timer: {
          ...timer,
          left,
          endsAt: action.now + left * 1000,
          changedAt: stamp(state.timer, action.now),
        },
      };
    }

    case 'SET_SESSION_MODE':
      return { ...state, sessionMode: action.payload };

    case 'SET_TIMER_MINS':
      return { ...state, timerMins: action.payload };

    case 'SET_POMO_WORK':
      return { ...state, pomoWork: action.payload };

    case 'SET_POMO_BREAK':
      return { ...state, pomoBreak: action.payload };

    case 'SET_SESSION_BOX':
      return { ...state, sessionBox: action.payload };

    case 'SET_ALERTS':
      return { ...state, ...action.payload };

    case 'TOGGLE_SESSION_POPUP':
      return { ...state, showSessionPopup: !state.showSessionPopup };

    case 'TOGGLE_COLLECTION':
      return {
        ...state,
        showCollection: !state.showCollection,
        spotlight: action.payload ?? null,
      };

    case 'TOGGLE_HISTORY':
      return { ...state, showHistory: !state.showHistory };

    case 'SET_FOCUS_TASK':
      return { ...state, focusTask: action.payload };

    // The task someone just started is the one the next session is probably for.
    case 'TASK_MOVED': {
      const { id, status, title } = action.payload;
      if (state.timer.active && state.timer.phase === 'work') return state;
      if (status === 'progress') return { ...state, focusTask: { id, title } };
      return state.focusTask?.id === id ? { ...state, focusTask: null } : state;
    }

    case 'TOGGLE_BLINDBOX':
      return { ...state, showBlindbox: !state.showBlindbox };

    case 'SET_MODAL':
      return { ...state, [action.payload.key]: action.payload.value };

    case 'SET_ADD_TASK_MODAL':
      return {
        ...state,
        showAddTask: action.payload.visible,
        addTarget: action.payload.target || state.addTarget,
        newTaskTitle: action.payload.visible ? '' : state.newTaskTitle,
        newTaskDesc: action.payload.visible ? '' : state.newTaskDesc,
      };

    case 'UPDATE_NEW_TASK':
      return {
        ...state,
        newTaskTitle:
          action.payload.title !== undefined ? action.payload.title : state.newTaskTitle,
        newTaskDesc: action.payload.desc !== undefined ? action.payload.desc : state.newTaskDesc,
      };

    case 'TOGGLE_FIGURE_DETAIL':
      return {
        ...state,
        selectedFigureId: action.payload || null,
        showFigureDetail: !!action.payload,
      };

    case 'COMPLETE_WORK_PHASE': {
      const { id } = state.timer;
      if (!state.timer.active) return state;
      // Already earned: another tab or device finished it too.
      const earned = state.boxes.some((box) => box.id === id);
      return {
        ...state,
        ...countBoxes(
          earned ? state.boxes : [...state.boxes, { id, color: state.timer.box, figure: null }],
        ),
        // The 10-second peek isn't worth recording.
        sessions:
          earned || state.timer.total < 60
            ? state.sessions
            : [
                ...state.sessions,
                {
                  id,
                  endedAt: action.payload.endedAt,
                  seconds: state.timer.total,
                  task: state.focusTask && state.focusTask.title.slice(0, TITLE_LIMIT),
                },
              ],
        showSessionComplete: true,
        completeKind: action.payload.kind,
        timer: finish(state.timer),
      };
    }

    case 'COMPLETE_BREAK_PHASE':
      if (!state.timer.active) return state;
      return {
        ...state,
        showSessionComplete: true,
        completeKind: 'pomo-break',
        timer: finish(state.timer),
      };

    case 'OPEN_BLINDBOX':
      return {
        ...state,
        showBlindbox: true,
        bbPhase: state.pending.length > 0 ? 'ready' : 'empty',
        bbBox: state.pending[0] ?? 0,
        bbFigure: null,
      };

    case 'USE_COLLECTION':
      return {
        ...state,
        ...countBoxes(action.payload.boxes),
        account: action.payload.account,
        // The account that just signed out keeps its timer. This browser goes on with a copy, without
        // the task from that account's board.
        ...(state.account &&
          state.account !== action.payload.account && {
            focusTask: null,
            timer: { ...state.timer, account: null },
          }),
        displayed: action.payload.displayed,
        sessions: action.payload.sessions,
      };

    case 'MERGE_COLLECTION':
      return {
        ...state,
        ...countBoxes(mergeBoxes(action.payload.boxes, state.boxes)),
        displayed: action.payload.displayed ?? state.displayed,
        sessions: mergeSessions(action.payload.sessions, state.sessions).filter(
          ({ id }) => !action.payload.archived.includes(id),
        ),
      };

    case 'TOGGLE_SHELF':
      return {
        ...state,
        displayed: state.displayed.includes(action.payload)
          ? state.displayed.filter((id) => id !== action.payload)
          : [...state.displayed, action.payload],
      };

    case 'REORDER_SHELF':
      return { ...state, displayed: action.payload };

    case 'BLIND_BOX_SHAKE':
      return {
        ...state,
        bbPhase: 'shake',
      };

    case 'BLIND_BOX_REVEAL': {
      // the box is used up as soon as it's opened
      const boxes = openNextBox(state.boxes, action.payload.id);
      // Another device opened the last box during the shake.
      if (!boxes) return { ...state, bbPhase: 'empty' };
      return { ...state, ...countBoxes(boxes), bbPhase: 'reveal', bbFigure: action.payload };
    }

    case 'BLIND_BOX_NEXT': {
      const [next] = state.pending;
      if (next !== undefined) {
        return {
          ...state,
          bbPhase: 'ready',
          bbFigure: null,
          bbBox: next,
        };
      }
      return { ...state, showBlindbox: false };
    }

    default:
      return state;
  }
}

interface AppContextType {
  state: AppState;
  dispatch: Dispatch<Action>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);
// Dispatch never changes, so a component that only sends actions skips every state change.
const AppDispatchContext = createContext<Dispatch<Action> | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(appReducer, initialState, (defaults) => {
    const saved = storage.getTimer();
    return {
      ...defaults,
      ...storage.getState(),
      ...(saved && restoreTimer(saved, Date.now())),
    };
  });

  // Saves only when something saved here changes. Doing it on each tick would let an idle tab write
  // over what another tab just saved.
  const { account, boxes, displayed, sessions } = state;
  const { sessionMode, timerMins, pomoWork, pomoBreak, sessionBox, sound, notify } = state;
  const save = useEffectEvent(() => storage.setState(state));
  useEffect(
    () => save(),
    [
      account,
      boxes,
      displayed,
      sessions,
      sessionMode,
      timerMins,
      pomoWork,
      pomoBreak,
      sessionBox,
      sound,
      notify,
    ],
  );

  return (
    <AppDispatchContext.Provider value={dispatch}>
      <AppContext.Provider value={{ state, dispatch }}>{children}</AppContext.Provider>
    </AppDispatchContext.Provider>
  );
}

export function useAppState() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useAppState must be used within AppProvider');
  }
  return context;
}

export function useAppDispatch() {
  const dispatch = useContext(AppDispatchContext);
  if (!dispatch) {
    throw new Error('useAppDispatch must be used within AppProvider');
  }
  return dispatch;
}

export function useAppActions() {
  const { dispatch, state } = useAppState();

  return {
    closeAddTask: () => dispatch({ type: 'SET_ADD_TASK_MODAL', payload: { visible: false } }),
    updateNewTask: (title?: string, desc?: string) =>
      dispatch({ type: 'UPDATE_NEW_TASK', payload: { title, desc } }),
    toggleTimer: () => {
      if (state.timer.active) {
        if (state.timer.running) {
          dispatch({ type: 'PAUSE_TIMER', now: Date.now() });
        } else {
          dispatch({ type: 'RESUME_TIMER', now: Date.now() });
        }
      } else {
        dispatch({ type: 'TOGGLE_SESSION_POPUP' });
      }
    },
    endSession: () => {
      const endedAt = Date.now();
      const { focusTask, timer } = state;
      dispatch({ type: 'RESET_TIMER', now: endedAt });
      offerUndo({
        message: timer.phase === 'break' ? 'break ended' : 'session ended',
        undo: () =>
          dispatch({
            type: 'RESTORE_TIMER',
            payload: { endedAt, focusTask, timer },
            now: Date.now(),
          }),
        landing: '[aria-label="session timer"]',
      });
    },
    setSessionMode: (mode: SessionMode) => dispatch({ type: 'SET_SESSION_MODE', payload: mode }),
    setTimerMins: (mins: number) => dispatch({ type: 'SET_TIMER_MINS', payload: mins }),
    setPomoWork: (mins: number) => dispatch({ type: 'SET_POMO_WORK', payload: mins }),
    setPomoBreak: (mins: number) => dispatch({ type: 'SET_POMO_BREAK', payload: mins }),
    setSessionBox: (idx: number) => dispatch({ type: 'SET_SESSION_BOX', payload: idx }),
    setAlerts: (alerts: Partial<Pick<AppState, 'sound' | 'notify'>>) =>
      dispatch({ type: 'SET_ALERTS', payload: alerts }),
    toggleSessionPopup: () => dispatch({ type: 'TOGGLE_SESSION_POPUP' }),
    toggleCollection: () => dispatch({ type: 'TOGGLE_COLLECTION' }),
    showInCollection: (id: string) => dispatch({ type: 'TOGGLE_COLLECTION', payload: id }),
    toggleHistory: () => dispatch({ type: 'TOGGLE_HISTORY' }),
    setFocusTask: (task: AppState['focusTask']) =>
      dispatch({ type: 'SET_FOCUS_TASK', payload: task }),
    toggleBlindbox: () => dispatch({ type: 'TOGGLE_BLINDBOX' }),
    toggleFigureDetail: (id?: string) => dispatch({ type: 'TOGGLE_FIGURE_DETAIL', payload: id }),
    completeWorkPhase: (kind: 'timer-work' | 'pomo-work') =>
      dispatch({
        type: 'COMPLETE_WORK_PHASE',
        // When the timer ran out, not when the tab noticed: after sleep that can be hours later.
        payload: {
          kind,
          endedAt: Math.min(state.timer.endsAt, Date.now()),
        },
      }),
    completeBreakPhase: () => dispatch({ type: 'COMPLETE_BREAK_PHASE' }),
    openBlindbox: () => dispatch({ type: 'OPEN_BLINDBOX', payload: 0 }),
    toggleShelf: (id: string) => dispatch({ type: 'TOGGLE_SHELF', payload: id }),
    reorderShelf: (ids: string[]) => dispatch({ type: 'REORDER_SHELF', payload: ids }),
    startWork: () => {
      const t = state.timer;
      dispatch({
        type: 'SET_TIMER',
        now: Date.now(),
        payload: {
          id: crypto.randomUUID(),
          mode: 'pomodoro',
          phase: 'work',
          total: t.work,
          left: t.work,
          running: true,
          active: true,
        },
      });
    },
    startBreak: () =>
      dispatch({
        type: 'SET_TIMER',
        now: Date.now(),
        payload: {
          phase: 'break',
          total: state.timer.brk,
          left: state.timer.brk,
          running: true,
          active: true,
        },
      }),
    startSession: () => {
      // One came in from another device while this window was open.
      if (state.timer.active) return dispatch({ type: 'TOGGLE_SESSION_POPUP' });
      if (state.sessionMode === 'timer') {
        const secs = state.timerMins * 60;
        dispatch({
          type: 'SET_TIMER',
          now: Date.now(),
          payload: {
            id: crypto.randomUUID(),
            mode: 'timer',
            phase: 'work',
            total: secs,
            left: secs,
            running: true,
            active: true,
            work: secs,
            brk: 0,
            box: state.sessionBox,
          },
        });
      } else {
        const workSecs = state.pomoWork * 60;
        dispatch({
          type: 'SET_TIMER',
          now: Date.now(),
          payload: {
            id: crypto.randomUUID(),
            mode: 'pomodoro',
            phase: 'work',
            total: workSecs,
            left: workSecs,
            running: true,
            active: true,
            work: workSecs,
            brk: state.pomoBreak * 60,
            box: state.sessionBox,
          },
        });
      }
      dispatch({ type: 'TOGGLE_SESSION_POPUP' });
    },
    peekSession: () => {
      if (state.timer.active) return dispatch({ type: 'TOGGLE_SESSION_POPUP' });
      const workSecs = 10;
      const breakSecs = state.sessionMode === 'pomodoro' ? state.pomoBreak * 60 : 0;
      dispatch({
        type: 'SET_TIMER',
        now: Date.now(),
        payload: {
          id: crypto.randomUUID(),
          mode: state.sessionMode,
          phase: 'work',
          total: workSecs,
          left: workSecs,
          running: true,
          active: true,
          work: workSecs,
          brk: breakSecs,
          box: state.sessionBox,
        },
      });
      dispatch({ type: 'TOGGLE_SESSION_POPUP' });
    },
    closeComplete: () =>
      dispatch({ type: 'SET_MODAL', payload: { key: 'showSessionComplete', value: false } }),
    blindBoxShake: () => dispatch({ type: 'BLIND_BOX_SHAKE' }),
    blindBoxReveal: (figure: Figure) => dispatch({ type: 'BLIND_BOX_REVEAL', payload: figure }),
    blindBoxNext: () => dispatch({ type: 'BLIND_BOX_NEXT' }),
  };
}
