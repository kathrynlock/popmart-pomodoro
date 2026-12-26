import * as stylex from '@stylexjs/stylex';
import { useAppState, useAppActions } from '../state/AppContext';
import { NOTE_LIMIT, TITLE_LIMIT } from './taskChanges';
import { useTaskActions } from './tasks';
import { Modal } from '../ui/Modal';
import { ModalCard } from '../ui/ModalCard';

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
    <Modal label="add a task" onClose={closeAddTask}>
      <ModalCard style={styles.card}>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            handleSubmit();
          }}
        >
          <h1 {...stylex.props(styles.title)}>a new little task {col.emoji}</h1>
          <div {...stylex.props(styles.subtitle)}>adding to {col.title}</div>

          <label htmlFor="new-task-title" {...stylex.props(styles.label)}>
            what needs doing?
          </label>
          <input
            id="new-task-title"
            type="text"
            enterKeyHint="done"
            maxLength={TITLE_LIMIT}
            value={state.newTaskTitle}
            onChange={(e) => updateNewTask(e.target.value, undefined)}
            {...stylex.props(styles.field, styles.titleField)}
          />

          <label htmlFor="new-task-note" {...stylex.props(styles.label)}>
            a note or two (optional)
          </label>
          <textarea
            id="new-task-note"
            value={state.newTaskDesc}
            onChange={(e) => updateNewTask(undefined, e.target.value)}
            maxLength={NOTE_LIMIT}
            rows={3}
            {...stylex.props(styles.field, styles.descField)}
          />

          <div {...stylex.props(styles.actions)}>
            <button
              type="button"
              onClick={closeAddTask}
              {...stylex.props(styles.button, styles.cancel)}
            >
              cancel
            </button>
            <button type="submit" {...stylex.props(styles.button, styles.submit)}>
              add it
            </button>
          </div>
        </form>
      </ModalCard>
    </Modal>
  );
}

const styles = stylex.create({
  card: {
    padding: '32px 34px',
    width: '440px',
  },
  title: {
    fontFamily: 'Fredoka, sans-serif',
    fontWeight: 600,
    fontSize: '24px',
  },
  subtitle: {
    fontSize: '13px',
    color: '#765F80',
    fontWeight: 700,
    marginTop: '2px',
  },
  label: {
    display: 'block',
    marginTop: '16px',
    fontSize: '14px',
    fontWeight: 800,
    color: '#765F80',
  },
  field: {
    width: '100%',
    marginTop: '6px',
    // Smaller fields make iPhones zoom in.
    fontSize: '16px',
    border: {
      default: '2px solid #EEE4F2',
      ':focus': '2px solid #9B6FC9',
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
    fontWeight: 700,
  },
  descField: {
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
    color: '#765F80',
    transition: 'background 0.2s ease',
  },
  submit: {
    flex: 2,
    background: '#F5A0C4',
    color: '#5B2340',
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
