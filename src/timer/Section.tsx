import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import { cardText } from '../ui/cardText';

export function Section({
  children,
  divided = false,
  label,
}: {
  children: ReactNode;
  divided?: boolean; // a dashed line above it
  label: string;
}) {
  return (
    <div {...stylex.props(divided ? styles.divided : styles.section)}>
      <div {...stylex.props(cardText.label)}>{label}</div>
      {children}
    </div>
  );
}

const styles = stylex.create({
  section: {
    marginTop: '20px',
  },
  divided: {
    marginTop: '22px',
    borderTop: '2px dashed #F0E8F4',
    paddingTop: '18px',
  },
});
