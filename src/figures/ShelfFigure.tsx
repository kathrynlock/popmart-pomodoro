import * as stylex from '@stylexjs/stylex';
import { smallImg } from './imageSrc';
import { breakpoints } from '../styles/breakpoints.stylex';
import type { OwnedFigure } from '../state/types';

// How a figure looks on the shelf, and while it's dragged along it.
export function ShelfFigure({ figure }: { figure: OwnedFigure }) {
  return (
    <>
      <div {...stylex.props(styles.figure)}>
        <div {...stylex.props(styles.clip)}>
          <img
            src={smallImg(figure.img)}
            alt=""
            draggable={false}
            {...stylex.props(styles.image)}
          />
        </div>
      </div>
      <div {...stylex.props(styles.name)}>{figure.name}</div>
      {figure.count > 1 && <span {...stylex.props(styles.count)}>×{figure.count}</span>}
    </>
  );
}

const styles = stylex.create({
  figure: {
    width: { default: '80px', [breakpoints.mobile]: '64px' },
    height: { default: '80px', [breakpoints.mobile]: '64px' },
    filter: 'drop-shadow(0 9px 6px rgba(74,59,82,.22))',
    transform: {
      default: 'translateY(0)',
      [stylex.when.ancestor(':hover')]: { default: null, [breakpoints.mouse]: 'translateY(-6px)' },
    },
    transition: 'transform 0.2s ease',
  },
  clip: {
    width: '100%',
    height: '100%',
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
    objectFit: 'contain',
    transform: 'scale(1.35)',
  },
  name: {
    fontSize: '11px',
    fontWeight: 800,
    color: '#855425',
    maxWidth: { default: '88px', [breakpoints.mobile]: '120px' },
    textAlign: 'center',
    lineHeight: '1.1',
    height: 'calc(13em / 11)',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  count: {
    position: 'absolute',
    top: '-2px',
    right: 0,
    background: '#fff',
    borderRadius: '9px',
    padding: '0 5px',
    fontWeight: 900,
    fontSize: '10px',
    color: '#765F80',
    boxShadow: '0 2px 6px rgba(74, 59, 82, 0.16)',
  },
});
