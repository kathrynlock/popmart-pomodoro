import * as stylex from '@stylexjs/stylex';
import { type ReactNode, use, useRef } from 'react';
import { breakpoints } from '../styles/breakpoints.stylex';
import { ModalClose } from './modalClose';
import { grab, useSwipeClosed } from './useSwipeClosed';

// The white card inside a Modal. `style` sets its width and padding. On a phone it fills the bottom
// of the screen instead, with a handle to swipe it closed.
export function ModalCard({
  children,
  style,
}: {
  children: ReactNode;
  style: stylex.StyleXStyles;
}) {
  const onClose = use(ModalClose);
  const handle = useRef<HTMLDivElement>(null);
  const swipe = useSwipeClosed(handle, onClose);
  return (
    <div {...swipe} {...stylex.props(styles.card, style, styles.sheet)}>
      {onClose && (
        <div ref={handle} {...grab} {...stylex.props(styles.handle)}>
          <div {...stylex.props(styles.bar)} />
        </div>
      )}
      {children}
    </div>
  );
}

const styles = stylex.create({
  card: {
    position: 'relative',
    background: '#fff',
    borderRadius: '30px',
    maxWidth: '100%',
    boxShadow: { default: '0 30px 70px rgba(74, 59, 82, 0.28)', [breakpoints.mobile]: 'none' },
    animation: {
      default: 'ffModalIn 0.3s cubic-bezier(0.2, 0.9, 0.3, 1.2)',
      [breakpoints.mobile]: 'ffSheetIn 0.45s cubic-bezier(0.32, 0.72, 0, 1)',
    },
  },
  sheet: {
    minWidth: { default: null, [breakpoints.mobile]: '100%' },
    borderBottomLeftRadius: { default: null, [breakpoints.mobile]: 0 },
    borderBottomRightRadius: { default: null, [breakpoints.mobile]: 0 },
    // Keeps the content above the home bar, on phones that have one.
    borderBottomWidth: { default: null, [breakpoints.mobile]: 'env(safe-area-inset-bottom)' },
    borderBottomStyle: { default: null, [breakpoints.mobile]: 'solid' },
    borderBottomColor: { default: null, [breakpoints.mobile]: 'transparent' },
  },
  handle: {
    display: { default: 'none', [breakpoints.mobile]: 'block' },
    position: 'absolute',
    top: 0,
    // Leaves the corner to the close button.
    insetInline: '72px',
    height: '32px',
    paddingTop: '8px',
    zIndex: 11,
    touchAction: 'none',
  },
  bar: {
    width: '38px',
    height: '5px',
    marginInline: 'auto',
    borderRadius: '3px',
    background: '#D8C7DE',
  },
});
