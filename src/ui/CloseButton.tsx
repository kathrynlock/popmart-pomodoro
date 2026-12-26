import * as stylex from '@stylexjs/stylex';
import { closeWindow } from './closeWindow';

// The × in a card's corner.
export function CloseButton({
  onClick,
  style,
}: {
  onClick: () => void;
  style?: stylex.StyleXStyles;
}) {
  return (
    <button
      onClick={(event) => closeWindow(event.currentTarget, onClick)}
      aria-label="close"
      title="close"
      {...stylex.props(styles.close, style)}
    >
      ×
    </button>
  );
}

const styles = stylex.create({
  close: {
    position: 'absolute',
    top: '16px',
    right: '18px',
    zIndex: 3,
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
