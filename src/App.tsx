import * as stylex from '@stylexjs/stylex';
import { Suspense, useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react';
import { GuestBoard } from './services/GuestBoard';
import { NamePrompt } from './components/modals/NamePrompt';
import { ShareBoard } from './components/ShareBoard';
import { AppProvider, useAppState, useAppActions } from './context/AppContext';
import { Header } from './components/Header';
import { TaskBoard } from './components/TaskBoard';
import { Shelf } from './components/Shelf';
import { UndoToast } from './components/UndoToast';
import { ParticleCanvas } from './components/ParticleCanvas';
import { Atmosphere } from './components/Atmosphere';
import { SessionModal } from './components/modals/SessionModal';
import { AddTaskModal } from './components/modals/AddTaskModal';
import { BlindBoxModal } from './components/modals/BlindBoxModal';
import { HistoryModal } from './components/modals/HistoryModal';
import { CollectionModal } from './components/modals/CollectionModal';
import { SessionCompleteModal } from './components/modals/SessionCompleteModal';
import { FigureDetailModal } from './components/modals/FigureDetailModal';
import { useSharedTimer } from './hooks/useSharedTimer';
import { alertOnce } from './services/alerts';
import { endMessage, tabTitle } from './services/clock';

const NAME_KEY = 'focus-friends-user-name';

// null = not asked yet, '' = user skipped
function loadName(): string | null {
  try {
    return localStorage.getItem(NAME_KEY);
  } catch {
    return null;
  }
}

type BoardProvider = ComponentType<{ children: ReactNode }>;

// `save` is missing until the account can take a new name.
export type AccountName = { name: string; save?: (name: string) => Promise<void> };

const useNoAccountName = (): AccountName | null => null;

interface AppProps {
  BoardProvider?: BoardProvider;
  useAccountName?: (typedName: string | null) => AccountName | null; // null while signed out
  canShareShelf?: boolean; // the server has the /shelf page that links open
}

function AppContent({
  BoardProvider = GuestBoard,
  canShareShelf = false,
  useAccountName = useNoAccountName,
}: AppProps) {
  const [storedName, setStoredName] = useState<string | null>(loadName);
  const accountName = useAccountName(storedName);

  const saveName = (name: string) => {
    setStoredName(name);
    try {
      localStorage.setItem(NAME_KEY, name);
    } catch {
      // ignore storage failures; name just won't persist
    }
  };

  const { state, dispatch } = useAppState();
  const { timer, sound, notify } = state;
  const { completeWorkPhase, completeBreakPhase } = useAppActions();
  useSharedTimer();

  useEffect(() => {
    if (!state.timer.running) return;

    const tick = () => dispatch({ type: 'TICK_TIMER', now: Date.now() });
    const interval = setInterval(tick, 1000);
    // Hidden tabs get few timer callbacks: catch up as soon as the tab is shown again.
    document.addEventListener('visibilitychange', tick);
    // Keeps the end on time, and the tab's countdown moving, while the tab is hidden.
    const worker = new Worker(new URL('./services/ticker.worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.addEventListener('message', () => {
      if (document.hidden) tick();
    });

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', tick);
      worker.terminate();
    };
  }, [state.timer.running, dispatch]);

  useEffect(() => {
    if (timer.left === 0 && timer.active && timer.running) {
      const working = timer.phase === 'work';
      void alertOnce(`${timer.id}-${timer.phase}`, {
        ...endMessage(timer.phase),
        sound,
        notify,
      });
      if (working) completeWorkPhase(timer.mode === 'pomodoro' ? 'pomo-work' : 'timer-work');
      else completeBreakPhase();
    }
  }, [timer, sound, notify, completeWorkPhase, completeBreakPhase]);

  const title = tabTitle(state);
  useEffect(() => {
    document.title = title;
  }, [title]);

  // A timer tick or a keystroke re-renders this component. Handing React the same board element
  // lets it skip the board, so only the parts that read the changed state render again.
  const board = useMemo(
    () => (
      <BoardProvider>
        <TaskBoard />
        <AddTaskModal />
        <ShareBoard />
      </BoardProvider>
    ),
    [BoardProvider],
  );
  const askingName = storedName === null && !accountName;
  const modalOpen =
    askingName ||
    state.showSessionPopup ||
    state.showSessionComplete ||
    state.showCollection ||
    state.showAddTask ||
    state.showBlindbox ||
    state.showFigureDetail ||
    state.showHistory;
  // Each frame the floating decorations move costs CPU and GPU, and under a modal it also redraws
  // the modal's full-screen backdrop blur. Hold them still while the timer runs or a modal is open.
  const decorationsStill = state.timer.running || modalOpen;

  return (
    <>
      <ParticleCanvas />
      <div {...stylex.props(styles.app)}>
        <Atmosphere still={decorationsStill} />
        <Header
          onRename={accountName ? accountName.save : saveName}
          userName={accountName?.name ?? storedName ?? ''}
          still={decorationsStill}
        />
        {board}
        <UndoToast />
        <Shelf canShare={canShareShelf} />

        {state.showSessionPopup && <SessionModal />}
        {state.showBlindbox && <BlindBoxModal />}
        {state.showCollection && <CollectionModal />}
        {state.showHistory && <HistoryModal />}
        {state.showFigureDetail && <FigureDetailModal />}
        {state.showSessionComplete && <SessionCompleteModal />}
        {askingName && <NamePrompt onSubmit={saveName} onSkip={() => saveName('')} />}
      </div>
    </>
  );
}

function App(props: AppProps) {
  return (
    <Suspense>
      <AppProvider>
        <AppContent {...props} />
      </AppProvider>
    </Suspense>
  );
}

export default App;

const styles = stylex.create({
  app: {
    height: '100dvh',
    // The page covers the whole phone screen, so keep clear of the notch. Shelf handles the bottom.
    paddingTop: 'env(safe-area-inset-top)',
    paddingLeft: 'env(safe-area-inset-left)',
    paddingRight: 'env(safe-area-inset-right)',
    position: 'relative',
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
    background: '#FBF7F0',
    backgroundImage: 'radial-gradient(rgba(211, 182, 240, 0.34) 1.4px, transparent 1.4px)',
    backgroundSize: '26px 26px',
  },
});
