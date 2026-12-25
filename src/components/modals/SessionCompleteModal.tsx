import * as stylex from '@stylexjs/stylex';
import { useEffect } from 'react';
import { useAppState, useAppActions } from '../../context/AppContext';
import { useBoardLink } from '../../services/boardLink';
import { prepareSound } from '../../services/alerts';
import { useParticleEffects } from '../../hooks/useParticleEffects';

export function SessionCompleteModal() {
  const { state } = useAppState();
  const { toggleBlindbox, startBreak, startWork, closeComplete, setFocusTask } = useAppActions();
  const board = useBoardLink();
  const { confetti } = useParticleEffects();

  useEffect(() => {
    if (state.showSessionComplete) {
      const cx = window.innerWidth / 2;
      const cy = window.innerHeight / 2;
      confetti(cx, cy, { count: 80, power: 9 });
    }
  }, [state.showSessionComplete, confetti]);

  if (!state.showSessionComplete) return null;

  const ck = state.completeKind;
  const { focusTask } = state;
  const task = board?.tasks.find(
    ({ id, title }) => id === focusTask?.id && title === focusTask.title,
  );
  const bm = Math.round((state.timer.brk || 0) / 60);

  let title = 'nice work!';
  let text = '';
  let primaryLabel = '';
  let primary = () => {};
  let showUnbox = false;
  let finishLabel = 'save it for later';

  if (ck === 'pomo-break') {
    title = "break's over!";
    text = "feeling refreshed? let's do one more focus block.";
    primaryLabel = 'start focus';
    primary = () => {
      if (board && (!task || task.status === 'done')) setFocusTask(null);
      if (state.sound) prepareSound();
      startWork();
    };
    finishLabel = "i'm done for now";
  } else if (ck === 'pomo-work') {
    title = 'focus block done!';
    text = `lovely work -- your blind box is ready. take a ${bm}-min break?`;
    primaryLabel = `take a ${bm} min break`;
    primary = () => {
      if (state.sound) prepareSound();
      startBreak();
    };
    showUnbox = true;
    finishLabel = 'finish for now';
  } else {
    title = 'nice work!';
    text = 'you focused beautifully and earned your blind box -- time to unbox it';
    primaryLabel = 'open my blind box';
    primary = () => {
      closeComplete();
      toggleBlindbox();
    };
    finishLabel = 'save it for later';
  }

  if (task && ck !== 'pomo-break') {
    text = task.status === 'done' ? `“${task.title}” is done!` : `you focused on “${task.title}”`;
  }

  return (
    <div onClick={closeComplete} {...stylex.props(styles.backdrop)}>
      <div onClick={(e) => e.stopPropagation()} {...stylex.props(styles.card)}>
        <div {...stylex.props(styles.title)}>{title}</div>
        <div {...stylex.props(styles.text)}>{text}</div>

        {task && task.status !== 'done' && ck !== 'pomo-break' && (
          <button
            onClick={() => board?.moveTask(task.id, 'done')}
            {...stylex.props(styles.button, styles.finishTask)}
          >
            ✓ mark it done
          </button>
        )}

        <button onClick={primary} {...stylex.props(styles.button, styles.primary)}>
          {primaryLabel}
        </button>

        {showUnbox && (
          <button onClick={toggleBlindbox} {...stylex.props(styles.button, styles.unbox)}>
            unbox now
          </button>
        )}

        <button onClick={closeComplete} {...stylex.props(styles.finish)}>
          {finishLabel}
        </button>
      </div>
    </div>
  );
}

const styles = stylex.create({
  backdrop: {
    position: 'fixed',
    inset: 0,
    zIndex: 70,
    background: 'rgba(74, 59, 82, 0.32)',
    backdropFilter: 'blur(3px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '20px',
    animation: 'ffFade 0.2s ease',
  },
  card: {
    background: '#fff',
    borderRadius: '30px',
    padding: '38px 36px',
    width: '420px',
    maxWidth: '100%',
    boxShadow: '0 30px 70px rgba(74, 59, 82, 0.28)',
    animation: 'ffModalIn 0.35s cubic-bezier(0.2, 0.9, 0.3, 1.2)',
    textAlign: 'center',
  },
  title: {
    fontFamily: 'Fredoka, sans-serif',
    fontWeight: 600,
    fontSize: '30px',
  },
  text: {
    fontSize: '15px',
    color: '#9B84A6',
    fontWeight: 700,
    marginTop: '6px',
    lineHeight: '1.45',
    overflowWrap: 'anywhere',
  },
  button: {
    width: '100%',
    border: 'none',
    cursor: 'pointer',
    borderRadius: '20px',
    fontWeight: 900,
    transition: 'all 0.12s ease',
  },
  primary: {
    marginTop: '26px',
    background: '#FFC58A',
    color: '#8A521E',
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
    color: '#5E7A2E',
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
    border: 'none',
    cursor: 'pointer',
    background: 'transparent',
    color: {
      default: '#B7A6BE',
      ':hover': '#9B84A6',
    },
    fontWeight: 800,
    fontSize: '14px',
    transition: 'color 0.2s ease',
  },
});
