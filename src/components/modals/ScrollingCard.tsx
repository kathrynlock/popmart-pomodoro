import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import { breakpoints } from '../../styles/breakpoints.stylex';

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
    <div {...stylex.props(styles.card, styles.width(width))}>
      <div {...scroll} className={`ff-scroll ${scroll.className}`}>
        <div {...stylex.props(styles.header, centered && styles.centeredHeader)}>
          <button
            onClick={onClose}
            aria-label="close"
            title="close"
            {...stylex.props(styles.close)}
          >
            ×
          </button>
          {heading}
        </div>
        {children}
      </div>
    </div>
  );
}

const styles = stylex.create({
  card: {
    display: 'flex',
    background: '#fff',
    borderRadius: '32px',
    maxWidth: '100%',
    maxHeight: '92vh',
    overflow: 'hidden',
    boxShadow: '0 30px 70px rgba(74, 59, 82, 0.28)',
    animation: 'ffModalIn 0.3s cubic-bezier(0.2, 0.9, 0.3, 1.2)',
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
    position: 'absolute',
    top: '18px',
    right: { default: '20px', [breakpoints.mobile]: '16px' },
    border: 'none',
    cursor: 'pointer',
    background: '#F4EEF8',
    color: '#765F80',
    width: '34px',
    height: '34px',
    borderRadius: '12px',
    fontSize: '17px',
    fontWeight: 900,
  },
});
