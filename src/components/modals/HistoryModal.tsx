import * as stylex from '@stylexjs/stylex';
import { useAppState, useAppActions } from '../../context/AppContext';
import { formatDuration, summarize } from '../../services/history';
import type { FocusSession } from '../../types';

export function HistoryModal() {
  const { state } = useAppState();
  const { toggleHistory } = useAppActions();

  if (!state.showHistory) return null;

  const scroll = stylex.props(styles.scroll);
  return (
    <div onClick={toggleHistory} {...stylex.props(styles.backdrop)}>
      <div
        aria-label="focus history"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        {...stylex.props(styles.card)}
      >
        <div {...scroll} className={`ff-scroll ${scroll.className}`}>
          <button onClick={toggleHistory} title="close" {...stylex.props(styles.close)}>
            ×
          </button>
          <div {...stylex.props(styles.eyebrow)}>focus history</div>
          <div {...stylex.props(styles.heading)}>time you've spent</div>
          <History sessions={state.sessions} />
        </div>
      </div>
    </div>
  );
}

function History({ sessions }: { sessions: FocusSession[] }) {
  const { days, tasks, today, total } = summarize(sessions);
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
  return (
    <>
      <div {...stylex.props(styles.totals)}>
        <Total label="today" value={today ? formatDuration(today) : 'not yet'} />
        <Total label="last 7 days" value={formatDuration(total)} />
      </div>

      <ol aria-label="focus time each day" {...stylex.props(styles.chart)}>
        {days.map(({ date, seconds, sessions: count }, index) => {
          const isToday = index === days.length - 1;
          const summary = `${date.toLocaleDateString(undefined, {
            weekday: 'long',
            month: 'long',
            day: 'numeric',
          })}: ${
            count
              ? `${formatDuration(seconds)} in ${count} ${count === 1 ? 'session' : 'sessions'}`
              : 'no sessions'
          }`;
          return (
            <li key={index} aria-label={summary} title={summary} {...stylex.props(styles.day)}>
              <span aria-hidden {...stylex.props(styles.plot)}>
                {seconds > 0 && (
                  <>
                    <span {...stylex.props(styles.value)}>{Math.round(seconds / 60)}</span>
                    <span {...stylex.props(styles.bar, bars.height(seconds / longest))} />
                  </>
                )}
              </span>
              <span aria-hidden {...stylex.props(styles.weekday, isToday && styles.today)}>
                {isToday ? 'today' : date.toLocaleDateString(undefined, { weekday: 'short' })}
              </span>
            </li>
          );
        })}
      </ol>
      <div {...stylex.props(styles.unit)}>minutes a day</div>

      <div {...stylex.props(styles.eyebrow, styles.tasksHeading)}>what you worked on</div>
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
  backdrop: {
    position: 'fixed',
    inset: 0,
    zIndex: 70,
    background: 'rgba(74, 59, 82, 0.36)',
    backdropFilter: 'blur(3px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '20px',
    animation: 'ffFade 0.2s ease',
  },
  card: {
    background: '#fff',
    borderRadius: '32px',
    width: '480px',
    maxWidth: '100%',
    maxHeight: '88vh',
    overflow: 'hidden',
    boxShadow: '0 30px 70px rgba(74, 59, 82, 0.28)',
    animation: 'ffModalIn 0.3s cubic-bezier(0.2, 0.9, 0.3, 1.2)',
    position: 'relative',
  },
  scroll: {
    padding: '30px 30px 26px',
    maxHeight: '88vh',
    overflowY: 'auto',
  },
  close: {
    position: 'absolute',
    top: '18px',
    right: '20px',
    border: 'none',
    cursor: 'pointer',
    background: '#F4EEF8',
    color: '#9B84A6',
    width: '34px',
    height: '34px',
    borderRadius: '12px',
    fontSize: '17px',
    fontWeight: 900,
  },
  eyebrow: {
    fontSize: '11px',
    fontWeight: 900,
    letterSpacing: '1.6px',
    textTransform: 'uppercase',
    color: '#8D7596',
  },
  heading: {
    fontFamily: 'Fredoka, sans-serif',
    fontWeight: 600,
    fontSize: '28px',
  },
  empty: {
    margin: '22px 0 8px',
    color: '#8D7596',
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
    color: '#8D7596',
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
  weekday: {
    display: 'block',
    marginTop: '6px',
    textAlign: 'center',
    color: '#8D7596',
    fontSize: '12px',
    fontWeight: 700,
  },
  today: {
    color: '#4A3B52',
    fontWeight: 900,
  },
  unit: {
    marginTop: '4px',
    textAlign: 'center',
    color: '#8D7596',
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
    color: '#8D7596',
    fontWeight: 700,
  },
  taskTime: {
    flex: 'none',
    color: '#8D7596',
    fontWeight: 800,
  },
});

const bars = stylex.create({
  height: (share: number) => ({ height: `${Math.max(3, share * 100)}px` }),
});
