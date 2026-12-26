import * as stylex from '@stylexjs/stylex';
import { useEffect, useState } from 'react';
import {
  DndContext,
  closestCorners,
  DragOverlay,
  type DragEndEvent,
  type Over,
} from '@dnd-kit/core';
import { TASK_ORDER } from './columns';
import type { TaskStatus } from '../state/types';
import { useTasks, useTaskActions } from './tasks';
import { useTaskMove } from './useTaskMove';
import { celebrate } from '../ui/particles';
import { useAppDispatch } from '../state/AppContext';
import { ColumnLinks } from './ColumnLinks';
import { TaskColumn } from './TaskColumn';
import { LANDING_MS, TaskCard, type Landing } from './TaskCard';
import { useDragSensors } from '../ui/useDragSensors';
import { breakpoints } from '../styles/breakpoints.stylex';

export function TaskBoard() {
  const [draggedTaskId, setDraggedTaskId] = useState<number | null>(null);
  const [landing, setLanding] = useState<Landing | null>(null);
  const [hoveredColumn, setHoveredColumn] = useState<TaskStatus | null>(null);
  const tasks = useTasks();
  const draggedTask = tasks.find(({ id }) => id === draggedTaskId);
  const { moveTask, placeTask } = useTaskActions();
  const dispatch = useAppDispatch();
  const noteMove = (id: number, status: TaskStatus) => {
    const task = tasks.find((other) => other.id === id);
    if (task) dispatch({ type: 'TASK_MOVED', payload: { id, title: task.title, status } });
  };
  const { boardRef, moveByButton } = useTaskMove(tasks, (id, status) => {
    moveTask(id, status);
    noteMove(id, status);
  });

  // Once it has landed, the card mustn't slide again when something else moves it.
  useEffect(() => {
    if (!landing) return;
    const landed = setTimeout(() => setLanding(null), LANDING_MS);
    return () => clearTimeout(landed);
  }, [landing]);

  const sensors = useDragSensors(8);

  // The column under a drag, and the card there if it's over one.
  const findTarget = (over: Over | null) => {
    const overTask = tasks.find(({ id }) => over?.id === `task-${id}`);
    const status = overTask?.status ?? TASK_ORDER.find((column) => column === over?.id);
    return status && { overTask, status };
  };

  const stopDragging = () => {
    setHoveredColumn(null);
    setDraggedTaskId(null);
  };

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    stopDragging();
    const target = findTarget(over);
    if (!draggedTask) return;
    const { id } = draggedTask;
    const releasedAt = active.rect.current.translated;
    if (releasedAt) setLanding({ taskId: id, from: releasedAt });
    if (!target) return;

    const { overTask, status } = target;
    const column = tasks.filter((task) => task.status === status);
    if (draggedTask.status === status) {
      if (!overTask || overTask.id === id) return;
      const movesDown = column.indexOf(overTask) > column.indexOf(draggedTask);
      placeTask(id, status, { id: overTask.id, side: movesDown ? 'after' : 'before' });
      return;
    }
    const last = column.at(-1);
    if (over && overTask) {
      // Released lower than that card's middle, such as in the space below the last one.
      const isBelow = releasedAt && releasedAt.top > over.rect.top + over.rect.height / 2;
      placeTask(id, status, { id: overTask.id, side: isBelow ? 'after' : 'before' });
    } else if (last) placeTask(id, status, { id: last.id, side: 'after' });
    else moveTask(id, status);
    noteMove(id, status);
    if (status === 'done') celebrate();
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={({ active }) =>
        setDraggedTaskId(tasks.find(({ id }) => active.id === `task-${id}`)?.id ?? null)
      }
      onDragOver={({ over }) => setHoveredColumn(findTarget(over)?.status ?? null)}
      onDragEnd={handleDragEnd}
      onDragCancel={stopDragging}
    >
      <ColumnLinks tasks={tasks} />
      <main ref={boardRef} {...stylex.props(styles.board)}>
        {TASK_ORDER.map((status) => (
          <TaskColumn
            key={status}
            status={status}
            draggedTaskId={draggedTaskId}
            hoveredColumn={hoveredColumn}
            landing={landing}
            onMove={moveByButton}
          />
        ))}
      </main>
      <DragOverlay dropAnimation={null}>
        {draggedTask && (
          <div {...stylex.props(styles.overlay)}>
            <TaskCard task={draggedTask} onMove={moveByButton} />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

const styles = stylex.create({
  board: {
    position: 'relative',
    zIndex: 2,
    display: 'grid',
    gridTemplateColumns: {
      default: 'repeat(3, minmax(0, 1fr))',
      [breakpoints.mobile]: 'minmax(0, 1fr)',
    },
    gridAutoRows: {
      default: null,
      [breakpoints.mobile]: 'max-content',
    },
    gap: {
      default: '22px',
      [breakpoints.mobile]: '14px',
    },
    padding: {
      default: '22px 40px 60px',
      [breakpoints.mobile]: '4px 16px 24px',
    },
    maxWidth: '1320px',
    margin: '0 auto',
    alignContent: {
      default: null,
      [breakpoints.mobile]: 'start',
    },
    alignItems: {
      default: 'stretch',
      [breakpoints.mobile]: 'start',
    },
    flex: '1 1 auto',
    minHeight: 0,
    overflowY: 'auto',
    width: '100%',
  },
  overlay: {
    opacity: 0.95,
    transform: 'scale(1.05)',
  },
});
