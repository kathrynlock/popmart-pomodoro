import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';
import { useAppActions } from '../state/AppContext';
import { useBoardLink } from '../board/boardLink';
import type { Task } from '../state/types';
import { cardText } from '../ui/cardText';
import { sessionStyles } from './sessionStyles';

const TASK_GROUPS = [
  { label: 'in progress', status: 'progress' },
  { label: 'backlog', status: 'backlog' },
];

export function TaskPicker({ picked, unfinished }: { picked?: Task; unfinished: Task[] }) {
  const { setFocusTask } = useAppActions();
  const board = useBoardLink();

  // The picked task can be finished or removed in another tab or device while this is open.
  const [lastPicked, setLastPicked] = useState(picked);
  if (picked && picked.id !== lastPicked?.id) setLastPicked(picked);
  const gone = board && !picked ? lastPicked : undefined;
  const goneTo = board?.tasks.some(({ id }) => id === gone?.id) ? 'already done' : 'gone';
  const choose = (id: number) => {
    setLastPicked(undefined);
    const task = unfinished.find((candidate) => candidate.id === id);
    setFocusTask(task ? { id: task.id, title: task.title } : null);
  };

  return (
    <>
      {unfinished.length > 0 && (
        <label {...stylex.props(styles.taskSection)}>
          <span {...stylex.props(cardText.label)}>what's it for?</span>
          <select
            onChange={(e) => choose(Number(e.target.value))}
            value={picked?.id ?? ''}
            {...stylex.props(styles.taskSelect)}
          >
            <option value="">nothing in particular</option>
            {TASK_GROUPS.map(({ label, status }) => {
              const tasks = unfinished.filter((task) => task.status === status);
              return (
                tasks.length > 0 && (
                  <optgroup key={status} label={label}>
                    {tasks.map(({ id, title }) => (
                      <option key={id} value={id}>
                        {title}
                      </option>
                    ))}
                  </optgroup>
                )
              );
            })}
          </select>
        </label>
      )}
      <div role="status" {...stylex.props(sessionStyles.note)}>
        {gone && `“${gone.title}” is ${goneTo}, so nothing is picked now`}
      </div>
    </>
  );
}

const styles = stylex.create({
  taskSection: {
    display: 'block',
    marginTop: '20px',
  },
  // 16px, because iPhones zoom in on smaller fields.
  taskSelect: {
    display: 'block',
    width: '100%',
    marginTop: '8px',
    border: '2px solid #EEE4F2',
    borderRadius: '16px',
    background: '#FCFAFE',
    color: '#4A3B52',
    cursor: 'pointer',
    fontSize: '16px',
    fontWeight: 700,
    padding: '11px 12px',
    textOverflow: 'ellipsis',
  },
});
