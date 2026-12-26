import { use, useEffect } from 'react';
import { publishBoard } from '../services/boardLink';
import { offerUndo } from '../services/undo';
import { BoardWriter, readOnlyWrite, useTaskActions, useTasks } from '../services/tasks';

// Goes inside the board's provider.
export function ShareBoard() {
  const tasks = useTasks();
  const { moveTask } = useTaskActions();
  const readOnly = use(BoardWriter) === readOnlyWrite;

  useEffect(() => {
    publishBoard(readOnly ? null : { moveTask, tasks });
  }, [moveTask, readOnly, tasks]);
  useEffect(
    () => () => {
      publishBoard(null);
      // It would change a board that's gone.
      offerUndo(null);
    },
    [],
  );

  return null;
}
