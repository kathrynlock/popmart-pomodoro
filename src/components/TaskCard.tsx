import * as stylex from '@stylexjs/stylex';
import { useContext, useRef, useLayoutEffect } from 'react';
import type { ClientRect } from '@dnd-kit/core';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Task, TaskStatus } from '../types';
import { useAppState } from '../context/AppContext';
import { useTaskActions } from '../services/tasks';
import { ParticleContext } from '../context/ParticleContext';

interface TaskCardProps {
  task: Task;
  columnIndex: number;
  landFrom?: ClientRect | null;
  onDragStart: () => void;
  onDragEnd: () => void;
}

const TASK_ORDER: TaskStatus[] = ['backlog', 'progress', 'done'];

export interface Landing {
  taskId: number;
  from: ClientRect;
}

export function TaskCard({ task, columnIndex, landFrom }: TaskCardProps) {
  const { deleteTask, moveTask } = useTaskActions();
  const { state } = useAppState();
  const particles = useContext(ParticleContext);
  const cardRef = useRef<HTMLDivElement>(null);
  const canBack = columnIndex > 0;
  const canForward = columnIndex < 2;
  const nextStatus = TASK_ORDER[columnIndex + 1] as TaskStatus;
  const prevStatus = TASK_ORDER[columnIndex - 1] as TaskStatus;

  const isDone = task.status === 'done';
  const showLanding = state.justDone === task.id;

  const { attributes, listeners, setNodeRef, isDragging, transform, transition } = useSortable({
    id: `task-${task.id}`,
    data: { task },
  });

  // A dropped card mounts in its new slot; slide it there from where it was released.
  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el || !landFrom || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const to = el.getBoundingClientRect();
    const dx = landFrom.left - to.left;
    const dy = landFrom.top - to.top;
    if (dx === 0 && dy === 0) return;
    const slide = el.animate(
      [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }],
      { duration: 260, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' },
    );
    return () => slide.cancel();
  }, [landFrom]);

  const handleMoveToNext = () => {
    const ns = TASK_ORDER[columnIndex + 1];
    if (ns === 'done' && particles) {
      const cx = window.innerWidth / 2;
      const cy = window.innerHeight * 0.5;
      particles.confetti(cx, cy, { count: 60, power: 8 });
    }
    moveTask(task.id, ns);
  };

  return (
    <div
      ref={(node) => {
        cardRef.current = node;
        setNodeRef(node);
      }}
      {...listeners}
      {...attributes}
      {...stylex.props(
        styles.card,
        isDragging && styles.dragging,
        showLanding && !isDragging && styles.landing,
      )}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <div {...stylex.props(styles.row)}>
        <span {...stylex.props(styles.dot, dots[task.status])} />
        <div {...stylex.props(styles.text)}>
          <div {...stylex.props(styles.title, isDone && styles.doneTitle)}>{task.title}</div>
          {task.desc && <div {...stylex.props(styles.desc)}>{task.desc}</div>}
        </div>
        <button onClick={() => deleteTask(task.id)} title="remove" {...stylex.props(styles.remove)}>
          ×
        </button>
      </div>

      <div {...stylex.props(styles.actions)}>
        {canBack && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              moveTask(task.id, prevStatus);
            }}
            {...stylex.props(styles.move, styles.back)}
          >
            ‹ back
          </button>
        )}
        {canForward && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleMoveToNext();
            }}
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
    animation: 'none',
    position: 'relative',
  },
  dragging: {
    opacity: 0.5,
    cursor: 'grabbing',
  },
  landing: {
    animation: 'ffLand 0.5s ease',
  },
  row: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: '10px',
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
    color: '#9BB07A',
    textDecoration: 'line-through',
    textDecorationColor: '#CFE3AE',
  },
  desc: {
    fontSize: '13px',
    color: '#A695AE',
    marginTop: '3px',
    lineHeight: '1.35',
  },
  remove: {
    flex: 'none',
    border: 'none',
    cursor: 'pointer',
    background: 'transparent',
    color: {
      default: '#D8C7DE',
      ':hover': '#F5A0C4',
    },
    fontSize: '16px',
    fontWeight: 900,
    lineHeight: 1,
    padding: '2px',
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
    color: '#9B84A6',
  },
  start: {
    background: '#FFE0BE',
    color: '#B8763A',
  },
  finish: {
    background: '#DBF0BA',
    color: '#5E7A2E',
  },
});

const dots = stylex.create({
  backlog: { background: '#A4D1F2' },
  progress: { background: '#FFC58A' },
  done: { background: '#B7DE7F' },
});
