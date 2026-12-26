import * as stylex from '@stylexjs/stylex';
import { Suspense, useMemo, type ComponentType, type ReactNode } from 'react';
import { GuestBoard } from './services/GuestBoard';
import { NamePrompt } from './components/modals/NamePrompt';
import { ShareBoard } from './components/ShareBoard';
import { AppProvider, useAppState } from './context/AppContext';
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
import { useTimer } from './hooks/useTimer';
import { useUserName, type UseAccountName } from './hooks/useUserName';

type BoardProvider = ComponentType<{ children: ReactNode }>;

const useNoAccountName: UseAccountName = () => null;

interface AppProps {
  BoardProvider?: BoardProvider;
  useAccountName?: UseAccountName;
  canShareShelf?: boolean; // the server has the /shelf page that links open
}

function AppContent({
  BoardProvider = GuestBoard,
  canShareShelf = false,
  useAccountName = useNoAccountName,
}: AppProps) {
  const { state } = useAppState();
  const { askingName, rename, saveTypedName, userName } = useUserName(useAccountName);
  useTimer();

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
        <Header onRename={rename} userName={userName} still={decorationsStill} />
        {board}
        <UndoToast />
        <Shelf canShare={canShareShelf} />

        {state.showSessionPopup && <SessionModal />}
        {state.showBlindbox && <BlindBoxModal />}
        {state.showCollection && <CollectionModal />}
        {state.showHistory && <HistoryModal />}
        {state.showFigureDetail && <FigureDetailModal />}
        {state.showSessionComplete && <SessionCompleteModal />}
        {askingName && <NamePrompt onSubmit={saveTypedName} onSkip={() => saveTypedName('')} />}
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
