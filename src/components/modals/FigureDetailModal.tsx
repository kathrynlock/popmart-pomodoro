import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';
import { useAppState, useAppActions } from '../../context/AppContext';
import { useFigures } from '../../hooks/useFigures';
import { largeImg, smallImg } from '../../data/imageSrc';

export function FigureDetailModal() {
  const { state } = useAppState();
  const { toggleFigureDetail, toggleShelf } = useAppActions();
  const { findFigure } = useFigures();
  const [heroDone, setHeroDone] = useState<{ src: string; ok: boolean }>();

  if (!state.showFigureDetail || !state.selectedFigureId) return null;

  const figData = findFigure(state.selectedFigureId);
  if (!figData) return null;

  const { fig, set } = figData;
  const count = state.collection[fig.id] || 0;
  const inShelf = state.displayed.includes(fig.id);
  const isSecret = fig.rarity === 'secret';
  const hero = largeImg(fig.img);
  const heroLoaded = heroDone?.src === hero && heroDone.ok;
  const heroFailed = heroDone?.src === hero && !heroDone.ok;

  const setmates = set.figures
    .filter((x) => x.id !== fig.id)
    .map((x) => {
      const c = state.collection[x.id] || 0;
      const xOwned = c > 0;
      return {
        id: x.id,
        name: x.name,
        img: smallImg(x.img),
        owned: xOwned,
        count: c,
        color: x.color,
      };
    });

  return (
    <div onClick={() => toggleFigureDetail()} {...stylex.props(styles.backdrop)}>
      <div onClick={(e) => e.stopPropagation()} {...stylex.props(styles.card)}>
        <button onClick={() => toggleFigureDetail()} {...stylex.props(styles.close)}>
          ×
        </button>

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
          <div {...stylex.props(styles.name)}>{fig.name}</div>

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
              <div {...stylex.props(styles.setmatesLabel)}>also in {set.name}</div>
              <div {...stylex.props(styles.setmateList)}>
                {setmates.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => {
                      if (m.owned) {
                        toggleFigureDetail(m.id);
                      }
                    }}
                    {...stylex.props(styles.setmate, m.owned && styles.setmateOwned)}
                  >
                    {m.owned ? (
                      <div {...stylex.props(styles.setmateClip)}>
                        <img src={m.img} alt={m.name} {...stylex.props(styles.setmateImage)} />
                      </div>
                    ) : (
                      <span {...stylex.props(styles.setmateUnknown)}>❔</span>
                    )}
                    <span {...stylex.props(styles.setmateName)}>{m.owned ? m.name : '???'}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const styles = stylex.create({
  backdrop: {
    position: 'fixed',
    inset: 0,
    zIndex: 75,
    background: 'rgba(74, 59, 82, 0.4)',
    backdropFilter: 'blur(4px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '20px',
    animation: 'ffFade 0.2s ease',
  },
  card: {
    background: '#fff',
    borderRadius: '30px',
    width: '420px',
    maxWidth: '100%',
    maxHeight: '88vh',
    overflow: 'hidden',
    boxShadow: '0 30px 70px rgba(74, 59, 82, 0.3)',
    animation: 'ffModalIn 0.3s cubic-bezier(0.2, 0.9, 0.3, 1.2)',
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
  },
  close: {
    position: 'absolute',
    top: '16px',
    right: '18px',
    zIndex: 2,
    border: 'none',
    cursor: 'pointer',
    background: 'rgba(255, 255, 255, 0.85)',
    color: '#9B84A6',
    width: '34px',
    height: '34px',
    borderRadius: '12px',
    fontSize: '17px',
    fontWeight: 900,
  },
  hero: {
    width: '100%',
    aspectRatio: '1/1',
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
    flex: 1,
    maxHeight: 'calc(88vh - 400px)',
  },
  name: {
    fontFamily: 'Fredoka, sans-serif',
    fontWeight: 600,
    fontSize: '24px',
    marginTop: '2px',
  },
  rarity: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    marginTop: '8px',
    padding: '5px 14px',
    borderRadius: '16px',
    background: '#F4EEF8',
    color: '#8C74A0',
    fontWeight: 900,
    fontSize: '11px',
    letterSpacing: '1px',
    textTransform: 'uppercase',
  },
  from: {
    fontSize: '13px',
    color: '#A695AE',
    fontWeight: 700,
    marginTop: '12px',
  },
  setName: {
    color: '#8C74A0',
    fontWeight: 900,
  },
  owned: {
    fontSize: '13px',
    color: '#9BAF7A',
    fontWeight: 800,
    marginTop: '4px',
  },
  shelfButton: {
    marginTop: '18px',
    border: 'none',
    cursor: 'pointer',
    borderRadius: '16px',
    padding: '12px 22px',
    fontWeight: 900,
    fontSize: '14px',
    transition: 'all 0.2s ease',
  },
  addButton: {
    background: '#F5A0C4',
    color: '#fff',
  },
  removeButton: {
    background: '#F4EEF8',
    color: '#9B84A6',
  },
  setmates: {
    marginTop: '22px',
    borderTop: '2px dashed #F0E8F4',
    paddingTop: '16px',
  },
  setmatesLabel: {
    fontSize: '11px',
    fontWeight: 900,
    letterSpacing: '1.4px',
    textTransform: 'uppercase',
    color: '#C6AECD',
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
    border: 'none',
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
      ':hover': 'translateY(-2px)',
    },
  },
  setmateClip: {
    width: '34px',
    height: '34px',
    overflow: 'hidden',
  },
  setmateImage: {
    width: '100%',
    height: '100%',
    objectFit: 'contain',
    transform: 'scale(1.35)',
  },
  setmateUnknown: {
    fontSize: '26px',
    filter: 'grayscale(1)',
    opacity: 0.35,
  },
  setmateName: {
    fontSize: '10px',
    fontWeight: 800,
    color: '#8C74A0',
    textAlign: 'center',
    lineHeight: 1.15,
  },
});
