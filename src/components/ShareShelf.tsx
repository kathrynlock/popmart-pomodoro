import * as stylex from '@stylexjs/stylex';
import { useEffect, useState } from 'react';

export function ShareShelf({ ids }: { ids: string[] }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timeout = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timeout);
  }, [copied]);

  const share = async () => {
    // The link lists the figures and nothing else. server/shelf.ts reads it.
    const url = `${location.origin}/shelf/${ids.join('_')}`;
    if (matchMedia('(pointer: coarse)').matches && navigator.share) {
      // Closing the share sheet rejects too, and needs no message.
      await navigator.share({ title: 'My Focus Friends shelf', url }).catch(() => undefined);
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      window.open(url, '_blank', 'noopener');
    }
  };

  return (
    <button onClick={share} {...stylex.props(styles.button)}>
      <span aria-live="polite">{copied ? 'link copied!' : 'share my shelf'}</span>
    </button>
  );
}

const styles = stylex.create({
  button: {
    cursor: 'pointer',
    border: 'none',
    background: 'transparent',
    color: {
      default: '#B47F4C',
      ':hover': '#E09A5C',
    },
    fontWeight: 900,
    fontSize: '14px',
    whiteSpace: 'nowrap',
    padding: 0,
    transition: 'color 0.2s ease',
  },
});
