import * as stylex from '@stylexjs/stylex';

interface MinuteStepperProps {
  kind: 'timer' | 'focus' | 'break';
  max: number;
  min: number;
  onChange: (minutes: number) => void;
  step: number;
  value: number;
}

// Minutes with a button on each side to take some off or add some.
export function MinuteStepper({ kind, max, min, onChange, step, value }: MinuteStepperProps) {
  const look = looks[kind];
  const amount = `${kind === 'timer' ? '' : `${kind} `}${step} ${step === 1 ? 'minute' : 'minutes'}`;
  return (
    <div {...stylex.props(look.row)}>
      <button
        onClick={() => onChange(Math.max(min, value - step))}
        aria-label={`${amount} less`}
        {...stylex.props(look.button, look.less)}
      >
        –
      </button>
      <span aria-live="polite" {...stylex.props(look.value)}>
        {kind === 'timer' ? `${String(value).padStart(2, '0')}:00` : `${value} min`}
      </span>
      <button
        onClick={() => onChange(Math.min(max, value + step))}
        aria-label={`${amount} more`}
        {...stylex.props(look.button, look.more)}
      >
        +
      </button>
    </div>
  );
}

const styles = stylex.create({
  largeRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '20px',
    marginTop: '10px',
  },
  largeButton: {
    border: 'none',
    cursor: 'pointer',
    flex: 'none',
    width: '44px',
    height: '44px',
    borderRadius: '50%',
    fontSize: '24px',
    fontWeight: 900,
    lineHeight: 1,
    transition: 'transform 0.12s ease',
    transform: {
      default: null,
      ':active': 'scale(0.92)',
    },
  },
  minus: {
    background: '#F4EEF8',
    color: '#765F80',
  },
  plus: {
    background: '#FFE0BE',
    color: '#855425',
  },
  largeValue: {
    fontFamily: 'Nunito, sans-serif',
    fontWeight: 900,
    // Already large, and there's no room beside it on a phone. In points, 52px, because the build
    // turns every pixel here into rem.
    fontSize: 'min(3.25rem, 39pt)',
    lineHeight: 1,
    color: '#4A3B52',
    fontVariantNumeric: 'tabular-nums',
    minWidth: '160px',
  },
  row: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
  },
  button: {
    border: 'none',
    cursor: 'pointer',
    width: '34px',
    height: '34px',
    borderRadius: '50%',
    background: '#fff',
    fontSize: '20px',
    fontWeight: 900,
    lineHeight: 1,
    boxShadow: '0 2px 6px rgba(74,59,82,.1)',
    transition: 'transform 0.12s ease',
    transform: {
      default: null,
      ':active': 'scale(0.92)',
    },
  },
  focus: {
    color: '#855425',
  },
  break: {
    color: '#3A6E9C',
  },
  value: {
    fontWeight: 900,
    fontSize: '16px',
    color: '#4A3B52',
    minWidth: '60px',
    textAlign: 'center',
  },
});

const small = { row: styles.row, button: styles.button, value: styles.value };
const looks = {
  timer: {
    row: styles.largeRow,
    button: styles.largeButton,
    less: styles.minus,
    more: styles.plus,
    value: styles.largeValue,
  },
  focus: { ...small, less: styles.focus, more: styles.focus },
  break: { ...small, less: styles.break, more: styles.break },
};
