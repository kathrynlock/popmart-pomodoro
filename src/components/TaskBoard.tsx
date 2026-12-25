import * as stylex from '@stylexjs/stylex';
import { useContext, useRef, useState } from 'react';
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
  DragOverlay,
  type ClientRect,
  type DragEndEvent,
} from '@dnd-kit/core';
import type { TaskStatus } from '../types';
import { useTasks, useTaskActions } from '../services/tasks';
import { useTaskMove } from '../hooks/useTaskMove';
import { ParticleContext } from '../context/ParticleContext';
import { TaskColumn } from './TaskColumn';
import { TaskCard, type Landing } from './TaskCard';
import { breakpoints } from '../styles/breakpoints.stylex';

export function TaskBoard() {
  const [draggedTaskId, setDraggedTaskId] = useState<number | null>(null);
  const [draggedTaskData, setDraggedTaskData] = useState<any>(null);
  const [landing, setLanding] = useState<Landing | null>(null);
  const [hoveredColumn, setHoveredColumn] = useState<TaskStatus | null>(null);
  // Only the drop reads this, so it stays out of state: a pointer move doesn't re-render the board.
  const dropTargetRef = useRef<{ status: TaskStatus; taskId: number | null } | null>(null);
  const tasks = useTasks();
  const { moveTask, reorderTasks } = useTaskActions();
  const { boardRef, moveByButton } = useTaskMove(tasks, moveTask);
  const particles = useContext(ParticleContext);
  const statuses: TaskStatus[] = ['backlog', 'progress', 'done'];

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
  );

  const handleDragStart = (event: any) => {
    const taskIdStr = event.active.id as string;
    if (taskIdStr.startsWith('task-')) {
      const taskId = parseInt(taskIdStr.replace('task-', ''));
      const task = tasks.find((t) => t.id === taskId);
      setDraggedTaskId(taskId);
      setDraggedTaskData(task);
    }
  };

  const handleDragMove = ({ active, over }: any) => {
    if (!over) {
      setHoveredColumn(null);
      dropTargetRef.current = null;
      return;
    }

    const overIdStr = over.id as string;
    const taskIdStr = active.id as string;

    if (!taskIdStr.startsWith('task-')) return;

    let targetStatus: TaskStatus | null = null;
    let targetTaskId: number | null = null;

    // Check if over a column
    if (['backlog', 'progress', 'done'].includes(overIdStr)) {
      targetStatus = overIdStr as TaskStatus;
      setHoveredColumn(targetStatus);
    }
    // Check if over a task
    else if (overIdStr.startsWith('task-')) {
      targetTaskId = parseInt(overIdStr.replace('task-', ''));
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
        // Only move if target is different from current status
        if (dropTarget.taskId) {
          // Drop before specific task
          const targetColumnTasks = tasks.filter((t) => t.status === dropTarget.status);
          const targetIndex = targetColumnTasks.findIndex((t) => t.id === dropTarget.taskId);

          if (targetIndex >= 0) {
            const newTasks = tasks.filter((t) => t.id !== draggedTaskId);
            const insertIndex = newTasks.findIndex((t) => t.id === dropTarget.taskId);
            if (insertIndex >= 0) {
              newTasks.splice(insertIndex, 0, { ...task, status: dropTarget.status });
              reorderTasks(newTasks);

              // Trigger confetti only on drop to done
              if (dropTarget.status === 'done' && particles) {
                const cx = window.innerWidth / 2;
                const cy = window.innerHeight * 0.5;
                particles.confetti(cx, cy, { count: 60, power: 8 });
              }
            }
          }
        } else {
          // Drop at end of column
          moveTask(draggedTaskId, dropTarget.status);

          // Trigger confetti only on drop to done
          if (dropTarget.status === 'done' && particles) {
            const cx = window.innerWidth / 2;
            const cy = window.innerHeight * 0.5;
            particles.confetti(cx, cy, { count: 60, power: 8 });
          }
        }
      } else if (dropTarget.taskId && task && task.status === dropTarget.status) {
        // Within same column - reorder
        const columnTasks = tasks.filter((t) => t.status === dropTarget.status);
        const fromIndex = columnTasks.findIndex((t) => t.id === draggedTaskId);
        const toIndex = columnTasks.findIndex((t) => t.id === dropTarget.taskId);

        if (fromIndex !== -1 && toIndex !== -1 && fromIndex !== toIndex) {
          const reordered = [...columnTasks];
          const [movedTask] = reordered.splice(fromIndex, 1);
          reordered.splice(toIndex, 0, movedTask);

          let reorderedIndex = 0;
          const newTasks = tasks.map((t) => {
            if (t.status === dropTarget.status) {
              return reordered[reorderedIndex++];
            }
            return t;
          });

          reorderTasks(newTasks);
        }
      }
    }

    setHoveredColumn(null);
    setDraggedTaskId(null);
    setDraggedTaskData(null);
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
      <main ref={boardRef} {...stylex.props(styles.board)}>
        {statuses.map((status, idx) => (
          <TaskColumn
            key={status}
            status={status}
            columnIndex={idx}
            draggedTaskId={draggedTaskId}
            hoveredColumn={hoveredColumn}
            landing={landing}
            onMove={moveByButton}
          />
        ))}
      </main>
      <DragOverlay dropAnimation={null}>
        {draggedTaskData ? (
          <div {...stylex.props(styles.overlay)}>
            <TaskCard
              task={draggedTaskData}
              onMove={moveByButton}
              columnIndex={statuses.indexOf(draggedTaskData.status)}
            />
          </div>
        ) : null}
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
      [breakpoints.mobile]: '14px 16px 24px',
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
