import * as stylex from '@stylexjs/stylex';
import { breakpoints } from '../styles/breakpoints.stylex';
import { useEffect, useState } from 'react';
import { closeWindow } from '../ui/closeWindow';
import { Modal } from '../ui/Modal';
import { ModalCard } from '../ui/ModalCard';

export function ShareShelf({ ids, offShelf }: { ids: string[]; offShelf: string[] }) {
  const [choosing, setChoosing] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timeout = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timeout);
  }, [copied]);

  const share = async (includeCollection: boolean) => {
    setChoosing(false);
    // The link lists the figures and nothing else. server/shelf.ts reads it.
    const extra = includeCollection ? '~' + offShelf.join('_') : '';
    const url = `${location.origin}/shelf/${ids.join('_')}${extra}`;
    if (matchMedia('(pointer: coarse)').matches && navigator.share) {
      // Closing the share sheet rejects too, and needs no message.
      const title = includeCollection ? 'My Focus Friends collection' : 'My Focus Friends shelf';
      await navigator.share({ title, url }).catch(() => undefined);
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      window.open(url, '_blank', 'noopener');
    }
  };

  const choose = ids.length > 0 && offShelf.length > 0;
  const label = ids.length ? 'share my shelf' : 'share my collection';
  return (
    <>
      <button
        onClick={() => (choose ? setChoosing(true) : void share(!ids.length))}
        {...stylex.props(styles.button)}
      >
        <span aria-live="polite">{copied ? 'link copied!' : label}</span>
      </button>
      {choosing && (
        <Modal label="what would you like to share?" onClose={() => setChoosing(false)}>
          <ModalCard style={styles.dialog}>
            <h1 {...stylex.props(styles.title)}>what would you like to share?</h1>
            <p {...stylex.props(styles.note)}>
              Anyone with the link can see the figures you choose. Your name and tasks stay private.
            </p>
            {/* First, so it has the keyboard focus: sharing everything takes a choice. */}
            <button {...stylex.props(styles.choice)} onClick={() => void share(false)}>
              shelf only ({ids.length})
            </button>
            <button
              {...stylex.props(styles.choice, styles.secondary)}
              onClick={() => void share(true)}
            >
              shelf + full collection ({ids.length + offShelf.length})
            </button>
            <button
              {...stylex.props(styles.cancel)}
              onClick={(event) => closeWindow(event.currentTarget, () => setChoosing(false))}
            >
              cancel
            </button>
          </ModalCard>
        </Modal>
      )}
    </>
  );
}

const styles = stylex.create({
  dialog: {
    width: '380px',
    padding: '28px',
    background: '#FFFBF6',
    color: '#4A3B52',
    textAlign: 'center',
  },
  title: { fontFamily: 'Fredoka, sans-serif', fontSize: '26px', lineHeight: 1.1, fontWeight: 600 },
  note: { margin: '14px 0 10px', fontSize: '15px', fontWeight: 700, color: '#6E5A78' },
  choice: {
    width: '100%',
    borderRadius: '16px',
    padding: '12px',
    marginTop: '12px',
    cursor: 'pointer',
    backgroundColor: {
      default: '#FFB8D6',
      ':hover': { default: null, [breakpoints.mouse]: '#F5A0C4' },
    },
    fontWeight: 900,
  },
  secondary: {
    backgroundColor: {
      default: '#EDE3F8',
      ':hover': { default: null, [breakpoints.mouse]: '#E1D0F5' },
    },
  },
  cancel: {
    cursor: 'pointer',
    marginTop: '18px',
    fontSize: '14px',
    fontWeight: 800,
    color: '#6E5A78',
  },
  button: {
    cursor: 'pointer',
    color: {
      default: '#855425',
      ':hover': { default: null, [breakpoints.mouse]: '#5F3A16' },
    },
    fontWeight: 900,
    fontSize: '14px',
    whiteSpace: 'nowrap',
    padding: '4px 0',
    margin: '-4px 0',
    transition: 'color 0.2s ease',
  },
});
