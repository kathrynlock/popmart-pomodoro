import * as stylex from '@stylexjs/stylex';

export const breakpoints = stylex.defineConsts({
  mobile: '@media (max-width: 760px)',
  // On a touch screen, a hover look would stay on after a tap.
  mouse: '@media (hover: hover)',
});
