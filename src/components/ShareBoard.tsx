import { use, useEffect } from 'react';
import { publishBoard } from '../services/boardLink';
import { BoardWriter, readOnlyWrite, useTaskActions, useTasks } from '../services/tasks';

// Goes inside the board's provider.
export function ShareBoard() {
  const tasks = useTasks();
  const { moveTask } = useTaskActions();
  const readOnly = use(BoardWriter) === readOnlyWrite;

  useEffect(() => {
    publishBoard(readOnly ? null : { moveTask, tasks });
  });
  useEffect(() => () => publishBoard(null), []);

  return null;
}
