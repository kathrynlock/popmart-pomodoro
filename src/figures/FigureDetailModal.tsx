import * as stylex from '@stylexjs/stylex';
import { breakpoints } from '../styles/breakpoints.stylex';
import { useEffect, useRef, useState } from 'react';
import { useAppState, useAppActions } from '../state/AppContext';
import { figurePicture } from './figurePicture';
import { findFigure } from './figures';
import { largeImg, smallImg } from './imageSrc';
import { CloseButton } from '../ui/CloseButton';
import { cardText } from '../ui/cardText';
import { Modal } from '../ui/Modal';
import { ModalCard } from '../ui/ModalCard';

export function FigureDetailModal() {
  const { state } = useAppState();
  const { toggleFigureDetail, toggleShelf } = useAppActions();
  const [heroDone, setHeroDone] = useState<{ src: string; ok: boolean }>();

  // Picking another figure of the set replaces the button that was pressed.
  const title = useRef<HTMLHeadingElement>(null);
  const shown = useRef<string | null>(null);
  useEffect(() => {
    if (shown.current && state.selectedFigureId) title.current?.focus();
    shown.current = state.selectedFigureId;
  }, [state.selectedFigureId]);

  const figData = state.selectedFigureId && findFigure(state.selectedFigureId);
  if (!figData) return null;

  const { fig, set } = figData;
  const count = state.collection[fig.id] || 0;
  const inShelf = state.displayed.includes(fig.id);
  const isSecret = fig.rarity === 'secret';
  const hero = largeImg(fig.img);
  const heroLoaded = heroDone?.src === hero && heroDone.ok;
  const heroFailed = heroDone?.src === hero && !heroDone.ok;

  const setmates = set.figures.filter(({ id }) => id !== fig.id);

  return (
    <Modal label={fig.name} onClose={() => toggleFigureDetail()}>
      <ModalCard style={styles.card}>
        <CloseButton onClick={() => toggleFigureDetail()} style={styles.close} />

        <div key={fig.id} {...stylex.props(styles.hero)}>
          {/* The shelf or collection already loaded the small copy, so it shows at once and stays
              until the large one arrives. */}
          {!heroLoaded && (
            <img
              src={smallImg(fig.img)}
              alt=""
              {...stylex.props(styles.heroImage, styles.heroStandIn)}
            />
          )}
          {!heroFailed && (
            <img
              src={hero}
              alt={fig.name}
              onLoad={() => setHeroDone({ src: hero, ok: true })}
              onError={() => setHeroDone({ src: hero, ok: false })}
              {...stylex.props(styles.heroImage)}
            />
          )}
        </div>

        <div {...stylex.props(styles.body)}>
          <h1 ref={title} tabIndex={-1} {...stylex.props(styles.name)}>
            {fig.name}
          </h1>

          {isSecret && <div {...stylex.props(styles.rarity)}>{fig.rarity}</div>}

          <div {...stylex.props(styles.from)}>
            from <span {...stylex.props(styles.setName)}>{set.name}</span> · {set.series}
          </div>

          {count > 0 && (
            <>
              <div {...stylex.props(styles.owned)}>you have {count}</div>
              <button
                onClick={() => toggleShelf(fig.id)}
                {...stylex.props(
                  styles.shelfButton,
                  inShelf ? styles.removeButton : styles.addButton,
                )}
              >
                {inShelf ? 'remove from shelf' : 'add to shelf'}
              </button>
            </>
          )}

          {setmates.length > 0 && (
            <div {...stylex.props(styles.setmates)}>
              <h2 {...stylex.props(cardText.label, styles.setmatesLabel)}>also in {set.name}</h2>
              <div {...stylex.props(styles.setmateList)}>
                {setmates.map(({ id, img, name }) => {
                  const isOwned = (state.collection[id] || 0) > 0;
                  return (
                    <button
                      key={id}
                      disabled={!isOwned}
                      aria-label={isOwned ? undefined : 'not found yet'}
                      onClick={() => toggleFigureDetail(id)}
                      {...stylex.props(styles.setmate, isOwned && styles.setmateOwned)}
                    >
                      {isOwned ? (
                        <div {...stylex.props(styles.setmateClip)}>
                          <img src={smallImg(img)} alt="" {...stylex.props(figurePicture.crop)} />
                        </div>
                      ) : (
                        <span {...stylex.props(styles.setmateUnknown)}>❔</span>
                      )}
                      <span {...stylex.props(styles.setmateName)}>{isOwned ? name : '???'}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </ModalCard>
    </Modal>
  );
}

const styles = stylex.create({
  card: {
    width: '420px',
    maxHeight: '100%',
    overflow: 'hidden',
    boxShadow: { default: '0 30px 70px rgba(74, 59, 82, 0.3)', [breakpoints.mobile]: 'none' },
    display: 'flex',
    flexDirection: 'column',
  },
  close: {
    background: 'rgba(255, 255, 255, 0.85)',
  },
  hero: {
    width: '100%',
    aspectRatio: '1/1',
    maxHeight: '50dvh',
    background: 'linear-gradient(180deg, #FDF6EC, #FBEFDD)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  heroImage: {
    width: '78%',
    height: '78%',
    objectFit: 'contain',
    transform: 'scale(1.35)',
    filter: 'drop-shadow(0 14px 18px rgba(74, 59, 82, 0.16))',
  },
  heroStandIn: {
    position: 'absolute',
  },
  body: {
    padding: '22px 32px 28px',
    overflowY: 'auto',
    flex: '1 1 auto',
    minHeight: '140px',
  },
  name: {
    outline: 'none',
    fontFamily: 'Fredoka, sans-serif',
    fontWeight: 600,
    fontSize: '24px',
    marginTop: '2px',
  },
  rarity: {
    display: 'inline-block',
    marginTop: '8px',
    padding: '5px 14px',
    borderRadius: '16px',
    background: '#F4EEF8',
    color: '#765F80',
    fontWeight: 900,
    fontSize: '11px',
    letterSpacing: '1px',
    textTransform: 'uppercase',
  },
  from: {
    fontSize: '13px',
    color: '#765F80',
    fontWeight: 700,
    marginTop: '12px',
  },
  setName: {
    color: '#765F80',
    fontWeight: 900,
  },
  owned: {
    fontSize: '13px',
    color: '#4F6A24',
    fontWeight: 800,
    marginTop: '4px',
  },
  shelfButton: {
    marginTop: '18px',
    cursor: 'pointer',
    borderRadius: '16px',
    padding: '12px 22px',
    fontWeight: 900,
    fontSize: '14px',
    transition: 'all 0.2s ease',
  },
  addButton: {
    background: '#F5A0C4',
    color: '#5B2340',
  },
  removeButton: {
    background: '#F4EEF8',
    color: '#765F80',
  },
  setmates: {
    marginTop: '22px',
    borderTop: '2px dashed #F0E8F4',
    paddingTop: '16px',
  },
  setmatesLabel: {
    textAlign: 'center',
  },
  setmateList: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '10px',
    marginTop: '12px',
    justifyContent: 'center',
  },
  setmate: {
    cursor: 'default',
    background: '#F4F0F8',
    borderRadius: '16px',
    padding: '10px 8px',
    width: '74px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '4px',
    opacity: 0.55,
    transition: 'all 0.2s ease',
  },
  setmateOwned: {
    cursor: 'pointer',
    background: '#FCFAFE',
    opacity: 1,
    transform: {
      default: null,
      ':hover': { default: null, [breakpoints.mouse]: 'translateY(-2px)' },
    },
  },
  setmateClip: {
    width: '34px',
    height: '34px',
    overflow: 'hidden',
  },
  setmateUnknown: {
    fontSize: '26px',
    filter: 'grayscale(1)',
    opacity: 0.35,
  },
  setmateName: {
    fontSize: '10px',
    fontWeight: 800,
    color: '#765F80',
    textAlign: 'center',
    lineHeight: 1.15,
  },
});
