import * as stylex from '@stylexjs/stylex';
import { useState } from 'react';
import { breakpoints } from '../styles/breakpoints.stylex';

interface GreetingProps {
  name: string;
  onRename?: (name: string) => Promise<void> | void;
}

export function Greeting({ name, onRename }: GreetingProps) {
  const [editing, setEditing] = useState(false);
  const [edited, setEdited] = useState(false);

  const close = () => {
    setEditing(false);
    setEdited(true);
  };

  if (editing && onRename) {
    return <NameForm name={name} onClose={close} onRename={onRename} />;
  }
  return (
    <>
      hey there{name && `, ${name}`}!
      <button
        // Takes the focus back from the form it replaces.
        autoFocus={edited}
        disabled={!onRename}
        onClick={() => setEditing(true)}
        aria-label={name ? 'change your name' : 'add your name'}
        title={name ? 'change your name' : 'add your name'}
        {...stylex.props(styles.edit)}
      >
        ✎
      </button>
    </>
  );
}

function NameForm({ name, onClose, onRename }: Required<GreetingProps> & { onClose: () => void }) {
  const [draft, setDraft] = useState(name);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const save = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await onRename(draft.trim());
      onClose();
    } catch (error) {
      console.error('Saving the name failed:', error);
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <form
      onKeyDown={(event) => event.key === 'Escape' && onClose()}
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
      {...stylex.props(styles.form)}
    >
      <input
        aria-label="your name"
        autoFocus
        enterKeyHint="done"
        maxLength={30}
        onChange={(event) => setDraft(event.target.value)}
        onFocus={(event) => event.target.select()}
        placeholder="your name"
        readOnly={busy}
        value={draft}
        {...stylex.props(styles.input)}
      />
      <button disabled={busy} {...stylex.props(styles.button, styles.save)}>
        save
      </button>
      <button disabled={busy} onClick={onClose} type="button" {...stylex.props(styles.button)}>
        cancel
      </button>
      {failed && (
        <span role="alert" {...stylex.props(styles.error)}>
          Couldn't save that. Please try again.
        </span>
      )}
    </form>
  );
}

const styles = stylex.create({
  edit: {
    border: 'none',
    cursor: 'pointer',
    background: 'transparent',
    color: { default: '#765F80', ':hover': { default: null, [breakpoints.mouse]: '#B83D78' } },
    fontFamily: 'inherit',
    fontSize: '20px',
    lineHeight: 1,
    marginLeft: '4px',
    padding: '4px 8px',
    marginBlock: '-4px',
    transition: 'color 0.2s ease',
    verticalAlign: 'middle',
  },
  form: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: '8px',
  },
  // As tall as the greeting it replaces, so nothing below moves.
  input: {
    boxSizing: 'border-box',
    width: { default: '300px', [breakpoints.mobile]: '146px' },
    height: { default: '40px', [breakpoints.mobile]: '30px' },
    border: '2px solid #EADDF0',
    borderRadius: '12px',
    background: '#fff',
    color: '#4A3B52',
    fontFamily: 'inherit',
    fontSize: { default: '22px', [breakpoints.mobile]: '17px' },
    padding: '0 10px',
  },
  button: {
    border: 'none',
    cursor: 'pointer',
    height: { default: '40px', [breakpoints.mobile]: '30px' },
    borderRadius: '12px',
    background: '#fff',
    color: '#765F80',
    fontFamily: 'Nunito, sans-serif',
    fontSize: '13px',
    fontWeight: 900,
    padding: '0 12px',
  },
  save: {
    background: '#F5A0C4',
    color: '#5B2340',
  },
  error: {
    color: '#B8395B',
    fontFamily: 'Nunito, sans-serif',
    fontSize: '13px',
    fontWeight: 800,
  },
});
