import * as stylex from '@stylexjs/stylex';
import { useAppState, useAppActions } from '../../context/AppContext';
import { useTaskActions } from '../../services/tasks';

const COLS = {
  backlog: { emoji: '📝', title: 'backlog' },
  progress: { emoji: '⚡', title: 'in progress' },
  done: { emoji: '✓', title: 'done' },
};

export function AddTaskModal() {
  const { state } = useAppState();
  const { closeAddTask, updateNewTask } = useAppActions();
  const { addTask } = useTaskActions();

  if (!state.showAddTask) return null;

  const col = COLS[state.addTarget];

  const handleSubmit = () => {
    const title = state.newTaskTitle.trim();
    if (!title) return;
    addTask({
      title,
      desc: state.newTaskDesc.trim(),
      status: state.addTarget,
    });
    closeAddTask();
  };

  return (
    <div onClick={closeAddTask} {...stylex.props(styles.backdrop)}>
      <div onClick={(e) => e.stopPropagation()} {...stylex.props(styles.card)}>
        <div {...stylex.props(styles.title)}>a new little task {col.emoji}</div>
        <div {...stylex.props(styles.subtitle)}>adding to {col.title}</div>

        <input
          type="text"
          value={state.newTaskTitle}
          onChange={(e) => updateNewTask(e.target.value, undefined)}
          placeholder="what needs doing?"
          {...stylex.props(styles.field, styles.titleField)}
        />

        <textarea
          value={state.newTaskDesc}
          onChange={(e) => updateNewTask(undefined, e.target.value)}
          placeholder="a note or two (optional)"
          rows={3}
          {...stylex.props(styles.field, styles.descField)}
        />

        <div {...stylex.props(styles.actions)}>
          <button onClick={closeAddTask} {...stylex.props(styles.button, styles.cancel)}>
            cancel
          </button>
          <button onClick={handleSubmit} {...stylex.props(styles.button, styles.submit)}>
            add it
          </button>
        </div>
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
    padding: '32px 34px',
    width: '440px',
    maxWidth: '100%',
    boxShadow: '0 30px 70px rgba(74, 59, 82, 0.28)',
    animation: 'ffModalIn 0.3s cubic-bezier(0.2, 0.9, 0.3, 1.2)',
  },
  title: {
    fontFamily: 'Fredoka, sans-serif',
    fontWeight: 600,
    fontSize: '24px',
  },
  subtitle: {
    fontSize: '13px',
    color: '#A695AE',
    fontWeight: 700,
    marginTop: '2px',
  },
  field: {
    width: '100%',
    border: {
      default: '2px solid #EEE4F2',
      ':focus': '2px solid #D3B6F0',
    },
    borderRadius: '16px',
    padding: '13px 15px',
    color: '#4A3B52',
    outline: 'none',
    background: {
      default: '#FCFAFE',
      ':focus': '#fff',
    },
    transition: 'all 0.2s ease',
  },
  titleField: {
    marginTop: '18px',
    fontSize: '15px',
    fontWeight: 700,
  },
  descField: {
    marginTop: '12px',
    fontSize: '14px',
    fontWeight: 600,
    resize: 'none',
  },
  actions: {
    display: 'flex',
    gap: '10px',
    marginTop: '20px',
  },
  button: {
    border: 'none',
    cursor: 'pointer',
    borderRadius: '16px',
    padding: '14px',
    fontWeight: 900,
    fontSize: '15px',
  },
  cancel: {
    flex: 1,
    background: '#F4EEF8',
    color: '#9B84A6',
    transition: 'background 0.2s ease',
  },
  submit: {
    flex: 2,
    background: '#F5A0C4',
    color: '#fff',
    boxShadow: {
      default: '0 6px 0 #E27FAB',
      ':active': '0 3px 0 #E27FAB',
    },
    transform: {
      default: null,
      ':active': 'translateY(3px)',
    },
    transition: 'all 0.12s ease',
  },
});
