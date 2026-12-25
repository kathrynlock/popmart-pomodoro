import * as stylex from '@stylexjs/stylex';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import type { TaskStatus } from '../types';
import { TaskCard, type Landing } from './TaskCard';
import { useAppDispatch } from '../context/AppContext';
import { useTasks } from '../services/tasks';
import { columnHeadingId, columns } from '../data/columns';
import { breakpoints } from '../styles/breakpoints.stylex';

interface TaskColumnProps {
  status: TaskStatus;
  columnIndex: number;
  draggedTaskId: number | null;
  hoveredColumn: TaskStatus | null;
  landing: Landing | null;
  onMove: (id: number, status: TaskStatus) => void;
}

const COLS = {
  backlog: {
    ...columns.backlog,
    emptyMsg: "nothing here yet -- jot down what's on your mind.",
  },
  progress: {
    ...columns.progress,
    emptyMsg: 'pick something and give it a go!',
  },
  done: {
    ...columns.done,
    emptyMsg: "finished tasks land here. you've got this!",
  },
};

export function TaskColumn({
  status,
  columnIndex,
  draggedTaskId,
  hoveredColumn,
  landing,
  onMove,
}: TaskColumnProps) {
  const boardTasks = useTasks();
  const dispatch = useAppDispatch();
  const col = COLS[status];
  const tasks = boardTasks.filter((t) => t.status === status);
  const draggedTask = draggedTaskId ? boardTasks.find((t) => t.id === draggedTaskId) : null;
  const isFromDifferentColumn = draggedTask && draggedTask.status !== status;
  const isHovered = hoveredColumn === status && isFromDifferentColumn;

  const { setNodeRef, isOver } = useDroppable({
    id: status,
  });
  const list = stylex.props(styles.list);

  return (
    <section
      ref={setNodeRef}
      {...stylex.props(styles.column, tints[status], isOver && styles.over)}
    >
      <div {...stylex.props(styles.header)}>
        <div {...stylex.props(styles.titleRow)}>
          <svg width="18" height="18" viewBox="0 0 32 32" {...stylex.props(styles.heart)}>
            <path
              d="M16 27.5 C 16 27.5 2.5 18.7 2.5 10.2 C 2.5 5.2 6.3 1.8 10.8 1.8 C 13.8 1.8 15.6 3.6 16 4.9 C 16.4 3.6 18.2 1.8 21.2 1.8 C 25.7 1.8 29.5 5.2 29.5 10.2 C 29.5 18.7 16 27.5 16 27.5 Z"
              fill={col.dot}
            />
          </svg>
          <h2 id={columnHeadingId(status)} tabIndex={-1} {...stylex.props(styles.title)}>
            {col.title}
          </h2>
        </div>

        <div {...stylex.props(styles.titleRow, styles.actions)}>
          <span {...stylex.props(styles.count)}>{tasks.length}</span>
          {status === 'backlog' && (
            <button
              onClick={() =>
                dispatch({ type: 'SET_ADD_TASK_MODAL', payload: { visible: true, target: status } })
              }
              aria-label="add a task"
              title="add a task"
              {...stylex.props(styles.addButton)}
            >
              +
            </button>
          )}
        </div>
      </div>

      <div {...stylex.props(styles.body)}>
        <SortableContext
          items={tasks.map((t) => `task-${t.id}`)}
          strategy={verticalListSortingStrategy}
        >
          {tasks.length === 0 ? (
            <div {...list} className={`ff-scroll ${list.className}`}>
              <div {...stylex.props(styles.empty)}>{col.emptyMsg}</div>
            </div>
          ) : (
            // Safari only reads an unstyled list as a list when it has the role.
            <ul role="list" {...list} className={`ff-scroll ${list.className}`}>
              {tasks.map((task) => (
                <li key={task.id}>
                  <TaskCard
                    task={task}
                    onMove={onMove}
                    columnIndex={columnIndex}
                    landFrom={landing?.taskId === task.id ? landing.from : null}
                  />
                </li>
              ))}
            </ul>
          )}
        </SortableContext>
        {isHovered && <div {...stylex.props(styles.dropPlaceholder)} />}
      </div>
    </section>
  );
}

const styles = stylex.create({
  column: {
    borderRadius: '26px',
    padding: '14px',
    border: '2px solid #fff',
    boxShadow: '0 14px 34px rgba(74, 59, 82, 0.07)',
    minHeight: {
      default: '220px',
      [breakpoints.mobile]: 0,
    },
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    transition: 'box-shadow 0.2s ease',
  },
  over: {
    boxShadow: '0 14px 34px rgba(74, 59, 82, 0.2)',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '8px 10px 14px',
  },
  titleRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
  },
  actions: {
    gap: '8px',
  },
  heart: {
    flex: 'none',
  },
  title: {
    fontFamily: 'Fredoka, sans-serif',
    fontWeight: 600,
    fontSize: '19px',
    color: '#4A3B52',
  },
  count: {
    minWidth: '2em',
    height: '2em',
    padding: '0 8px',
    borderRadius: '13px',
    background: '#fff',
    color: '#765F80',
    fontWeight: 900,
    fontSize: '13px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButton: {
    border: 'none',
    cursor: 'pointer',
    width: '28px',
    height: '28px',
    borderRadius: '10px',
    background: '#fff',
    color: {
      default: '#765F80',
      ':hover': '#B83D78',
    },
    fontSize: '19px',
    fontWeight: 900,
    lineHeight: 1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 3px 8px rgba(74, 59, 82, 0.08)',
    transition: 'color 0.2s ease',
  },
  body: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
    position: 'relative',
    flex: 1,
    minHeight: 0,
  },
  list: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
    flex: 1,
    minHeight: 0,
    overflowY: {
      default: 'scroll',
      [breakpoints.mobile]: 'visible',
    },
    scrollbarGutter: {
      default: 'stable',
      [breakpoints.mobile]: 'auto',
    },
  },
  empty: {
    textAlign: 'center',
    padding: '22px 12px 26px',
    color: '#765F80',
    fontSize: '13px',
    fontWeight: 700,
    lineHeight: '1.4',
  },
  dropPlaceholder: {
    background: '#fff',
    borderRadius: '18px',
    padding: '14px 14px 12px',
    boxShadow: '0 6px 16px rgba(74, 59, 82, 0.09)',
    border: '2px dashed #D8C7DE',
    minHeight: '60px',
    opacity: 0.6,
  },
});

const tints = stylex.create({
  backlog: { background: '#F1F8FE' },
  progress: { background: '#FFF8F0' },
  done: { background: '#F6FCEC' },
});
