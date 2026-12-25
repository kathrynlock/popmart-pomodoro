import * as stylex from '@stylexjs/stylex';
import { useEffect, useRef } from 'react';
import { useAppState, useAppActions } from '../../context/AppContext';
import { FIGURE_SETS } from '../../data/figures';
import { smallImg } from '../../data/imageSrc';
import { Modal } from './Modal';
import { ScrollingCard } from './ScrollingCard';

export function CollectionModal() {
  const { state } = useAppState();
  return state.showCollection && <Collection />;
}

function Collection() {
  const { state } = useAppState();
  const { toggleCollection, toggleFigureDetail } = useAppActions();

  // Opened for one figure: start there, not at the top.
  const spotlight = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    spotlight.current?.scrollIntoView({ block: 'center', behavior: 'instant' });
    spotlight.current?.focus({ preventScroll: true });
  }, []);

  const rarityTextMap = { common: 'common', rare: 'rare', secret: 'secret' };

  return (
    <Modal label="my collection" onClose={toggleCollection}>
      <ScrollingCard
        onClose={toggleCollection}
        width="760px"
        heading={
          <>
            <div {...stylex.props(styles.eyebrow)}>my collection</div>
            <h1 {...stylex.props(styles.heading)}>all your figures</h1>
          </>
        }
      >
        {FIGURE_SETS.map((set) => {
          const ownedCount = set.figures.filter((f) => (state.collection[f.id] || 0) > 0).length;

          return (
            <div key={set.id} {...stylex.props(styles.set)}>
              <div {...stylex.props(styles.setHeader)}>
                <div>
                  <h2 {...stylex.props(styles.setName)}>{set.name}</h2>
                  <div {...stylex.props(styles.series)}>{set.series}</div>
                </div>
                <div {...stylex.props(styles.setCount)}>
                  {ownedCount}/{set.figures.length}
                </div>
              </div>

              <div {...stylex.props(styles.grid)}>
                {set.figures.map((f) => {
                  const count = state.collection[f.id] || 0;
                  const isOwned = count > 0;
                  const isSecret = f.rarity === 'secret';

                  return (
                    <button
                      key={f.id}
                      ref={f.id === state.spotlight ? spotlight : undefined}
                      disabled={!isOwned}
                      onClick={() => toggleFigureDetail(f.id)}
                      {...stylex.props(
                        styles.figure,
                        isOwned && styles.owned,
                        isOwned && isSecret && styles.ownedSecret,
                        f.id === state.spotlight && styles.spotlight,
                      )}
                    >
                      {isSecret && isOwned && (
                        <div {...stylex.props(styles.secretLabel)}>SECRET</div>
                      )}

                      {isOwned ? (
                        <div {...stylex.props(styles.clip)}>
                          <img src={smallImg(f.img)} alt={f.name} {...stylex.props(styles.image)} />
                        </div>
                      ) : (
                        <div {...stylex.props(styles.unknown)}>❔</div>
                      )}

                      <div {...stylex.props(styles.name, isOwned && styles.ownedName)}>
                        {isOwned ? f.name : isSecret ? '??? secret' : 'not found yet'}
                      </div>

                      {isSecret && isOwned && (
                        <div {...stylex.props(styles.rarity)}>{rarityTextMap[f.rarity]}</div>
                      )}

                      {count > 1 && <div {...stylex.props(styles.count)}>×{count}</div>}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </ScrollingCard>
    </Modal>
  );
}

const styles = stylex.create({
  eyebrow: {
    fontSize: '11px',
    fontWeight: 900,
    letterSpacing: '1.6px',
    textTransform: 'uppercase',
    color: '#765F80',
  },
  heading: {
    fontFamily: 'Fredoka, sans-serif',
    fontWeight: 600,
    fontSize: '28px',
  },
  set: {
    marginTop: '26px',
  },
  setHeader: {
    display: 'flex',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: '10px',
  },
  setName: {
    fontFamily: 'Fredoka, sans-serif',
    fontWeight: 600,
    fontSize: '19px',
    color: '#4A3B52',
  },
  series: {
    fontSize: '12px',
    fontWeight: 800,
    color: '#765F80',
    marginTop: '1px',
  },
  setCount: {
    fontWeight: 900,
    color: '#765F80',
    background: '#F4EEF8',
    borderRadius: '14px',
    padding: '5px 12px',
    fontSize: '13px',
    flex: 'none',
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))',
    gap: '14px',
    marginTop: '12px',
  },
  figure: {
    border: '2px solid #EFE9F3',
    cursor: 'default',
    position: 'relative',
    background: '#F7F4FA',
    borderRadius: '22px',
    padding: '20px 10px 14px',
    textAlign: 'center',
    boxShadow: '0 8px 18px rgba(74, 59, 82, 0.06)',
    transition: 'transform 0.14s ease',
  },
  owned: {
    border: '2px solid #F0E7F5',
    cursor: 'pointer',
    background: '#FCFAFE',
    transform: {
      default: null,
      ':hover': 'translateY(-3px)',
    },
  },
  ownedSecret: {
    border: '2px solid #FFE3A8',
    background: '#FFF6E4',
  },
  spotlight: {
    border: '2px solid #F5A0C4',
    boxShadow: '0 0 0 4px #FFE1EE, 0 8px 18px rgba(74, 59, 82, 0.06)',
  },
  secretLabel: {
    position: 'absolute',
    top: '8px',
    left: 0,
    right: 0,
    fontSize: '10px',
    fontWeight: 900,
    letterSpacing: '1px',
    color: '#855425',
  },
  clip: {
    width: '60px',
    height: '60px',
    overflow: 'hidden',
    margin: '0 auto',
  },
  image: {
    width: '100%',
    height: '100%',
    objectFit: 'contain',
    transform: 'scale(1.35)',
  },
  unknown: {
    fontSize: '52px',
    lineHeight: 1,
    filter: 'grayscale(1)',
    opacity: 0.28,
  },
  name: {
    fontFamily: 'Fredoka, sans-serif',
    fontWeight: 500,
    fontSize: '14px',
    marginTop: '9px',
    color: '#765F80',
  },
  ownedName: {
    color: '#4A3B52',
  },
  rarity: {
    fontSize: '10px',
    fontWeight: 900,
    letterSpacing: '0.6px',
    textTransform: 'uppercase',
    marginTop: '3px',
    color: '#855425',
  },
  count: {
    position: 'absolute',
    bottom: '9px',
    right: '11px',
    background: '#fff',
    borderRadius: '12px',
    padding: '2px 8px',
    fontWeight: 900,
    fontSize: '11px',
    color: '#765F80',
    boxShadow: '0 3px 8px rgba(74, 59, 82, 0.12)',
  },
});
