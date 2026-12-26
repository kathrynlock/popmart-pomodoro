import * as stylex from '@stylexjs/stylex';
import { attachCanvas } from './particles';

// A popover, so a window can lift it above itself (Modal.tsx).
export function ParticleCanvas() {
  return (
    <canvas ref={attachCanvas} aria-hidden popover="manual" {...stylex.props(styles.canvas)} />
  );
}

const styles = stylex.create({
  canvas: {
    position: 'fixed',
    inset: 0,
    width: '100%',
    height: '100%',
    // Shown whether or not it's open as a popover.
    display: 'block',
    backgroundColor: 'transparent',
    overflow: 'hidden',
    pointerEvents: 'none',
    zIndex: 80,
  },
});
