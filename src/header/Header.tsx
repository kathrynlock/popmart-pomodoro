import * as stylex from '@stylexjs/stylex';
import { useAppState, useAppActions } from '../state/AppContext';
import type { AppState } from '../state/types';
import { Greeting } from './Greeting';
import { SessionControls } from '../timer/SessionControls';
import { breakpoints } from '../styles/breakpoints.stylex';

interface HeaderProps {
  userName: string;
  onRename?: (name: string) => Promise<void> | void;
  still: boolean;
}

function sessionGreeting({ left, phase, total }: AppState['timer'], userName: string) {
  const name = userName && `, ${userName}`;
  if (phase === 'break') {
    return { title: `breathe${name}`, note: 'stretch, sip something, rest your eyes' };
  }
  const progress = total ? 1 - left / total : 0;
  if (progress < 0.25) {
    return { title: `let's do this${name}!`, note: 'settle in and find your flow' };
  }
  if (progress < 0.5) return { title: 'nice and steady…', note: "you're doing beautifully" };
  if (progress < 0.75) return { title: 'half way there!', note: "keep going, you've got this" };
  return { title: 'so close now!', note: 'a blind box is almost yours' };
}

export function Header({ userName, onRename, still }: HeaderProps) {
  const { state } = useAppState();
  const { toggleHistory } = useAppActions();
  const timer = state.timer;

  const greeting = timer.active && sessionGreeting(timer, userName);
  const focusTask = timer.active && timer.phase === 'work' ? state.focusTask : null;

  return (
    <header {...stylex.props(styles.header)}>
      <div {...stylex.props(styles.row, styles.greetingRow)}>
        <div>
          <h1 {...stylex.props(styles.greeting)}>
            {greeting ? greeting.title : <Greeting name={userName} onRename={onRename} />}
          </h1>
          <div
            title={focusTask?.title}
            {...stylex.props(styles.greetingSub, focusTask && styles.focusTask)}
          >
            {focusTask
              ? `focusing on: ${focusTask.title}`
              : greeting
                ? greeting.note
                : 'what shall we get done today?'}
            {!timer.active && (
              <button onClick={toggleHistory} {...stylex.props(styles.history)}>
                focus history
              </button>
            )}
          </div>
        </div>
      </div>

      <SessionControls still={still} />
    </header>
  );
}

const styles = stylex.create({
  header: {
    position: 'relative',
    zIndex: 5,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: {
      default: '24px',
      [breakpoints.mobile]: '14px',
    },
    flexWrap: 'wrap',
    padding: {
      default: '24px 40px 8px',
      [breakpoints.mobile]: '16px 16px 4px',
    },
    flexShrink: 0,
  },
  row: {
    display: 'flex',
    alignItems: 'center',
  },
  greetingRow: {
    gap: '16px',
  },
  greeting: {
    fontFamily: 'Fredoka, sans-serif',
    fontWeight: 600,
    fontSize: {
      default: '40px',
      [breakpoints.mobile]: '30px',
    },
    lineHeight: 1,
    color: '#4A3B52',
    letterSpacing: '0.3px',
    // On a phone, a signed-in person's account button is in this corner.
    marginRight: { default: null, [breakpoints.mobile]: '48px' },
  },
  greetingSub: {
    fontSize: '15px',
    fontWeight: 800,
    color: '#765F80',
    letterSpacing: '0.2px',
    marginTop: '6px',
  },
  // One line, so a long title doesn't push the timer down.
  focusTask: {
    maxWidth: { default: '440px', [breakpoints.mobile]: 'calc(100vw - 32px)' },
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  history: {
    border: 'none',
    cursor: 'pointer',
    background: 'transparent',
    color: '#765F80',
    fontSize: '13px',
    fontWeight: 800,
    marginLeft: '6px',
    padding: '4px',
    marginBlock: '-4px',
    textDecoration: 'underline',
  },
});
