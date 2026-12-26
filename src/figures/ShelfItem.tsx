import * as stylex from '@stylexjs/stylex';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useAppActions } from '../state/AppContext';
import type { OwnedFigure } from '../state/types';
import { ShelfFigure } from './ShelfFigure';

interface ShelfItemProps {
  figure: OwnedFigure;
  isDragging: boolean;
}

export function ShelfItem({ figure, isDragging }: ShelfItemProps) {
  const { toggleFigureDetail } = useAppActions();
  const {
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging: isSortableDragging,
  } = useSortable({ id: `shelf-${figure.id}` });

  return (
    <button
      ref={setNodeRef}
      {...stylex.props(
        styles.item,
        stylex.defaultMarker(),
        isSortableDragging && styles.grabbing,
        styles.sortable(
          CSS.Transform.toString(transform),
          transition
            ? `${transition}, opacity 200ms ease`
            : 'transform 350ms cubic-bezier(0.25, 0.46, 0.45, 0.94), opacity 200ms ease',
        ),
        isDragging && styles.hidden,
      )}
      onClick={() => toggleFigureDetail(figure.id)}
      {...listeners}
    >
      <ShelfFigure figure={figure} />
    </button>
  );
}

const styles = stylex.create({
  item: {
    position: 'relative',
    border: 'none',
    background: 'transparent',
    cursor: 'grab',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '2px',
    padding: '0 6px',
    flexShrink: 0,
    // Holding a figure to move it would otherwise select it or open the phone's picture menu.
    touchAction: 'manipulation',
    userSelect: 'none',
    WebkitTouchCallout: 'none',
  },
  grabbing: {
    cursor: 'grabbing',
  },
  sortable: (transform: string | undefined, transition: string) => ({
    transform,
    transition,
  }),
  hidden: {
    opacity: 0,
  },
});
