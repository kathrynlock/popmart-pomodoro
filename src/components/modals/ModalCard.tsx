import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';

// The white card inside a Modal. `style` sets its width and padding.
export function ModalCard({
  children,
  style,
}: {
  children: ReactNode;
  style: stylex.StyleXStyles;
}) {
  return <div {...stylex.props(styles.card, style)}>{children}</div>;
}

const styles = stylex.create({
  card: {
    position: 'relative',
    background: '#fff',
    borderRadius: '30px',
    maxWidth: '100%',
    boxShadow: '0 30px 70px rgba(74, 59, 82, 0.28)',
    animation: 'ffModalIn 0.3s cubic-bezier(0.2, 0.9, 0.3, 1.2)',
  },
});
