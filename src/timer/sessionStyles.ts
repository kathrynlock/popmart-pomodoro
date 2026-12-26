import * as stylex from '@stylexjs/stylex';

// Shared by the parts of the session window.
export const sessionStyles = stylex.create({
  label: {
    fontSize: '11px',
    fontWeight: 900,
    letterSpacing: '1.4px',
    textTransform: 'uppercase',
    color: '#765F80',
  },
  note: {
    fontSize: '12px',
    color: '#765F80',
    fontWeight: 700,
    marginTop: '3px',
  },
  options: {
    display: 'flex',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: '8px',
    marginTop: '14px',
  },
  option: {
    border: 'none',
    cursor: 'pointer',
    background: '#F6EFF7',
    color: '#6E5A78',
    borderRadius: '14px',
    padding: '8px 14px',
    fontWeight: 900,
    fontSize: '13px',
    transition: 'all 0.14s ease',
  },
  optionSelected: {
    background: '#FFDDB8',
  },
});
