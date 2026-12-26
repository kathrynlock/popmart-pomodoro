import * as stylex from '@stylexjs/stylex';
import { useAppActions, useAppState } from '../../context/AppContext';
import { BLIND_BOXES } from '../../data/figures';
import { breakpoints } from '../../styles/breakpoints.stylex';
import { Section } from './Section';
import { sessionStyles } from './sessionStyles';

export function BoxColorPicker() {
  const { state } = useAppState();
  const { setSessionBox } = useAppActions();

  return (
    <Section divided label="pick your box’s wrapping">
      <div {...stylex.props(sessionStyles.note)}>
        just the color. you'll choose which set to open when you finish
      </div>
      <div role="group" aria-label="box wrapping" {...stylex.props(styles.boxes)}>
        {BLIND_BOXES.map((box, i) => (
          <button
            key={i}
            onClick={() => setSessionBox(i)}
            aria-label={`${box.name} box`}
            aria-pressed={state.sessionBox === i}
            {...stylex.props(styles.box, state.sessionBox === i && styles.boxSelected)}
          >
            <div {...stylex.props(styles.swatch, boxFill.color(box.color))}>
              <div {...stylex.props(styles.ribbon, styles.ribbonVertical)} />
              <div {...stylex.props(styles.ribbon, styles.ribbonHorizontal)} />
            </div>
          </button>
        ))}
      </div>
    </Section>
  );
}

const styles = stylex.create({
  boxes: {
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: { default: '8px', [breakpoints.mobile]: '2px' },
    marginTop: '14px',
  },
  box: {
    border: '3px solid transparent',
    cursor: 'pointer',
    background: 'transparent',
    borderRadius: '16px',
    padding: { default: '4px', [breakpoints.mobile]: '1px' },
    transition: 'transform 0.14s ease',
    transform: 'none',
  },
  boxSelected: {
    border: '3px solid #F5A0C4',
    transform: 'translateY(-4px)',
  },
  swatch: {
    position: 'relative',
    width: { default: '44px', [breakpoints.mobile]: '36px' },
    height: { default: '40px', [breakpoints.mobile]: '34px' },
    borderRadius: '11px',
    boxShadow: '0 4px 10px rgba(74,59,82,.14)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ribbon: {
    position: 'absolute',
    background: 'rgba(255,255,255,.65)',
  },
  ribbonVertical: {
    left: '50%',
    top: 0,
    bottom: 0,
    width: '8px',
    marginLeft: '-4px',
  },
  ribbonHorizontal: {
    top: '50%',
    left: 0,
    right: 0,
    height: '8px',
    marginTop: '-4px',
  },
});

const boxFill = stylex.create({
  color: (color: string) => ({ background: color }),
});
