import * as stylex from '@stylexjs/stylex';
import { breakpoints } from '../styles/breakpoints.stylex';
import { useRef, useLayoutEffect } from 'react';
import type { ClientRect } from '@dnd-kit/core';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Task, TaskStatus } from '../state/types';
import { TASK_ORDER } from './columns';
import { useTaskActions } from './tasks';
import { offerUndo } from '../ui/undo';
import { celebrate } from '../ui/particles';
import { prefersReducedMotion } from '../ui/motion';

interface TaskCardProps {
  task: Task;
  landFrom?: ClientRect | null;
  onMove: (id: number, status: TaskStatus) => void;
}

export interface Landing {
  taskId: number;
  from: ClientRect;
}

export const LANDING_MS = 260;

export function TaskCard({ task, landFrom, onMove }: TaskCardProps) {
  const { deleteTask, restoreTask } = useTaskActions();
  const cardRef = useRef<HTMLDivElement>(null);
  const column = TASK_ORDER.indexOf(task.status);
  const nextStatus = TASK_ORDER[column + 1];
  const prevStatus = TASK_ORDER[column - 1];

  const isDone = task.status === 'done';

  const { listeners, setNodeRef, isDragging, transform, transition } = useSortable({
    id: `task-${task.id}`,
    data: { task },
  });

  // A dropped card mounts in its new slot; slide it there from where it was released.
  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el || !landFrom || prefersReducedMotion()) return;
    const to = el.getBoundingClientRect();
    const dx = landFrom.left - to.left;
    const dy = landFrom.top - to.top;
    if (dx === 0 && dy === 0) return;
    const slide = el.animate(
      [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }],
      { duration: LANDING_MS, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' },
    );
    return () => slide.cancel();
  }, [landFrom]);

  const handleDelete = () => {
    // The keyboard goes on to the next card, or the column's title when this was the last one.
    const item = cardRef.current?.closest('li');
    const next = item?.nextElementSibling;
    const neighbour = (next ?? item?.previousElementSibling)?.querySelector<HTMLElement>(
      '[data-task-id]',
    );
    const landing = neighbour ?? item?.closest('section')?.querySelector('h2');
    deleteTask(task.id);
    offerUndo({
      message: `“${task.title}” removed`,
      undo: () =>
        restoreTask(
          task,
          neighbour
            ? { id: Number(neighbour.dataset.taskId), side: next ? 'before' : 'after' }
            : undefined,
        ),
      landing: `[data-task-id="${task.id}"]`,
    });
    landing?.focus();
  };

  return (
    <div
      data-task-id={task.id}
      role="group"
      aria-label={task.title}
      tabIndex={-1}
      ref={(node) => {
        cardRef.current = node;
        setNodeRef(node);
      }}
      {...listeners}
      {...stylex.props(styles.card, isDragging && styles.dragging)}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <div {...stylex.props(styles.row)}>
        <span {...stylex.props(styles.dot, dots[task.status])} />
        <div {...stylex.props(styles.text)}>
          <div {...stylex.props(styles.title, isDone && styles.doneTitle)}>{task.title}</div>
          {task.desc && <div {...stylex.props(styles.desc)}>{task.desc}</div>}
        </div>
        <button
          onClick={handleDelete}
          aria-label={`remove ${task.title}`}
          title="remove"
          {...stylex.props(styles.remove)}
        >
          ×
        </button>
      </div>

      <div {...stylex.props(styles.actions)}>
        {prevStatus && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onMove(task.id, prevStatus);
            }}
            aria-label={`back ${task.title}`}
            {...stylex.props(styles.move, styles.back)}
          >
            ‹ back
          </button>
        )}
        {nextStatus && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              if (nextStatus === 'done') celebrate();
              onMove(task.id, nextStatus);
            }}
            aria-label={`${nextStatus === 'done' ? 'done' : 'start'} ${task.title}`}
            {...stylex.props(styles.move, nextStatus === 'done' ? styles.finish : styles.start)}
          >
            {nextStatus === 'done' ? 'done' : 'start'} ›
          </button>
        )}
      </div>
    </div>
  );
}

const styles = stylex.create({
  card: {
    background: '#fff',
    borderRadius: '18px',
    padding: '14px 14px 12px',
    boxShadow: '0 6px 16px rgba(74, 59, 82, 0.09)',
    border: '2px solid #FBF6FA',
    cursor: 'grab',
    // Holding a card picks it up, so it shouldn't select the text.
    WebkitTouchCallout: 'none',
    WebkitUserSelect: 'none',
    userSelect: 'none',
    animation: 'none',
    position: 'relative',
  },
  dragging: {
    opacity: 0.5,
    cursor: 'grabbing',
  },
  row: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: '10px',
    // Without a note, this keeps the × a finger away from the buttons below.
    minHeight: { default: null, [breakpoints.mobile]: '32px' },
  },
  dot: {
    flex: 'none',
    width: '12px',
    height: '12px',
    borderRadius: '50%',
    marginTop: '4px',
  },
  text: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontWeight: 800,
    fontSize: '15px',
    color: '#4A3B52',
    lineHeight: '1.3',
    textDecoration: 'none',
    textDecorationColor: 'transparent',
  },
  doneTitle: {
    color: '#4F6A24',
    textDecoration: 'line-through',
    textDecorationColor: '#CFE3AE',
  },
  desc: {
    fontSize: '13px',
    color: '#765F80',
    marginTop: '3px',
    lineHeight: '1.35',
  },
  remove: {
    flex: 'none',
    border: 'none',
    cursor: 'pointer',
    background: 'transparent',
    color: {
      default: '#9B84A6',
      ':hover': { default: null, [breakpoints.mouse]: '#B83D78' },
    },
    fontSize: '16px',
    fontWeight: 900,
    lineHeight: 1,
    // Easy to tap, without taking more room than the ×.
    width: '30px',
    height: '30px',
    margin: '-5px -8px',
    transition: 'color 0.2s ease',
  },
  actions: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '6px',
    marginTop: '10px',
  },
  move: {
    border: 'none',
    cursor: 'pointer',
    borderRadius: '10px',
    padding: '4px 10px',
    fontWeight: 800,
    fontSize: '12px',
    transition: 'background 0.2s ease',
  },
  back: {
    background: '#F4EEF8',
    color: '#765F80',
  },
  start: {
    background: '#FFE0BE',
    color: '#855425',
  },
  finish: {
    background: '#DBF0BA',
    color: '#4F6A24',
  },
});

const dots = stylex.create({
  backlog: { background: '#A4D1F2' },
  progress: { background: '#FFC58A' },
  done: { background: '#B7DE7F' },
});
