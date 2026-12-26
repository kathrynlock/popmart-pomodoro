import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import { breakpoints } from '../styles/breakpoints.stylex';
import { CloseButton } from './CloseButton';
import { ModalCard } from './ModalCard';
import { grab } from './useSwipeClosed';

interface ScrollingCardProps {
  centered?: boolean;
  children: ReactNode;
  heading: ReactNode;
  onClose: () => void;
  width: string;
}

// A window whose content can be taller than the screen. Its heading stays put, so the close button
// is always in reach and never covers what scrolls past.
export function ScrollingCard({
  centered = false,
  children,
  heading,
  onClose,
  width,
}: ScrollingCardProps) {
  const scroll = stylex.props(styles.scroll, centered && styles.centered);
  return (
    <ModalCard style={[styles.card, styles.width(width)]}>
      <div {...scroll} className={`ff-scroll ${scroll.className}`}>
        <div {...grab} {...stylex.props(styles.header, centered && styles.centeredHeader)}>
          <CloseButton onClick={onClose} style={styles.close} />
          {heading}
        </div>
        {children}
      </div>
    </ModalCard>
  );
}

const styles = stylex.create({
  card: {
    display: 'flex',
    borderRadius: '32px',
    maxHeight: '100%',
    overflow: 'hidden',
  },
  width: (width: string) => ({ width }),
  scroll: {
    flex: 1,
    minWidth: 0,
    paddingInline: { default: '34px', [breakpoints.mobile]: '20px' },
    paddingBottom: { default: '30px', [breakpoints.mobile]: '24px' },
    overflowX: 'hidden',
    overflowY: 'auto',
    // What gets the keyboard focus scrolls clear of the heading.
    scrollPaddingTop: '100px',
  },
  centered: {
    textAlign: 'center',
  },
  header: {
    position: 'sticky',
    top: 0,
    zIndex: 10,
    // On a phone, pulling the heading down closes the window.
    touchAction: { default: null, [breakpoints.mobile]: 'none' },
    background: '#fff',
    marginInline: { default: '-34px', [breakpoints.mobile]: '-20px' },
    paddingTop: { default: '28px', [breakpoints.mobile]: '20px' },
    paddingBottom: '10px',
    paddingLeft: { default: '34px', [breakpoints.mobile]: '20px' },
    paddingRight: '64px',
  },
  centeredHeader: {
    paddingLeft: '64px',
  },
  close: {
    top: '18px',
    right: { default: '20px', [breakpoints.mobile]: '16px' },
  },
});
