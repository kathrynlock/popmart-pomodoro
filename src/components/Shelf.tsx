import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';
import {
  DndContext,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  closestCorners,
  DragOverlay,
} from '@dnd-kit/core';
import { SortableContext, horizontalListSortingStrategy } from '@dnd-kit/sortable';
import { useAppState, useAppActions } from '../context/AppContext';
import { useFigures } from '../hooks/useFigures';
import { ShareShelf } from './ShareShelf';
import { ShelfItem } from './ShelfItem';
import { smallImg } from '../data/imageSrc';
import { breakpoints } from '../styles/breakpoints.stylex';

export function Shelf({ canShare }: { canShare: boolean }) {
  const { state } = useAppState();
  const { toggleCollection, reorderShelf } = useAppActions();
  const { findFigure, allSets } = useFigures();
  const [draggedFigId, setDraggedFigId] = useState<string | null>(null);
  const [draggedFigData, setDraggedFigData] = useState<any>(null);

  const shelfFigures = state.displayed
    .filter((id) => (state.collection[id] || 0) > 0)
    .map((id) => {
      const found = findFigure(id);
      if (!found) return null;
      const count = state.collection[id] || 0;
      return { ...found.fig, count };
    })
    .filter((f): f is any => f !== null);

  const isEmpty = shelfFigures.length === 0;
  const offShelf = allSets.flatMap((set) =>
    set.figures
      .filter((f) => state.collection[f.id] > 0 && !state.displayed.includes(f.id))
      .map((f) => f.id),
  );

  const sensors = useSensors(
    useSensor(MouseSensor, {
      // A press that moves less than this is a click, which opens the figure's details.
      activationConstraint: {
        distance: 4,
      },
    }),
    // A swipe scrolls the shelf, so moving a figure by touch takes a short hold first.
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
  );

  const handleDragStart = (event: any) => {
    const figIdStr = event.active.id as string;
    if (figIdStr.startsWith('shelf-')) {
      const figId = figIdStr.replace('shelf-', '');
      const fig = shelfFigures.find((f) => f.id === figId);
      setDraggedFigId(figId);
      setDraggedFigData(fig);
    }
  };

  const handleDragMove = (event: any) => {
    const { active, over } = event;

    if (!over) return;

    const overIdStr = over.id as string;
    const figIdStr = active.id as string;

    if (!figIdStr.startsWith('shelf-')) return;

    const figId = figIdStr.replace('shelf-', '');

    if (overIdStr.startsWith('shelf-')) {
      const overFigId = overIdStr.replace('shelf-', '');
      if (figId === overFigId) return;

      const fullOrder = shelfFigures.map((f) => `shelf-${f.id}`);
      const fromIndex = fullOrder.findIndex((id) => id === figIdStr);
      const toIndex = fullOrder.findIndex((id) => id === overIdStr);

      if (fromIndex !== -1 && toIndex !== -1 && fromIndex !== toIndex) {
        const reordered = [...fullOrder];
        const [movedId] = reordered.splice(fromIndex, 1);
        reordered.splice(toIndex, 0, movedId);

        const newOrder = reordered.map((id) => id.replace('shelf-', ''));
        reorderShelf(newOrder);
      }
    }
  };

  const handleDragEnd = () => {
    setDraggedFigId(null);
    setDraggedFigData(null);
  };

  return (
    <section {...stylex.props(styles.section)}>
      <div {...stylex.props(styles.shelf)}>
        <div {...stylex.props(styles.top)}>
          <h2 {...stylex.props(styles.label)}>my shelf</h2>
          <div {...stylex.props(styles.links)}>
            {canShare && (!isEmpty || offShelf.length > 0) && (
              <ShareShelf ids={shelfFigures.map((f) => f.id)} offShelf={offShelf} />
            )}
            <button onClick={toggleCollection} {...stylex.props(styles.collectionLink)}>
              view my collection <span>→</span>
            </button>
          </div>
        </div>

        {isEmpty ? (
          <div {...stylex.props(styles.empty)}>
            <div {...stylex.props(styles.emptyText)}>
              your shelf is empty — pick a few favorites from your collection to display
            </div>
            <button onClick={toggleCollection} {...stylex.props(styles.chooseButton)}>
              choose figures
            </button>
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCorners}
            onDragStart={handleDragStart}
            onDragMove={handleDragMove}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={shelfFigures.map((f) => `shelf-${f.id}`)}
              strategy={horizontalListSortingStrategy}
            >
              <div {...stylex.props(styles.figures)}>
                {shelfFigures.map((fig) => (
                  <ShelfItem key={fig.id} figure={fig} isDragging={draggedFigId === fig.id} />
                ))}
              </div>
            </SortableContext>
            <DragOverlay>
              {draggedFigData ? (
                <div {...stylex.props(styles.dragged)}>
                  <div {...stylex.props(styles.figure)}>
                    <div {...stylex.props(styles.figureClip)}>
                      <img
                        src={smallImg(draggedFigData.img)}
                        alt={draggedFigData.name}
                        {...stylex.props(styles.figureImage)}
                      />
                    </div>
                  </div>
                  <div {...stylex.props(styles.figureName)}>{draggedFigData.name}</div>
                  {draggedFigData.count > 1 && (
                    <span {...stylex.props(styles.figureCount)}>×{draggedFigData.count}</span>
                  )}
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        )}
      </div>
      <div {...stylex.props(styles.plank)} />
    </section>
  );
}

const styles = stylex.create({
  section: {
    position: 'relative',
    zIndex: 5,
    marginTop: 'auto',
    width: '100%',
    flexShrink: 0,
  },
  shelf: {
    position: 'relative',
    width: '100%',
    padding: {
      default: '14px 46px 0',
      [breakpoints.mobile]: '10px 16px 0',
    },
    background: 'linear-gradient(180deg, #FDF0DE, #F9E7CE)',
    boxShadow: '0 -10px 30px rgba(74, 59, 82, 0.06)',
    borderTop: '3px solid #FFFEFB',
  },
  top: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    fontSize: '11px',
    fontWeight: 900,
    letterSpacing: '1.6px',
    textTransform: 'uppercase',
    color: '#855425',
  },
  links: {
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: {
      default: '20px',
      [breakpoints.mobile]: '10px',
    },
  },
  collectionLink: {
    cursor: 'pointer',
    border: 'none',
    background: 'transparent',
    color: {
      default: '#855425',
      ':hover': '#5F3A16',
    },
    fontWeight: 900,
    fontSize: '14px',
    padding: '4px 0',
    margin: '-4px 0',
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    transition: 'color 0.2s ease',
  },
  empty: {
    textAlign: 'center',
    padding: '16px 6px 24px',
  },
  emptyText: {
    fontSize: '13px',
    fontWeight: 700,
    color: '#855425',
  },
  chooseButton: {
    marginTop: '12px',
    cursor: 'pointer',
    border: 'none',
    background: '#fff',
    color: '#855425',
    borderRadius: '14px',
    padding: '9px 18px',
    fontWeight: 900,
    fontSize: '13px',
    boxShadow: '0 4px 10px rgba(74, 59, 82, 0.1)',
  },
  figures: {
    display: 'flex',
    alignItems: 'flex-end',
    justifyContent: { default: 'center', [breakpoints.mobile]: 'flex-start' },
    // On a phone, one row that scrolls sideways, so a big shelf leaves room for the tasks.
    flexWrap: { default: 'wrap', [breakpoints.mobile]: 'nowrap' },
    overflowX: { default: null, [breakpoints.mobile]: 'auto' },
    scrollbarWidth: 'none',
    width: { default: null, [breakpoints.mobile]: 'fit-content' },
    maxWidth: '100%',
    marginInline: 'auto',
    gap: '6px',
    padding: '6px 6px 6px',
    position: 'relative',
  },
  dragged: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '2px',
    padding: '0 6px',
    opacity: 0.95,
  },
  figure: {
    width: '80px',
    height: '80px',
    filter: 'drop-shadow(0 9px 6px rgba(74,59,82,.22))',
  },
  figureClip: {
    width: '100%',
    height: '100%',
    overflow: 'hidden',
  },
  figureImage: {
    width: '100%',
    height: '100%',
    objectFit: 'contain',
    transform: 'scale(1.35)',
  },
  figureName: {
    fontSize: '11px',
    fontWeight: 800,
    color: '#855425',
    maxWidth: '88px',
    textAlign: 'center',
    lineHeight: '1.1',
    height: 'calc(13em / 11)',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  figureCount: {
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
  plank: {
    width: '100%',
    // Extends behind the home bar on phones that have one.
    height: 'calc(22px + env(safe-area-inset-bottom))',
    background: 'linear-gradient(180deg, #ECD4B2, #DFC095)',
    boxShadow: 'inset 0 4px 6px rgba(255, 255, 255, 0.55), 0 6px 16px rgba(74, 59, 82, 0.10)',
  },
});
