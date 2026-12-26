import * as stylex from '@stylexjs/stylex';
import { breakpoints } from '../styles/breakpoints.stylex';
import { useEffect } from 'react';
import { useAppState, useAppActions } from '../state/AppContext';
import { useBoardLink } from '../board/boardLink';
import { prepareSound } from './alerts';
import { confetti } from '../ui/particles';
import { closeWindow } from '../ui/closeWindow';
import { Modal } from '../ui/Modal';
import { ModalCard } from '../ui/ModalCard';

export function SessionCompleteModal() {
  const { state } = useAppState();
  const { openBlindbox, startBreak, startWork, closeComplete, setFocusTask } = useAppActions();
  const board = useBoardLink();

  useEffect(() => {
    confetti(window.innerWidth / 2, window.innerHeight / 2, { count: 80, power: 9 });
  }, []);

  const ck = state.completeKind;
  const { focusTask } = state;
  const task = board?.tasks.find(
    ({ id, title }) => id === focusTask?.id && title === focusTask.title,
  );
  const bm = Math.round(state.timer.brk / 60);

  let title: string;
  let text: string;
  let primaryLabel: string;
  // `button` is the one that was pressed.
  let primary: (button: Element) => void;
  let showUnbox = false;
  let finishLabel: string;

  if (ck === 'pomo-break') {
    title = "break's over!";
    text = "feeling refreshed? let's do one more focus block.";
    primaryLabel = 'start focus';
    primary = (button) => {
      if (board && (!task || task.status === 'done')) setFocusTask(null);
      if (state.sound) prepareSound();
      closeWindow(button, startWork);
    };
    finishLabel = "i'm done for now";
  } else if (ck === 'pomo-work') {
    title = 'focus block done!';
    text = `lovely work -- your blind box is ready. take a ${bm}-min break?`;
    primaryLabel = `take a ${bm} min break`;
    primary = (button) => {
      if (state.sound) prepareSound();
      closeWindow(button, startBreak);
    };
    showUnbox = true;
    finishLabel = 'finish for now';
  } else {
    title = 'nice work!';
    text = 'you focused beautifully and earned your blind box -- time to unbox it';
    primaryLabel = 'open my blind box';
    primary = (button) => {
      closeWindow(button, () => {
        closeComplete();
        openBlindbox();
      });
    };
    finishLabel = 'save it for later';
  }

  if (task && ck !== 'pomo-break') {
    text = task.status === 'done' ? `“${task.title}” is done!` : `you focused on “${task.title}”`;
  }

  return (
    <Modal label={title} onClose={closeComplete}>
      <ModalCard style={styles.card}>
        <h1 {...stylex.props(styles.title)}>{title}</h1>
        <div {...stylex.props(styles.text)}>{text}</div>

        {task && task.status !== 'done' && ck !== 'pomo-break' && (
          <button
            onClick={() => board?.moveTask(task.id, 'done')}
            {...stylex.props(styles.button, styles.finishTask)}
          >
            ✓ mark it done
          </button>
        )}

        <button
          onClick={(event) => primary(event.currentTarget)}
          {...stylex.props(styles.button, styles.primary)}
        >
          {primaryLabel}
        </button>

        {showUnbox && (
          <button onClick={openBlindbox} {...stylex.props(styles.button, styles.unbox)}>
            unbox now
          </button>
        )}

        <button
          onClick={(event) => closeWindow(event.currentTarget, closeComplete)}
          {...stylex.props(styles.finish)}
        >
          {finishLabel}
        </button>
      </ModalCard>
    </Modal>
  );
}

const styles = stylex.create({
  card: {
    padding: '38px 36px',
    width: '420px',
    textAlign: 'center',
  },
  title: {
    fontFamily: 'Fredoka, sans-serif',
    fontWeight: 600,
    fontSize: '30px',
  },
  text: {
    fontSize: '15px',
    color: '#765F80',
    fontWeight: 700,
    marginTop: '6px',
    lineHeight: '1.45',
    overflowWrap: 'anywhere',
  },
  button: {
    width: '100%',
    cursor: 'pointer',
    borderRadius: '20px',
    fontWeight: 900,
    transition: 'all 0.12s ease',
  },
  primary: {
    marginTop: '26px',
    background: '#FFC58A',
    color: '#744213',
    padding: '16px',
    fontSize: '17px',
    boxShadow: {
      default: '0 7px 0 #F0AE6C',
      ':active': '0 3px 0 #F0AE6C',
    },
    transform: {
      default: null,
      ':active': 'translateY(4px)',
    },
  },
  finishTask: {
    marginTop: '16px',
    background: '#DBF0BA',
    color: '#4F6A24',
    padding: '14px',
    fontSize: '15px',
  },
  unbox: {
    marginTop: '12px',
    background: '#D3B6F0',
    color: '#5B3E77',
    padding: '14px',
    fontSize: '15px',
    boxShadow: {
      default: '0 6px 0 #BE9BE0',
      ':active': '0 3px 0 #BE9BE0',
    },
    transform: {
      default: null,
      ':active': 'translateY(3px)',
    },
  },
  finish: {
    marginTop: '14px',
    cursor: 'pointer',
    color: {
      default: '#765F80',
      ':hover': { default: null, [breakpoints.mouse]: '#4A3B52' },
    },
    fontWeight: 800,
    fontSize: '14px',
    transition: 'color 0.2s ease',
  },
});
