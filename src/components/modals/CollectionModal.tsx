import * as stylex from '@stylexjs/stylex';
import { useAppState, useAppActions } from '../../context/AppContext';
import { FIGURE_SETS } from '../../data/figures';
import { smallImg } from '../../data/imageSrc';

export function CollectionModal() {
  const { state } = useAppState();
  const { toggleCollection, toggleFigureDetail } = useAppActions();

  if (!state.showCollection) return null;

  const rarityTextMap = { common: 'common', rare: 'rare', secret: 'secret' };
  const scroll = stylex.props(styles.scroll);

  return (
    <div onClick={toggleCollection} {...stylex.props(styles.backdrop)}>
      <div onClick={(e) => e.stopPropagation()} {...stylex.props(styles.card)}>
        <div {...scroll} className={`ff-scroll ${scroll.className}`}>
          <button onClick={toggleCollection} {...stylex.props(styles.close)}>
            ×
          </button>

          <div {...stylex.props(styles.header)}>
            <div>
              <div {...stylex.props(styles.eyebrow)}>my collection</div>
              <div {...stylex.props(styles.heading)}>all your figures</div>
            </div>
          </div>

          {FIGURE_SETS.map((set) => {
            const ownedCount = set.figures.filter((f) => (state.collection[f.id] || 0) > 0).length;

            return (
              <div key={set.id} {...stylex.props(styles.set)}>
                <div {...stylex.props(styles.setHeader)}>
                  <div>
                    <div {...stylex.props(styles.setName)}>{set.name}</div>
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
                        onClick={() => isOwned && toggleFigureDetail(f.id)}
                        {...stylex.props(
                          styles.figure,
                          isOwned && styles.owned,
                          isOwned && isSecret && styles.ownedSecret,
                        )}
                      >
                        {isSecret && isOwned && (
                          <div {...stylex.props(styles.secretLabel)}>SECRET</div>
                        )}

                        {isOwned ? (
                          <div {...stylex.props(styles.clip)}>
                            <img
                              src={smallImg(f.img)}
                              alt={f.name}
                              {...stylex.props(styles.image)}
                            />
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
        </div>
      </div>
    </div>
  );
}

const styles = stylex.create({
  backdrop: {
    position: 'fixed',
    inset: 0,
    zIndex: 70,
    background: 'rgba(74, 59, 82, 0.36)',
    backdropFilter: 'blur(3px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '20px',
    animation: 'ffFade 0.2s ease',
  },
  card: {
    background: '#fff',
    borderRadius: '32px',
    width: '760px',
    maxWidth: '100%',
    maxHeight: '88vh',
    overflow: 'hidden',
    boxShadow: '0 30px 70px rgba(74, 59, 82, 0.28)',
    animation: 'ffModalIn 0.3s cubic-bezier(0.2, 0.9, 0.3, 1.2)',
    position: 'relative',
  },
  scroll: {
    padding: '32px 34px 30px',
    marginTop: '6px',
    maxHeight: 'calc(88vh - 12px)',
    overflowY: 'auto',
    overflowX: 'hidden',
  },
  close: {
    position: 'absolute',
    top: '18px',
    right: '20px',
    border: 'none',
    cursor: 'pointer',
    background: '#F4EEF8',
    color: '#9B84A6',
    width: '34px',
    height: '34px',
    borderRadius: '12px',
    fontSize: '17px',
    fontWeight: 900,
    zIndex: 10,
  },
  header: {
    display: 'flex',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: '12px',
    flexWrap: 'wrap',
  },
  eyebrow: {
    fontSize: '11px',
    fontWeight: 900,
    letterSpacing: '1.6px',
    textTransform: 'uppercase',
    color: '#C6AECD',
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
    color: '#B29BB8',
    marginTop: '1px',
  },
  setCount: {
    fontWeight: 900,
    color: '#8C74A0',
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
  secretLabel: {
    position: 'absolute',
    top: '8px',
    left: 0,
    right: 0,
    fontSize: '10px',
    fontWeight: 900,
    letterSpacing: '1px',
    color: '#B8763A',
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
    color: '#C3B4CB',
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
    color: '#D19A3D',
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
    color: '#8C74A0',
    boxShadow: '0 3px 8px rgba(74, 59, 82, 0.12)',
  },
});
