import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';
import { useAppState, useAppActions } from '../../context/AppContext';
import { BLIND_BOXES } from '../../data/figures';
import { breakpoints } from '../../styles/breakpoints.stylex';
import { useBoardLink } from '../../services/boardLink';
import {
  canNotify,
  needsHomeScreen,
  notifyAllowed,
  notifyBlocked,
  playChime,
  prepareSound,
} from '../../services/alerts';
import { Modal } from './Modal';
import { ScrollingCard } from './ScrollingCard';

const TASK_GROUPS = [
  { label: 'in progress', status: 'progress' },
  { label: 'backlog', status: 'backlog' },
];

export function SessionModal() {
  const { state } = useAppState();
  return state.showSessionPopup && <SessionForm />;
}

function SessionForm() {
  const { state } = useAppState();
  const {
    toggleSessionPopup,
    setSessionMode,
    setTimerMins,
    setPomoWork,
    setPomoBreak,
    setSessionBox,
    startSession,
    peekSession,
    setFocusTask,
    setAlerts,
  } = useAppActions();
  const board = useBoardLink();

  const unfinished = board?.tasks.filter(({ status }) => status !== 'done') ?? [];
  const picked = unfinished.find(
    ({ id, title }) => id === state.focusTask?.id && title === state.focusTask.title,
  );
  // The picked task can be finished or removed in another tab or device while this is open.
  const [lastPicked, setLastPicked] = useState(picked);
  if (picked && picked.id !== lastPicked?.id) setLastPicked(picked);
  const gone = board && !picked ? lastPicked : undefined;
  const goneTo = board?.tasks.some(({ id }) => id === gone?.id) ? 'already done' : 'gone';
  const choose = (id: number) => {
    setLastPicked(undefined);
    const task = unfinished.find((candidate) => candidate.id === id);
    setFocusTask(task ? { id: task.id, title: task.title } : null);
  };
  const start = (begin: () => void) => {
    if (!picked) setFocusTask(null);
    else if (picked.status === 'backlog') board?.moveTask(picked.id, 'progress');
    if (state.sound) prepareSound();
    begin();
  };

  // Read on each render: people can change it in the browser's own settings.
  const notifying = state.notify && notifyAllowed();
  const toggleNotify = async () => {
    if (!notifyAllowed()) await Notification.requestPermission();
    setAlerts({ notify: !notifying });
  };
  const toggleSound = () => {
    setAlerts({ sound: !state.sound });
    // Turning it on plays it, so people know what to listen for.
    if (!state.sound) void playChime();
  };

  const isTimerMode = state.sessionMode === 'timer';
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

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
            <div {...stylex.props(styles.sectionLabel)}>focus for</div>
            <div {...stylex.props(styles.stepper)}>
              <button
                onClick={() => setTimerMins(clamp(state.timerMins - 5, 5, 120))}
                aria-label="5 minutes less"
                {...stylex.props(styles.step, styles.minus)}
              >
                –
              </button>
              <div aria-live="polite" {...stylex.props(styles.minutes)}>
                {String(state.timerMins).padStart(2, '0')}:00
              </div>
              <button
                onClick={() => setTimerMins(clamp(state.timerMins + 5, 5, 120))}
                aria-label="5 minutes more"
                {...stylex.props(styles.step, styles.plus)}
              >
                +
              </button>
            </div>
            <div {...stylex.props(styles.presets)}>
              {[15, 25, 45, 60].map((m) => (
                <button
                  key={m}
                  onClick={() => setTimerMins(m)}
                  aria-pressed={state.timerMins === m}
                  {...stylex.props(
                    styles.preset,
                    styles.minutesPreset,
                    state.timerMins === m && styles.presetSelected,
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
              <div {...stylex.props(styles.pomoStepper)}>
                <button
                  onClick={() => setPomoWork(clamp(state.pomoWork - 5, 5, 90))}
                  aria-label="focus 5 minutes less"
                  {...stylex.props(styles.smallStep, styles.focusStep)}
                >
                  –
                </button>
                <span aria-live="polite" {...stylex.props(styles.pomoValue)}>
                  {state.pomoWork} min
                </span>
                <button
                  onClick={() => setPomoWork(clamp(state.pomoWork + 5, 5, 90))}
                  aria-label="focus 5 minutes more"
                  {...stylex.props(styles.smallStep, styles.focusStep)}
                >
                  +
                </button>
              </div>
            </div>
            <div {...stylex.props(styles.pomoRow, styles.breakRow)}>
              <span {...stylex.props(styles.pomoLabelWrap)}>
                <span {...stylex.props(styles.pomoLabel)}>break</span>
              </span>
              <div {...stylex.props(styles.pomoStepper)}>
                <button
                  onClick={() => setPomoBreak(clamp(state.pomoBreak - 1, 1, 30))}
                  aria-label="break 1 minute less"
                  {...stylex.props(styles.smallStep, styles.breakStep)}
                >
                  –
                </button>
                <span aria-live="polite" {...stylex.props(styles.pomoValue)}>
                  {state.pomoBreak} min
                </span>
                <button
                  onClick={() => setPomoBreak(clamp(state.pomoBreak + 1, 1, 30))}
                  aria-label="break 1 minute more"
                  {...stylex.props(styles.smallStep, styles.breakStep)}
                >
                  +
                </button>
              </div>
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

        {unfinished.length > 0 && (
          <label {...stylex.props(styles.taskSection)}>
            <span {...stylex.props(styles.sectionLabel)}>what's it for?</span>
            <select
              onChange={(e) => choose(Number(e.target.value))}
              value={picked?.id ?? ''}
              {...stylex.props(styles.taskSelect)}
            >
              <option value="">nothing in particular</option>
              {TASK_GROUPS.map(({ label, status }) => {
                const tasks = unfinished.filter((task) => task.status === status);
                return (
                  tasks.length > 0 && (
                    <optgroup key={status} label={label}>
                      {tasks.map(({ id, title }) => (
                        <option key={id} value={id}>
                          {title}
                        </option>
                      ))}
                    </optgroup>
                  )
                );
              })}
            </select>
          </label>
        )}
        <div role="status" {...stylex.props(styles.rewardNote)}>
          {gone && `“${gone.title}” is ${goneTo}, so nothing is picked now`}
        </div>

        <div {...stylex.props(styles.taskSection)}>
          <div {...stylex.props(styles.sectionLabel)}>when time's up</div>
          <div {...stylex.props(styles.presets, styles.alerts)}>
            <button
              onClick={toggleSound}
              aria-pressed={state.sound}
              {...stylex.props(styles.preset, state.sound && styles.presetSelected)}
            >
              {state.sound ? '🔔 sound on' : '🔕 sound off'}
            </button>
            {canNotify(state.account !== null) && (
              <button
                onClick={() => void toggleNotify()}
                aria-pressed={notifying}
                {...stylex.props(styles.preset, notifying && styles.presetSelected)}
              >
                {notifying ? '💬 notification on' : '💬 notification off'}
              </button>
            )}
          </div>
          {state.notify && notifyBlocked() && (
            <div {...stylex.props(styles.rewardNote)}>
              your browser is blocking notifications — you can allow them in its site settings
            </div>
          )}
          {needsHomeScreen && state.account !== null && (
            <div {...stylex.props(styles.rewardNote)}>
              to get an alert when your phone is locked, add Focus Friends to your Home Screen (in
              the share menu) and open it from there
            </div>
          )}
        </div>

        <div {...stylex.props(styles.reward)}>
          <div {...stylex.props(styles.sectionLabel)}>pick your box’s wrapping</div>
          <div {...stylex.props(styles.rewardNote)}>
            just the color. you'll choose which set to open when you finish
          </div>
          <div role="group" aria-label="box wrapping" {...stylex.props(styles.boxes)}>
            {BLIND_BOXES.map((box, i) => (
              <button
                key={i}
                onClick={() => setSessionBox(i)}
                aria-label={`${box.name} box`}
                aria-pressed={state.sessionBox === i}
                {...stylex.props(styles.box, state.sessionBox === i && styles.boxSelected)}
              >
                <div {...stylex.props(styles.swatch, boxFill.color(box.color))}>
                  <div {...stylex.props(styles.ribbon, styles.ribbonVertical)} />
                  <div {...stylex.props(styles.ribbon, styles.ribbonHorizontal)} />
                </div>
              </button>
            ))}
          </div>
        </div>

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
  sectionLabel: {
    fontSize: '11px',
    fontWeight: 900,
    letterSpacing: '1.4px',
    textTransform: 'uppercase',
    color: '#765F80',
  },
  stepper: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '20px',
    marginTop: '10px',
  },
  step: {
    border: 'none',
    cursor: 'pointer',
    flex: 'none',
    width: '44px',
    height: '44px',
    borderRadius: '50%',
    fontSize: '24px',
    fontWeight: 900,
    lineHeight: 1,
    transition: 'transform 0.12s ease',
    transform: {
      default: null,
      ':active': 'scale(0.92)',
    },
  },
  minus: {
    background: '#F4EEF8',
    color: '#765F80',
  },
  plus: {
    background: '#FFE0BE',
    color: '#855425',
  },
  minutes: {
    fontFamily: 'Nunito, sans-serif',
    fontWeight: 900,
    // Already large, and there's no room beside it on a phone. In points, 52px, because the build
    // turns every pixel here into rem.
    fontSize: 'min(3.25rem, 39pt)',
    lineHeight: 1,
    color: '#4A3B52',
    fontVariantNumeric: 'tabular-nums',
    minWidth: '160px',
  },
  presets: {
    display: 'flex',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: '8px',
    marginTop: '14px',
  },
  preset: {
    border: 'none',
    cursor: 'pointer',
    background: '#F6EFF7',
    color: '#6E5A78',
    borderRadius: '14px',
    padding: '8px 14px',
    fontWeight: 900,
    fontSize: '13px',
    transition: 'all 0.14s ease',
  },
  // All four share one row on a phone, unless the text is large.
  minutesPreset: {
    flex: { default: null, [breakpoints.mobile]: '1 1 0' },
    minWidth: 'max-content',
    paddingInline: { default: '14px', [breakpoints.mobile]: '4px' },
  },
  alerts: {
    marginTop: '8px',
  },
  presetSelected: {
    background: '#FFDDB8',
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
  pomoStepper: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
  },
  smallStep: {
    border: 'none',
    cursor: 'pointer',
    width: '34px',
    height: '34px',
    borderRadius: '50%',
    background: '#fff',
    fontSize: '20px',
    fontWeight: 900,
    lineHeight: 1,
    boxShadow: '0 2px 6px rgba(74,59,82,.1)',
    transition: 'transform 0.12s ease',
    transform: {
      default: null,
      ':active': 'scale(0.92)',
    },
  },
  focusStep: {
    color: '#855425',
  },
  breakStep: {
    color: '#3A6E9C',
  },
  pomoValue: {
    fontWeight: 900,
    fontSize: '16px',
    color: '#4A3B52',
    minWidth: '60px',
    textAlign: 'center',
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
  taskSection: {
    display: 'block',
    marginTop: '20px',
  },
  // 16px, because iPhones zoom in on smaller fields.
  taskSelect: {
    display: 'block',
    width: '100%',
    marginTop: '8px',
    border: '2px solid #EEE4F2',
    borderRadius: '16px',
    background: '#FCFAFE',
    color: '#4A3B52',
    cursor: 'pointer',
    fontFamily: 'inherit',
    fontSize: '16px',
    fontWeight: 700,
    padding: '11px 12px',
    textOverflow: 'ellipsis',
  },
  reward: {
    marginTop: '22px',
    borderTop: '2px dashed #F0E8F4',
    paddingTop: '18px',
  },
  rewardNote: {
    fontSize: '12px',
    color: '#765F80',
    fontWeight: 700,
    marginTop: '3px',
  },
  boxes: {
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: { default: '8px', [breakpoints.mobile]: '2px' },
    marginTop: '14px',
  },
  box: {
    border: '3px solid transparent',
    cursor: 'pointer',
    background: 'transparent',
    borderRadius: '16px',
    padding: { default: '4px', [breakpoints.mobile]: '1px' },
    transition: 'transform 0.14s ease',
    transform: 'none',
  },
  boxSelected: {
    border: '3px solid #F5A0C4',
    transform: 'translateY(-4px)',
  },
  swatch: {
    position: 'relative',
    width: { default: '44px', [breakpoints.mobile]: '36px' },
    height: { default: '40px', [breakpoints.mobile]: '34px' },
    borderRadius: '11px',
    boxShadow: '0 4px 10px rgba(74,59,82,.14)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ribbon: {
    position: 'absolute',
    background: 'rgba(255,255,255,.65)',
  },
  ribbonVertical: {
    left: '50%',
    top: 0,
    bottom: 0,
    width: '8px',
    marginLeft: '-4px',
  },
  ribbonHorizontal: {
    top: '50%',
    left: 0,
    right: 0,
    height: '8px',
    marginTop: '-4px',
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
    marginTop: '8px',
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
      ':hover': '#4A3B52',
    },
    fontSize: '13px',
  },
  later: {
    color: {
      default: '#765F80',
      ':hover': '#4A3B52',
    },
    fontSize: '14px',
  },
});

const boxFill = stylex.create({
  color: (color: string) => ({ background: color }),
});
