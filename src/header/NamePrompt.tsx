import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';
import { Modal } from '../ui/Modal';
import { ModalCard } from '../ui/ModalCard';

interface NamePromptProps {
  onSubmit: (name: string) => void;
  onSkip: () => void;
}

export function NamePrompt({ onSubmit, onSkip }: NamePromptProps) {
  const [name, setName] = useState('');
  const trimmed = name.trim();

  return (
    <Modal label="welcome">
      <ModalCard style={styles.card}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (trimmed) onSubmit(trimmed);
          }}
          {...stylex.props(styles.form)}
        >
          <h1 {...stylex.props(styles.title)}>welcome to Focus Friends!</h1>
          <p {...stylex.props(styles.about)}>
            A cozy focus timer and task board. Finish a session to open a blind box and grow your
            shelf of friends. It's free, and you don't need an account.
          </p>
          <label htmlFor="welcome-name" {...stylex.props(styles.question)}>
            what should we call you?
          </label>
          <input
            id="welcome-name"
            autoFocus
            enterKeyHint="done"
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
          <div {...stylex.props(styles.links)}>
            <a href="/privacy" {...stylex.props(styles.link)}>
              privacy policy
            </a>{' '}
            ·{' '}
            <a href="/terms" {...stylex.props(styles.link)}>
              terms
            </a>
          </div>
        </form>
      </ModalCard>
    </Modal>
  );
}

const styles = stylex.create({
  card: {
    padding: '28px 30px 24px',
    width: '380px',
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: '14px',
  },
  title: {
    margin: 0,
    fontFamily: 'Fredoka, sans-serif',
    fontWeight: 600,
    fontSize: '26px',
    lineHeight: 1.2,
    color: '#4A3B52',
  },
  about: {
    margin: 0,
    fontSize: '15px',
    lineHeight: 1.5,
    fontWeight: 700,
    color: '#6E5A78',
  },
  links: {
    fontSize: '12px',
    fontWeight: 700,
    color: '#765F80',
  },
  link: {
    color: 'inherit',
    paddingBlock: '4px',
  },
  question: {
    fontSize: '14px',
    fontWeight: 800,
    color: '#765F80',
  },
  input: {
    border: { default: '2px solid #F1E9F6', ':focus': '2px solid #9B6FC9' },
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
    color: '#765F80',
    padding: '10px 16px',
    fontWeight: 800,
  },
  submit: {
    background: '#F5A0C4',
    color: '#5B2340',
    padding: '10px 20px',
    fontWeight: 900,
  },
  submitDisabled: {
    cursor: 'default',
    opacity: 0.5,
  },
});
