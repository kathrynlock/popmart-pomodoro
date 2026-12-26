import * as stylex from '@stylexjs/stylex';
import { useRef, useState } from 'react';
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
  DragOverlay,
  type ClientRect,
  type DragEndEvent,
  type DragMoveEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { TASK_ORDER } from '../data/columns';
import type { TaskStatus } from '../types';
import { useTasks, useTaskActions } from '../services/tasks';
import { useTaskMove } from '../hooks/useTaskMove';
import { celebrate } from '../services/particles';
import { useAppDispatch } from '../context/AppContext';
import { ColumnLinks } from './ColumnLinks';
import { TaskColumn } from './TaskColumn';
import { TaskCard, type Landing } from './TaskCard';
import { breakpoints } from '../styles/breakpoints.stylex';

export function TaskBoard() {
  const [draggedTaskId, setDraggedTaskId] = useState<number | null>(null);
  const [landing, setLanding] = useState<Landing | null>(null);
  const [hoveredColumn, setHoveredColumn] = useState<TaskStatus | null>(null);
  // Only the drop reads this, so it stays out of state: a pointer move doesn't re-render the board.
  const dropTargetRef = useRef<{ status: TaskStatus; taskId: number | null } | null>(null);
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

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
  );

  const handleDragStart = ({ active }: DragStartEvent) => {
    const taskIdStr = String(active.id);
    if (taskIdStr.startsWith('task-')) {
      const taskId = Number.parseInt(taskIdStr.replace('task-', ''));
      setDraggedTaskId(taskId);
    }
  };

  const handleDragMove = ({ active, over }: DragMoveEvent) => {
    if (!over) {
      setHoveredColumn(null);
      dropTargetRef.current = null;
      return;
    }

    const overIdStr = String(over.id);
    const taskIdStr = String(active.id);

    if (!taskIdStr.startsWith('task-')) return;

    let targetStatus: TaskStatus | null = null;
    let targetTaskId: number | null = null;

    // Check if over a column
    const overColumn = TASK_ORDER.find((status) => status === overIdStr);
    if (overColumn) {
      targetStatus = overColumn;
      setHoveredColumn(targetStatus);
    }
    // Check if over a task
    else if (overIdStr.startsWith('task-')) {
      targetTaskId = Number.parseInt(overIdStr.replace('task-', ''));
      const overTask = tasks.find((t) => t.id === targetTaskId);
      if (overTask) {
        targetStatus = overTask.status;
        setHoveredColumn(targetStatus);
      }
    }

    if (targetStatus) {
      dropTargetRef.current = { status: targetStatus, taskId: targetTaskId };
    }
  };

  const handleDragEnd = ({ active }: DragEndEvent) => {
    const dropTarget = dropTargetRef.current;
    const releasedAt: ClientRect | null = active.rect.current.translated;
    if (draggedTaskId !== null && releasedAt) {
      setLanding({ taskId: draggedTaskId, from: releasedAt });
    }

    if (draggedTaskId !== null && dropTarget) {
      const task = tasks.find((t) => t.id === draggedTaskId);
      if (task && task.status !== dropTarget.status) {
        noteMove(draggedTaskId, dropTarget.status);
        // Only move if target is different from current status
        if (dropTarget.taskId) {
          // Drop before specific task
          if (tasks.some((t) => t.id === dropTarget.taskId && t.status === dropTarget.status)) {
            placeTask(draggedTaskId, dropTarget.status, { id: dropTarget.taskId, side: 'before' });
            if (dropTarget.status === 'done') celebrate();
          }
        } else {
          // Drop at end of column
          moveTask(draggedTaskId, dropTarget.status);
          if (dropTarget.status === 'done') celebrate();
        }
      } else if (dropTarget.taskId && task && task.status === dropTarget.status) {
        // Within same column - reorder
        const columnTasks = tasks.filter((t) => t.status === dropTarget.status);
        const fromIndex = columnTasks.findIndex((t) => t.id === draggedTaskId);
        const toIndex = columnTasks.findIndex((t) => t.id === dropTarget.taskId);

        if (fromIndex !== -1 && toIndex !== -1 && fromIndex !== toIndex) {
          placeTask(draggedTaskId, dropTarget.status, {
            id: dropTarget.taskId,
            side: toIndex > fromIndex ? 'after' : 'before',
          });
        }
      }
    }

    setHoveredColumn(null);
    setDraggedTaskId(null);
    dropTargetRef.current = null;
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragMove={handleDragMove}
      onDragEnd={handleDragEnd}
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
