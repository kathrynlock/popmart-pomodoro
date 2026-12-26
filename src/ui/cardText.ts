import * as stylex from '@stylexjs/stylex';

// The small headings the windows share.
export const cardText = stylex.create({
  label: {
    fontSize: '11px',
    fontWeight: 900,
    letterSpacing: '1.4px',
    textTransform: 'uppercase',
    color: '#765F80',
  },
  // Above a window's title.
  eyebrow: {
    letterSpacing: '1.6px',
  },
  title: {
    fontFamily: 'Fredoka, sans-serif',
    fontWeight: 600,
    fontSize: '28px',
  },
});
