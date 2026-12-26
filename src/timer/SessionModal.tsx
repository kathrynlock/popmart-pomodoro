import * as stylex from '@stylexjs/stylex';
import { useAppState, useAppActions } from '../state/AppContext';
import { breakpoints } from '../styles/breakpoints.stylex';
import { useBoardLink } from '../board/boardLink';
import { prepareSound } from './alerts';
import { Modal } from '../ui/Modal';
import { ScrollingCard } from '../ui/ScrollingCard';
import { AlertSettings } from './AlertSettings';
import { BoxColorPicker } from './BoxColorPicker';
import { MinuteStepper } from './MinuteStepper';
import { sessionStyles } from './sessionStyles';
import { TaskPicker } from './TaskPicker';

export function SessionModal() {
  const { state } = useAppState();
  const {
    toggleSessionPopup,
    setSessionMode,
    setTimerMins,
    setPomoWork,
    setPomoBreak,
    startSession,
    peekSession,
    setFocusTask,
  } = useAppActions();
  const board = useBoardLink();

  const unfinished = board?.tasks.filter(({ status }) => status !== 'done') ?? [];
  const picked = unfinished.find(
    ({ id, title }) => id === state.focusTask?.id && title === state.focusTask.title,
  );
  const start = (begin: () => void) => {
    // Without the board, there's no telling whether the task is still there.
    if (board && !picked) setFocusTask(null);
    if (picked?.status === 'backlog') board?.moveTask(picked.id, 'progress');
    if (state.sound) prepareSound();
    begin();
  };

  const isTimerMode = state.sessionMode === 'timer';

  return (
    <Modal label="start a session" onClose={toggleSessionPopup}>
      <ScrollingCard
        centered
        onClose={toggleSessionPopup}
        width="440px"
        heading={<h1 {...stylex.props(styles.title)}>start a session</h1>}
      >
        <div {...stylex.props(styles.subtitle)}>pick your focus style</div>
        <div role="group" aria-label="focus style" {...stylex.props(styles.modeSwitch)}>
          <button
            onClick={() => setSessionMode('timer')}
            aria-pressed={isTimerMode}
            {...stylex.props(styles.mode, isTimerMode && styles.modeSelected)}
          >
            ⏱ just a timer
          </button>
          <button
            onClick={() => setSessionMode('pomodoro')}
            aria-pressed={!isTimerMode}
            {...stylex.props(styles.mode, !isTimerMode && styles.modeSelected)}
          >
            🍅 pomodoro
          </button>
        </div>

        {isTimerMode ? (
          <div {...stylex.props(styles.timerSection)}>
            <div {...stylex.props(sessionStyles.label)}>focus for</div>
            <MinuteStepper
              kind="timer"
              min={5}
              max={120}
              step={5}
              value={state.timerMins}
              onChange={setTimerMins}
            />
            <div {...stylex.props(sessionStyles.options)}>
              {[15, 25, 45, 60].map((m) => (
                <button
                  key={m}
                  onClick={() => setTimerMins(m)}
                  aria-pressed={state.timerMins === m}
                  {...stylex.props(
                    sessionStyles.option,
                    styles.minutesPreset,
                    state.timerMins === m && sessionStyles.optionSelected,
                  )}
                >
                  {m} min
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div {...stylex.props(styles.pomodoroSection)}>
            <div {...stylex.props(styles.pomoRow, styles.focusRow)}>
              <span {...stylex.props(styles.pomoLabelWrap)}>
                <span {...stylex.props(styles.pomoLabel)}>focus</span>
              </span>
              <MinuteStepper
                kind="focus"
                min={5}
                max={90}
                step={5}
                value={state.pomoWork}
                onChange={setPomoWork}
              />
            </div>
            <div {...stylex.props(styles.pomoRow, styles.breakRow)}>
              <span {...stylex.props(styles.pomoLabelWrap)}>
                <span {...stylex.props(styles.pomoLabel)}>break</span>
              </span>
              <MinuteStepper
                kind="break"
                min={1}
                max={30}
                step={1}
                value={state.pomoBreak}
                onChange={setPomoBreak}
              />
            </div>
            <div {...stylex.props(styles.ratios)}>
              <button
                onClick={() => {
                  setPomoWork(25);
                  setPomoBreak(5);
                }}
                {...stylex.props(styles.ratio)}
              >
                25 · 5
              </button>
              <button
                onClick={() => {
                  setPomoWork(50);
                  setPomoBreak(10);
                }}
                {...stylex.props(styles.ratio)}
              >
                50 · 10
              </button>
            </div>
          </div>
        )}

        <TaskPicker picked={picked} unfinished={unfinished} />
        <AlertSettings />
        <BoxColorPicker />

        <button onClick={() => start(startSession)} {...stylex.props(styles.start)}>
          start ·{' '}
          {isTimerMode ? `${state.timerMins} min` : `${state.pomoWork} + ${state.pomoBreak} min`}
        </button>

        <div {...stylex.props(styles.linkRow)}>
          <button onClick={() => start(peekSession)} {...stylex.props(styles.link, styles.peek)}>
            or try a 10-second peek
          </button>
        </div>

        <div {...stylex.props(styles.linkRow)}>
          <button onClick={toggleSessionPopup} {...stylex.props(styles.link, styles.later)}>
            maybe later
          </button>
        </div>
      </ScrollingCard>
    </Modal>
  );
}

const styles = stylex.create({
  title: {
    fontFamily: 'Fredoka, sans-serif',
    fontWeight: 600,
    fontSize: '27px',
  },
  subtitle: {
    fontSize: '14px',
    color: '#765F80',
    fontWeight: 700,
    marginTop: '-6px',
  },
  modeSwitch: {
    display: 'flex',
    gap: '6px',
    background: '#F4EEF8',
    borderRadius: '18px',
    padding: '5px',
    marginTop: '18px',
  },
  mode: {
    flex: 1,
    border: 'none',
    cursor: 'pointer',
    borderRadius: '14px',
    padding: '11px',
    fontWeight: 900,
    fontSize: '14px',
    background: 'transparent',
    color: '#765F80',
    boxShadow: 'none',
    transition: 'all 0.14s ease',
  },
  modeSelected: {
    background: '#ffffff',
    color: '#4A3B52',
    boxShadow: '0 4px 10px rgba(74,59,82,.12)',
  },
  timerSection: {
    marginTop: '22px',
  },
  // All four share one row on a phone, unless the text is large.
  minutesPreset: {
    flex: { default: null, [breakpoints.mobile]: '1 1 0' },
    minWidth: 'max-content',
    paddingInline: { default: '14px', [breakpoints.mobile]: '4px' },
  },
  pomodoroSection: {
    marginTop: '18px',
    display: 'flex',
    flexDirection: 'column',
    gap: '11px',
  },
  pomoRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: '18px',
    padding: '11px 14px 11px 18px',
  },
  focusRow: {
    background: '#FFF8F0',
    border: '2px solid #FFDDB8',
  },
  breakRow: {
    background: '#F1F8FE',
    border: '2px solid #D0E6F7',
  },
  pomoLabelWrap: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
  },
  pomoLabel: {
    fontWeight: 900,
    fontSize: '15px',
    color: '#4A3B52',
  },
  ratios: {
    display: 'flex',
    justifyContent: 'center',
    gap: '8px',
  },
  ratio: {
    border: 'none',
    cursor: 'pointer',
    background: '#F4EEF8',
    color: '#6E5A78',
    borderRadius: '14px',
    padding: '7px 14px',
    fontWeight: 900,
    fontSize: '13px',
    transition: 'all 0.14s ease',
  },
  start: {
    marginTop: '22px',
    width: '100%',
    border: 'none',
    cursor: 'pointer',
    background: '#F5A0C4',
    color: '#5B2340',
    borderRadius: '18px',
    padding: '16px',
    fontWeight: 900,
    fontSize: '17px',
    boxShadow: {
      default: '0 7px 0 #E27FAB',
      ':active': '0 3px 0 #E27FAB',
    },
    transform: {
      default: null,
      ':active': 'translateY(4px)',
    },
    transition: 'all 0.12s ease',
  },
  linkRow: {
    marginTop: { default: '8px', [breakpoints.mobile]: '24px' },
    textAlign: 'center',
  },
  link: {
    border: 'none',
    cursor: 'pointer',
    background: 'transparent',
    fontWeight: 800,
    padding: '4px 8px',
    marginBlock: '-4px',
    transition: 'color 0.2s ease',
  },
  peek: {
    color: {
      default: '#765F80',
      ':hover': { default: null, [breakpoints.mouse]: '#4A3B52' },
    },
    fontSize: '13px',
  },
  later: {
    color: {
      default: '#765F80',
      ':hover': { default: null, [breakpoints.mouse]: '#4A3B52' },
    },
    fontSize: '14px',
  },
});
