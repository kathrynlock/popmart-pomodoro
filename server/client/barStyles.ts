import * as stylex from '@stylexjs/stylex';
import { breakpoints } from '../../src/styles/breakpoints.stylex.ts';

// Shared by the bar above the board and the account window.
export const barStyles = stylex.create({
  label: {
    color: '#765F80',
    fontSize: '13px',
    fontWeight: 800,
  },
  wideOnly: {
    display: { default: 'inline', [breakpoints.mobile]: 'none' },
  },
  pillButton: {
    cursor: 'pointer',
    background: '#fff',
    color: '#765F80',
    borderRadius: '14px',
    padding: '8px 14px',
    fontSize: '13px',
    fontWeight: 900,
    boxShadow: '0 3px 8px rgba(74, 59, 82, 0.08)',
  },
  about: {
    marginRight: 'auto',
    color: '#765F80',
    fontSize: '12px',
    fontWeight: 700,
  },
  notice: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    background: '#FFF8F0',
    color: '#855425',
    borderRadius: '14px',
    padding: '7px 12px',
    fontSize: '13px',
    fontWeight: 800,
  },
  dismiss: {
    cursor: 'pointer',
    fontSize: '15px',
    fontWeight: 900,
    lineHeight: 1,
  },
});
