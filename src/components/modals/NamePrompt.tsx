import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';

interface NamePromptProps {
  onSubmit: (name: string) => void;
  onSkip: () => void;
}

export function NamePrompt({ onSubmit, onSkip }: NamePromptProps) {
  const [name, setName] = useState('');
  const trimmed = name.trim();

  return (
    <div {...stylex.props(styles.backdrop)}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (trimmed) onSubmit(trimmed);
        }}
        {...stylex.props(styles.card)}
      >
        <div {...stylex.props(styles.title)}>hey there!</div>
        <div {...stylex.props(styles.question)}>what should we call you?</div>
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={30}
          placeholder="your name"
          {...stylex.props(styles.input)}
        />
        <div {...stylex.props(styles.actions)}>
          <button type="button" onClick={onSkip} {...stylex.props(styles.button, styles.skip)}>
            skip
          </button>
          <button
            type="submit"
            disabled={!trimmed}
            {...stylex.props(styles.button, styles.submit, !trimmed && styles.submitDisabled)}
          >
            continue
          </button>
        </div>
      </form>
    </div>
  );
}

const styles = stylex.create({
  backdrop: {
    position: 'absolute',
    inset: 0,
    zIndex: 100,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'rgba(74, 59, 82, 0.35)',
    backdropFilter: 'blur(4px)',
  },
  card: {
    background: '#fff',
    borderRadius: '26px',
    padding: '28px 30px 24px',
    width: 'min(380px, 90vw)',
    boxShadow: '0 20px 50px rgba(74, 59, 82, 0.25)',
    border: '2px solid #F6EFF7',
    display: 'flex',
    flexDirection: 'column',
    gap: '14px',
  },
  title: {
    fontFamily: 'Fredoka, sans-serif',
    fontWeight: 600,
    fontSize: '28px',
    color: '#4A3B52',
  },
  question: {
    fontSize: '14px',
    fontWeight: 800,
    color: '#B29BB8',
  },
  input: {
    border: '2px solid #F1E9F6',
    borderRadius: '14px',
    padding: '12px 14px',
    fontSize: '16px',
    fontWeight: 800,
    color: '#4A3B52',
    outline: 'none',
    fontFamily: 'inherit',
  },
  actions: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '10px',
    marginTop: '4px',
  },
  button: {
    border: 'none',
    cursor: 'pointer',
    borderRadius: '14px',
    fontSize: '14px',
  },
  skip: {
    background: '#F4EEF8',
    color: '#9B84A6',
    padding: '10px 16px',
    fontWeight: 800,
  },
  submit: {
    background: '#F5A0C4',
    color: '#fff',
    padding: '10px 20px',
    fontWeight: 900,
  },
  submitDisabled: {
    cursor: 'default',
    opacity: 0.5,
  },
});
