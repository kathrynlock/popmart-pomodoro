import * as stylex from '@stylexjs/stylex';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useAppActions } from '../state/AppContext';
import type { OwnedFigure } from '../state/types';
import { ShelfFigure } from './ShelfFigure';

export function ShelfItem({ figure }: { figure: OwnedFigure }) {
  const { toggleFigureDetail } = useAppActions();
  const { isDragging, listeners, setNodeRef, transform, transition } = useSortable({
    id: figure.id,
  });

  return (
    <button
      ref={setNodeRef}
      {...stylex.props(
        styles.item,
        stylex.defaultMarker(),
        styles.sortable(
          CSS.Translate.toString(transform),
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
    cursor: 'grab',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '2px',
    padding: '0 6px',
    flexShrink: 0,
  },
  sortable: (transform: string | undefined, transition: string) => ({
    transform,
    transition,
  }),
  hidden: {
    opacity: 0,
  },
});
