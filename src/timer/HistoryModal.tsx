import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';
import { useAppState, useAppActions } from '../state/AppContext';
import { formatDuration, summarize } from './history';
import type { FocusSession } from '../state/types';
import { Modal } from '../ui/Modal';
import { ScrollingCard } from '../ui/ScrollingCard';

export function HistoryModal() {
  const { state } = useAppState();
  const { toggleHistory } = useAppActions();

  return (
    <Modal label="focus history" onClose={toggleHistory}>
      <ScrollingCard
        onClose={toggleHistory}
        width="480px"
        heading={
          <>
            <div {...stylex.props(styles.eyebrow)}>focus history</div>
            <h1 {...stylex.props(styles.heading)}>time you've spent</h1>
          </>
        }
      >
        <History sessions={state.sessions} />
      </ScrollingCard>
    </Modal>
  );
}

function History({ sessions }: { sessions: FocusSession[] }) {
  const { days, tasks, today, total } = summarize(sessions);
  const [picked, setPicked] = useState<number | null>(null);
  if (total === 0) {
    return (
      <p {...stylex.props(styles.empty)}>
        {sessions.length
          ? 'nothing in the last 7 days. your next session will show up here.'
          : "finish a focus session and it'll show up here."}
      </p>
    );
  }

  const longest = Math.max(...days.map(({ seconds }) => seconds));
  const summaries = days.map(({ date, seconds, sessions: count }) => {
    const day = date.toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    });
    const amount = count
      ? `${formatDuration(seconds)} in ${count} ${count === 1 ? 'session' : 'sessions'}`
      : 'no sessions';
    return `${day}: ${amount}`;
  });
  return (
    <>
      <div {...stylex.props(styles.totals)}>
        <Total label="today" value={today ? formatDuration(today) : 'not yet'} />
        <Total label="last 7 days" value={formatDuration(total)} />
      </div>

      <ol aria-label="focus time each day" {...stylex.props(styles.chart)}>
        {days.map(({ date, seconds }, index) => {
          const isToday = index === days.length - 1;
          return (
            <li key={index} {...stylex.props(styles.day)}>
              <button
                onClick={() => setPicked(picked === index ? null : index)}
                aria-label={summaries[index]}
                aria-pressed={picked === index}
                title={summaries[index]}
                {...stylex.props(styles.dayButton)}
              >
                <span {...stylex.props(styles.plot)}>
                  {seconds > 0 && (
                    <>
                      <span {...stylex.props(styles.value)}>{Math.round(seconds / 60)}</span>
                      <span
                        {...stylex.props(
                          styles.bar,
                          picked === index && styles.pickedBar,
                          bars.height(seconds / longest),
                        )}
                      />
                    </>
                  )}
                </span>
                <span
                  {...stylex.props(
                    styles.weekday,
                    isToday && styles.today,
                    picked === index && styles.picked,
                  )}
                >
                  {isToday ? 'today' : date.toLocaleDateString(undefined, { weekday: 'short' })}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <div {...stylex.props(styles.unit)}>
        {picked === null ? 'minutes a day' : summaries[picked]}
      </div>

      <h2 {...stylex.props(styles.eyebrow, styles.tasksHeading)}>what you worked on</h2>
      <ul {...stylex.props(styles.tasks)}>
        {tasks.map(({ seconds, title }) => (
          <li key={title === null ? 'none' : `task-${title}`} {...stylex.props(styles.task)}>
            <span {...stylex.props(styles.taskTitle, title === null && styles.noTask)}>
              {title ?? 'no task picked'}
            </span>
            <span {...stylex.props(styles.taskTime)}>{formatDuration(seconds)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

function Total({ label, value }: { label: string; value: string }) {
  return (
    <div {...stylex.props(styles.total)}>
      <div {...stylex.props(styles.totalLabel)}>{label}</div>
      <div {...stylex.props(styles.totalValue)}>{value}</div>
    </div>
  );
}

const styles = stylex.create({
  eyebrow: {
    fontSize: '11px',
    fontWeight: 900,
    letterSpacing: '1.6px',
    textTransform: 'uppercase',
    color: '#765F80',
  },
  heading: {
    fontFamily: 'Fredoka, sans-serif',
    fontWeight: 600,
    fontSize: '28px',
  },
  empty: {
    margin: '22px 0 8px',
    color: '#765F80',
    fontSize: '15px',
    fontWeight: 700,
    lineHeight: 1.45,
  },
  totals: {
    display: 'flex',
    gap: '12px',
    marginTop: '18px',
  },
  total: {
    flex: 1,
    background: '#FCF7FB',
    borderRadius: '18px',
    padding: '12px 16px',
  },
  totalLabel: {
    color: '#765F80',
    fontSize: '13px',
    fontWeight: 800,
  },
  totalValue: {
    fontFamily: 'Fredoka, sans-serif',
    fontWeight: 600,
    fontSize: '22px',
  },
  chart: {
    display: 'flex',
    listStyle: 'none',
    marginTop: '22px',
  },
  day: {
    flex: 1,
    minWidth: 0,
  },
  dayButton: {
    border: 'none',
    cursor: 'pointer',
    background: 'transparent',
    padding: 0,
    width: '100%',
  },
  plot: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'flex-end',
    height: '128px',
    borderBottom: '1px solid #E8DFEC',
  },
  value: {
    color: '#4A3B52',
    fontSize: '12px',
    fontWeight: 800,
    marginBottom: '4px',
  },
  bar: {
    width: '24px',
    borderRadius: '4px 4px 0 0',
    background: '#C46A96',
  },
  pickedBar: {
    background: '#8E3F66',
  },
  weekday: {
    display: 'block',
    marginTop: '6px',
    textAlign: 'center',
    color: '#765F80',
    fontSize: '12px',
    fontWeight: 700,
  },
  today: {
    color: '#4A3B52',
    fontWeight: 900,
  },
  picked: {
    color: '#8E3F66',
    fontWeight: 900,
    textDecoration: 'underline',
  },
  unit: {
    marginTop: '4px',
    textAlign: 'center',
    color: '#765F80',
    fontSize: '11px',
    fontWeight: 700,
  },
  tasksHeading: {
    marginTop: '22px',
  },
  tasks: {
    listStyle: 'none',
    marginTop: '4px',
  },
  task: {
    display: 'flex',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: '14px',
    padding: '8px 0',
    fontSize: '15px',
  },
  taskTitle: {
    minWidth: 0,
    overflowWrap: 'anywhere',
    fontWeight: 800,
  },
  noTask: {
    color: '#765F80',
    fontWeight: 700,
  },
  taskTime: {
    flex: 'none',
    color: '#765F80',
    fontWeight: 800,
  },
});

const bars = stylex.create({
  height: (share: number) => ({ height: `${Math.max(3, share * 100)}px` }),
});
