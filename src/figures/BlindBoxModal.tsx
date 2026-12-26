import * as stylex from '@stylexjs/stylex';
import { breakpoints } from '../styles/breakpoints.stylex';
import {
  type MouseEvent,
  type PointerEvent,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useAppState, useAppActions } from '../state/AppContext';
import { ACTIVE_SETS, BLIND_BOXES, pickRandomFigure } from './figures';
import type { Figure, FigureSet } from '../state/types';
import { prepareSound } from '../timer/alerts';
import { confetti, sparkles } from '../ui/particles';
import { largeImg, smallImg } from './imageSrc';
import { CloseButton } from '../ui/CloseButton';
import { Modal } from '../ui/Modal';
import { ModalCard } from '../ui/ModalCard';
import { prefersReducedMotion } from '../ui/motion';

const SECRET_REVEAL = {
  confetti: {
    count: 160,
    power: 13,
    palette: ['#FFE7A8', '#FFD27A', '#FFC58A', '#FFF0C4', '#FAF2A8'],
  },
  sparkles: {
    count: 90,
    power: 8,
    jitter: 30,
    colors: ['#FFE7A8', '#FFD27A', '#FFF0C4', '#FFC58A', '#FFF6D6'],
  },
};
const REVEAL = {
  confetti: { count: 80, power: 9 },
  sparkles: { count: 45, power: 6, jitter: 30 },
};

export function BlindBoxModal() {
  const { state } = useAppState();
  const { toggleBlindbox, blindBoxShake, blindBoxReveal } = useAppActions();
  const [shakeFigure, setShakeFigure] = useState<Figure | null>(null);
  // Each step replaces the button that led to it. Moving the focus here keeps the keyboard's place,
  // and has screen readers read the new step out.
  const landing = useRef<HTMLHeadingElement & HTMLButtonElement>(null);
  useEffect(() => landing.current?.focus(), [state.bbPhase]);

  const openBox = (set: FigureSet) => {
    // Pick now so the figure's picture downloads while the box shakes.
    const fig = pickRandomFigure(set);
    setShakeFigure(fig);
    blindBoxShake();

    const cx = window.innerWidth / 2;
    const cy = window.innerHeight * 0.44;
    const shaking = setInterval(() => sparkles(cx, cy, { count: 6, jitter: 90, power: 3 }), 160);
    const calm = prefersReducedMotion();
    setTimeout(
      () => {
        clearInterval(shaking);
        blindBoxReveal(fig);
        const effects = fig.rarity === 'secret' ? SECRET_REVEAL : REVEAL;
        sparkles(cx, cy, effects.sparkles);
        confetti(cx, cy - 20, effects.confetti);
      },
      calm ? 350 : 1700,
    );
  };

  const boxColor = boxFill.color((BLIND_BOXES[state.bbBox] || BLIND_BOXES[0]).color);
  // The box is on its way open, so there's nothing to close until the figure is out.
  const shaking = state.bbPhase === 'shake';

  return (
    <Modal label="blind box" onClose={shaking ? undefined : toggleBlindbox}>
      <ModalCard style={styles.card}>
        {!shaking && <CloseButton onClick={toggleBlindbox} />}
        {state.bbPhase === 'ready' && (
          <PickBox boxColor={boxColor} landing={landing} onPick={openBox} />
        )}
        {shaking && <ShakingBox boxColor={boxColor} fig={shakeFigure} landing={landing} />}
        {state.bbPhase === 'reveal' && state.bbFigure && (
          <FoundFigure fig={state.bbFigure} landing={landing} />
        )}
        {state.bbPhase === 'empty' && <NoBoxes landing={landing} onClose={toggleBlindbox} />}
      </ModalCard>
    </Modal>
  );
}

type Landing = RefObject<(HTMLHeadingElement & HTMLButtonElement) | null>;
type BoxColor = ReturnType<typeof boxFill.color>;

const canHover = matchMedia('(hover: hover)').matches;

// A finger can't hover, so holding a box shows who could be inside. Lifting it doesn't open the box.
function useHold(onHold: (id: string) => void) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const held = useRef(false);
  const stop = () => clearTimeout(timer.current);
  useEffect(() => stop, []);
  return {
    wasHeld: () => held.current,
    on: (id: string) => ({
      onPointerDown: ({ pointerType }: PointerEvent) => {
        stop();
        held.current = false;
        if (pointerType === 'mouse') return;
        timer.current = setTimeout(() => {
          held.current = true;
          onHold(id);
        }, 300);
      },
      onPointerUp: stop,
      onPointerCancel: stop, // the finger is scrolling
      // Android's menu for a picture. globals.css stops the iPhone's.
      onContextMenu: (event: MouseEvent) => {
        if (!canHover) event.preventDefault();
      },
      // Pressing Enter after a hold still opens the box.
      onKeyDown: () => {
        held.current = false;
      },
    }),
  };
}

function PickBox({
  boxColor,
  landing,
  onPick,
}: {
  boxColor: BoxColor;
  landing: Landing;
  onPick: (set: FigureSet) => void;
}) {
  const [hoveredSetId, setHoveredSetId] = useState<string | null>(null);
  const hoveredSet = ACTIVE_SETS.find((set) => set.id === hoveredSetId);
  const hold = useHold(setHoveredSetId);
  return (
    <div>
      <h1 ref={landing} tabIndex={-1} {...stylex.props(styles.readyTitle)}>
        your blind box is here!
      </h1>
      <div {...stylex.props(styles.readySubtitle)}>pick a box to open</div>

      <div {...stylex.props(styles.sets)}>
        {ACTIVE_SETS.map((set) => (
          <button
            key={set.id}
            onClick={() => {
              if (!hold.wasHeld()) onPick(set);
            }}
            {...hold.on(set.id)}
            title={`open a ${set.name} box`}
            {...stylex.props(styles.set, hoveredSetId === set.id && styles.setHovered)}
            onPointerEnter={(event) => event.pointerType === 'mouse' && setHoveredSetId(set.id)}
            onPointerLeave={(event) => event.pointerType === 'mouse' && setHoveredSetId(null)}
            onFocus={() => setHoveredSetId(set.id)}
            onBlur={() => setHoveredSetId(null)}
          >
            {set.box ? (
              <img src={largeImg(set.box)} alt={set.name} {...stylex.props(styles.setImage)} />
            ) : (
              <div {...stylex.props(styles.setFallback)}>
                <div {...stylex.props(styles.setFallbackBox, boxColor)}>
                  <div {...stylex.props(styles.ribbon, styles.setRibbonVertical)} />
                  <div {...stylex.props(styles.ribbon, styles.setRibbonHorizontal)} />
                </div>
              </div>
            )}
            <div {...stylex.props(styles.setName)}>
              {set.name.replace(/^Nyota\s*[—×-]?\s*/, '')}
            </div>
          </button>
        ))}
      </div>

      <div {...stylex.props(styles.preview)}>
        {hoveredSet ? (
          <>
            <div {...stylex.props(styles.previewLabel)}>who could be inside</div>
            <div {...stylex.props(styles.previewFigures)}>
              {hoveredSet.figures.map((f) => (
                <div
                  key={f.id}
                  title={f.rarity === 'secret' ? 'secret figure' : f.name}
                  {...stylex.props(
                    styles.previewFigure,
                    f.rarity === 'secret' ? styles.previewSecret : styles.figureColor(f.color),
                  )}
                >
                  {f.rarity === 'secret' ? (
                    '?'
                  ) : (
                    <img
                      src={smallImg(f.img)}
                      alt={f.name}
                      {...stylex.props(styles.previewImage)}
                    />
                  )}
                </div>
              ))}
            </div>
          </>
        ) : (
          <div {...stylex.props(styles.previewHint)}>
            {canHover ? 'hover' : 'hold'} a box to see who's inside
          </div>
        )}
      </div>
    </div>
  );
}

function ShakingBox({
  boxColor,
  fig,
  landing,
}: {
  boxColor: BoxColor;
  fig: Figure | null;
  landing: Landing;
}) {
  return (
    <div {...stylex.props(styles.shakePhase)}>
      <h1 ref={landing} tabIndex={-1} {...stylex.props(styles.shakeTitle)}>
        ooh… what could it be?
      </h1>
      <div {...stylex.props(styles.shakeStage)}>
        <div {...stylex.props(styles.shakeGlow)} />
        <div {...stylex.props(styles.shakeBox, boxColor)}>
          <div {...stylex.props(styles.ribbon, styles.shakeRibbonVertical)} />
          <div {...stylex.props(styles.ribbon, styles.shakeRibbonHorizontal)} />
        </div>
      </div>
      <div {...stylex.props(styles.shakeHint)}>hold tight…</div>
      {fig && <RevealImage fig={fig} hidden />}
    </div>
  );
}

const rarityText = { common: 'common', rare: 'rare', secret: 'secret' };
const revealNotes = {
  common: 'a lovely everyday little friend',
  rare: 'ooh, a rare one — lucky you!',
  secret: 'incredibly rare. this one shimmers!',
};

function FoundFigure({ fig, landing }: { fig: Figure; landing: Landing }) {
  const { state } = useAppState();
  const { toggleBlindbox, showInCollection, toggleShelf, startBreak, closeComplete, blindBoxNext } =
    useAppActions();
  const isSecret = fig.rarity === 'secret';
  const pendingCount = state.pending.length;
  // Opened from the end of a focus block, whose window is still waiting behind this one.
  const breakMins =
    state.showSessionComplete && state.completeKind === 'pomo-work' && !state.timer.active
      ? Math.round(state.timer.brk / 60)
      : 0;
  const onShelf = state.displayed.includes(fig.id);
  const takeBreak = () => {
    if (state.sound) prepareSound();
    toggleBlindbox();
    startBreak();
  };
  const toBoard = () => {
    toggleBlindbox();
    closeComplete();
  };
  // What to do next, most likely first.
  const nextSteps = [
    ...(breakMins ? [{ label: `take a ${breakMins} min break`, go: takeBreak }] : []),
    ...(pendingCount ? [{ label: `open another (×${pendingCount})`, go: blindBoxNext }] : []),
    { label: 'back to my board', go: toBoard },
  ];

  return (
    <div>
      {isSecret && <div {...stylex.props(styles.secretBadge)}>SECRET FIND</div>}

      <div {...stylex.props(styles.revealStage)}>
        <div {...stylex.props(styles.halo, isSecret && styles.secretHalo)} />
        {isSecret && <div {...stylex.props(styles.ring)} />}
        <div {...stylex.props(styles.revealCard, styles.figureColor(fig.color))}>
          <div {...stylex.props(styles.revealClip)}>
            <RevealImage fig={fig} />
          </div>
        </div>
      </div>

      <h1 id="found-figure" {...stylex.props(styles.revealName)}>
        {fig.name}
      </h1>

      {fig.rarity !== 'common' && (
        <div id="found-rarity" {...stylex.props(styles.rarity, rarityChips[fig.rarity])}>
          {rarityText[fig.rarity]}
        </div>
      )}

      <div id="found-note" {...stylex.props(styles.revealNote)}>
        {revealNotes[fig.rarity]}
      </div>

      <div {...stylex.props(styles.revealActions)}>
        <button
          onClick={() => toggleShelf(fig.id)}
          {...stylex.props(styles.revealButton, styles.quiet)}
        >
          {onShelf ? '✓ on my shelf' : 'add to my shelf'}
        </button>
        <button
          onClick={() => showInCollection(fig.id)}
          {...stylex.props(styles.revealButton, styles.quiet)}
        >
          see my collection
        </button>
      </div>
      {nextSteps.map(({ go, label }, index) => (
        <button
          key={label}
          ref={index === 0 ? landing : undefined}
          aria-describedby={index === 0 ? 'found-figure found-rarity found-note' : undefined}
          onClick={go}
          {...stylex.props(
            styles.revealButton,
            styles.nextStep,
            index === 0 ? styles.likely : styles.quiet,
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function NoBoxes({ landing, onClose }: { landing: Landing; onClose: () => void }) {
  return (
    <div {...stylex.props(styles.emptyPhase)}>
      <h1 ref={landing} tabIndex={-1} {...stylex.props(styles.emptyTitle)}>
        no boxes yet!
      </h1>
      <div {...stylex.props(styles.emptyText)}>
        finish a focus session to earn a blind box.
        <br />
        your shelf is waiting
      </div>
      <button onClick={onClose} {...stylex.props(styles.focusButton)}>
        let's focus
      </button>
    </div>
  );
}

// The shake renders the same image hidden, so the reveal finds it already loaded.
function RevealImage({ fig, hidden = false }: { fig: Figure; hidden?: boolean }) {
  return (
    <img
      src={largeImg(fig.img)}
      alt={hidden ? '' : fig.name}
      hidden={hidden}
      {...stylex.props(styles.revealImage)}
    />
  );
}

const styles = stylex.create({
  card: {
    background: 'linear-gradient(180deg, #FFFDF9, #FDF4FA)',
    borderRadius: '32px',
    padding: { default: '34px 36px 30px', [breakpoints.mobile]: '34px 20px 20px' },
    width: '520px',
    boxShadow: '0 34px 80px rgba(74, 59, 82, 0.35)',
    textAlign: 'center',
    overflow: 'hidden',
  },
  readyTitle: {
    outline: 'none',
    fontFamily: 'Fredoka, sans-serif',
    fontWeight: 600,
    // Clear of the close button.
    fontSize: { default: '28px', [breakpoints.mobile]: '24px' },
    marginInline: { default: null, [breakpoints.mobile]: '20px' },
  },
  readySubtitle: {
    fontSize: '14px',
    color: '#765F80',
    fontWeight: 700,
    marginTop: '4px',
  },
  sets: {
    display: 'grid',
    gridTemplateColumns: {
      default: 'repeat(auto-fit, minmax(130px, 1fr))',
      [breakpoints.mobile]: '1fr 1fr',
    },
    gap: '14px',
    marginTop: '20px',
    maxHeight: 'clamp(200px, 100dvh - 370px, 380px)',
    overflowY: 'auto',
    overscrollBehavior: 'contain',
    padding: '4px',
  },
  set: {
    border: 'none',
    cursor: 'pointer',
    background: 'transparent',
    padding: 0,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '6px',
    transition: 'filter 0.15s ease',
    filter: 'none',
  },
  setHovered: {
    filter: 'brightness(1.06) drop-shadow(0 6px 10px rgba(74, 59, 82, 0.2))',
  },
  setImage: {
    width: '100%',
    aspectRatio: '1',
    objectFit: 'contain',
    mixBlendMode: 'multiply',
  },
  setFallback: {
    width: '100%',
    aspectRatio: '1',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  setFallbackBox: {
    position: 'relative',
    width: '62%',
    height: '58%',
    borderRadius: '16px',
    boxShadow: '0 10px 20px rgba(74, 59, 82, 0.2)',
  },
  ribbon: {
    position: 'absolute',
    background: 'rgba(255,255,255,.7)',
  },
  setRibbonVertical: {
    left: '50%',
    top: 0,
    bottom: 0,
    width: '16px',
    marginLeft: '-8px',
  },
  setRibbonHorizontal: {
    top: '50%',
    left: 0,
    right: 0,
    height: '16px',
    marginTop: '-8px',
  },
  setName: {
    fontSize: '12px',
    fontWeight: 800,
    color: '#765F80',
    lineHeight: 1.25,
  },
  preview: {
    marginTop: '16px',
    height: '150px',
    boxSizing: 'border-box',
    padding: '12px 14px',
    borderRadius: '20px',
    background: '#FBF4FA',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
  },
  previewLabel: {
    fontSize: '11px',
    fontWeight: 900,
    letterSpacing: '1.4px',
    textTransform: 'uppercase',
    color: '#765F80',
  },
  previewFigures: {
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: '8px',
  },
  previewFigure: {
    width: '46px',
    height: '46px',
    borderRadius: '14px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    fontFamily: 'Fredoka, sans-serif',
    fontWeight: 600,
    fontSize: '22px',
    color: '#855425',
  },
  previewSecret: {
    background: 'linear-gradient(135deg, #FFE7A8, #FFD27A)',
  },
  figureColor: (color: string) => ({
    background: color,
  }),
  previewImage: {
    width: '100%',
    height: '100%',
    objectFit: 'contain',
    transform: 'scale(1.3)',
  },
  previewHint: {
    fontSize: '13px',
    color: '#765F80',
    fontWeight: 800,
  },
  shakePhase: {
    padding: '30px 0 20px',
  },
  shakeTitle: {
    outline: 'none',
    fontFamily: 'Fredoka, sans-serif',
    fontWeight: 600,
    fontSize: '26px',
    color: '#765F80',
  },
  shakeStage: {
    marginTop: '34px',
    marginBottom: '22px',
    width: '150px',
    height: '140px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginLeft: 'auto',
    marginRight: 'auto',
  },
  shakeGlow: {
    position: 'absolute',
    inset: '-16px',
    borderRadius: '50%',
    background: 'radial-gradient(circle, rgba(255,197,138,.6), transparent 70%)',
    filter: 'blur(6px)',
    animation: 'ffBreathe 1.1s ease-in-out infinite',
  },
  shakeBox: {
    position: 'relative',
    width: '126px',
    height: '116px',
    borderRadius: '22px',
    boxShadow: '0 14px 28px rgba(74, 59, 82, 0.2)',
    animation: 'ffBoxShake 0.42s ease-in-out infinite',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shakeRibbonVertical: {
    left: '50%',
    top: 0,
    bottom: 0,
    width: '22px',
    marginLeft: '-11px',
  },
  shakeRibbonHorizontal: {
    top: '50%',
    left: 0,
    right: 0,
    height: '22px',
    marginTop: '-11px',
  },
  shakeHint: {
    fontSize: '14px',
    color: '#765F80',
    fontWeight: 800,
    letterSpacing: '0.5px',
  },
  secretBadge: {
    display: 'inline-block',
    marginBottom: '10px',
    padding: '6px 18px',
    borderRadius: '20px',
    fontFamily: 'Fredoka, sans-serif',
    fontWeight: 600,
    fontSize: '16px',
    color: '#744213',
    background: 'linear-gradient(90deg, #FFE7A8, #FFD27A, #FFE9B0, #FFD27A)',
    backgroundSize: '220% 100%',
    animation: 'ffShimmer 2.2s linear infinite',
    boxShadow: '0 6px 16px rgba(255, 197, 138, 0.6)',
  },
  revealStage: {
    position: 'relative',
    marginTop: '8px',
    marginBottom: '6px',
    width: '200px',
    height: '200px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 'auto',
    marginRight: 'auto',
  },
  halo: {
    position: 'absolute',
    inset: 0,
    borderRadius: '50%',
    background: 'radial-gradient(circle, rgba(255,203,225,.7), transparent 68%)',
  },
  secretHalo: {
    background: 'radial-gradient(circle, rgba(255,210,122,.75), transparent 68%)',
  },
  ring: {
    position: 'absolute',
    inset: '-8px',
    borderRadius: '50%',
    background: 'conic-gradient(from 0deg, #FFE7A8, #FFC58A, #FFF0C4, #FFC58A, #FFE7A8)',
    opacity: 0.55,
    filter: 'blur(3px)',
    animation: 'ffRing 5s linear infinite',
  },
  revealCard: {
    position: 'relative',
    width: '150px',
    height: '150px',
    borderRadius: '36px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 14px 30px rgba(74, 59, 82, 0.18)',
    animation: 'ffPop 0.6s cubic-bezier(0.2, 0.9, 0.3, 1.5)',
  },
  revealClip: {
    width: '118px',
    height: '118px',
    overflow: 'hidden',
  },
  revealImage: {
    width: '100%',
    height: '100%',
    objectFit: 'contain',
    transform: 'scale(1.35)',
  },
  revealName: {
    fontFamily: 'Fredoka, sans-serif',
    fontWeight: 600,
    fontSize: '30px',
    marginTop: '8px',
    color: '#4A3B52',
  },
  rarity: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    marginTop: '8px',
    padding: '5px 14px',
    borderRadius: '16px',
    fontWeight: 900,
    fontSize: '12px',
    letterSpacing: '1px',
    textTransform: 'uppercase',
  },
  revealNote: {
    fontSize: '14px',
    color: '#765F80',
    fontWeight: 700,
    marginTop: '12px',
  },
  revealActions: {
    display: 'flex',
    gap: '10px',
    marginTop: '22px',
  },
  revealButton: {
    flex: 1,
    border: 'none',
    cursor: 'pointer',
    borderRadius: '18px',
    padding: '14px',
    fontWeight: 900,
    fontSize: '15px',
  },
  nextStep: {
    width: '100%',
    marginTop: '10px',
  },
  quiet: {
    background: '#F4EEF8',
    color: '#765F80',
    transition: 'background 0.2s ease',
  },
  likely: {
    background: '#FFC58A',
    color: '#744213',
    boxShadow: {
      default: '0 5px 0 #F0AE6C',
      ':active': '0 2px 0 #F0AE6C',
    },
    transform: {
      default: null,
      ':active': 'translateY(3px)',
    },
    transition: 'all 0.12s ease',
  },
  emptyPhase: {
    padding: '26px 10px',
  },
  emptyTitle: {
    outline: 'none',
    fontFamily: 'Fredoka, sans-serif',
    fontWeight: 600,
    fontSize: '24px',
    marginTop: '8px',
  },
  emptyText: {
    fontSize: '14px',
    color: '#765F80',
    fontWeight: 700,
    marginTop: '6px',
    lineHeight: '1.45',
  },
  focusButton: {
    marginTop: '22px',
    border: 'none',
    cursor: 'pointer',
    background: '#F5A0C4',
    color: '#5B2340',
    borderRadius: '16px',
    padding: '13px 26px',
    fontWeight: 900,
    fontSize: '15px',
    boxShadow: {
      default: '0 5px 0 #E27FAB',
      ':active': '0 2px 0 #E27FAB',
    },
    transform: {
      default: null,
      ':active': 'translateY(3px)',
    },
    transition: 'all 0.12s ease',
  },
});

const rarityChips = stylex.create({
  rare: {
    background: '#F4EEF8',
    color: '#765F80',
  },
  secret: {
    background: '#FFE7A8',
    color: '#855425',
  },
});

const boxFill = stylex.create({
  color: (color: string) => ({ background: color }),
});
