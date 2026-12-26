import * as stylex from '@stylexjs/stylex';
import { columnHeadingId, columns, TASK_ORDER } from '../data/columns';
import type { Task, TaskStatus } from '../types';
import { breakpoints } from '../styles/breakpoints.stylex';
import { prefersReducedMotion } from '../services/motion';

// A phone stacks the columns, so the lower ones start off screen. This says what's in each one and
// goes there.
export function ColumnLinks({ tasks }: { tasks: readonly Task[] }) {
  const goTo = (status: TaskStatus) => {
    const heading = document.getElementById(columnHeadingId(status));
    const smooth = !prefersReducedMotion();
    heading
      ?.closest('section')
      ?.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'instant' });
    heading?.focus({ preventScroll: true });
  };

  return (
    <nav aria-label="task lists" {...stylex.props(styles.nav)}>
      {TASK_ORDER.map((status) => (
        <button key={status} onClick={() => goTo(status)} {...stylex.props(styles.link)}>
          <span {...stylex.props(styles.dot, dotFill.color(columns[status].dot))} />
          {columns[status].title}{' '}
          <span {...stylex.props(styles.count)}>
            {tasks.filter((task) => task.status === status).length}
          </span>
        </button>
      ))}
    </nav>
  );
}

const styles = stylex.create({
  nav: {
    display: { default: 'none', [breakpoints.mobile]: 'flex' },
    flexWrap: 'wrap',
    flexShrink: 0,
    gap: '6px',
    padding: '10px 16px 6px',
    position: 'relative',
    zIndex: 2,
  },
  link: {
    flex: '1 1 auto',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '6px',
    border: 'none',
    cursor: 'pointer',
    borderRadius: '14px',
    padding: '9px 10px',
    background: '#fff',
    color: '#4A3B52',
    fontSize: '13px',
    fontWeight: 900,
    whiteSpace: 'nowrap',
    boxShadow: '0 3px 8px rgba(74, 59, 82, 0.08)',
  },
  dot: {
    width: '9px',
    height: '9px',
    borderRadius: '50%',
  },
  count: {
    color: '#765F80',
  },
});

const dotFill = stylex.create({
  color: (color: string) => ({ background: color }),
});
