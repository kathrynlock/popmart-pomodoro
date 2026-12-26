import * as stylex from '@stylexjs/stylex';
import { useAppActions, useAppState } from '../state/AppContext';
import {
  canNotify,
  inHomeScreenApp,
  needsHomeScreen,
  notifyAllowed,
  notifyBlocked,
  playChime,
  thisDevice,
} from './alerts';
import { Section } from './Section';
import { sessionStyles } from './sessionStyles';

export function AlertSettings() {
  const { state } = useAppState();
  const { setSettings } = useAppActions();

  // Read on each render: people can change it in the browser's own settings.
  const notifying = state.notify && notifyAllowed();
  const blocked = state.notify && notifyBlocked();
  const toggleNotify = async () => {
    const turnOff = notifying || blocked;
    if (!turnOff && !notifyAllowed()) await Notification.requestPermission();
    setSettings({ notify: !turnOff });
  };
  const toggleSound = () => {
    setSettings({ sound: !state.sound });
    // Turning it on plays it, so people know what to listen for.
    if (!state.sound) void playChime();
  };

  return (
    <Section label="when time's up">
      <div {...stylex.props(sessionStyles.options, styles.alerts)}>
        <button
          onClick={toggleSound}
          aria-pressed={state.sound}
          {...stylex.props(sessionStyles.option, state.sound && sessionStyles.optionSelected)}
        >
          {state.sound ? '🔔 sound on' : '🔕 sound off'}
        </button>
        {canNotify(state.account !== null) && (
          <button
            onClick={() => void toggleNotify()}
            aria-pressed={notifying}
            {...stylex.props(sessionStyles.option, notifying && sessionStyles.optionSelected)}
          >
            {notifying ? '💬 notification on' : '💬 notification off'}
          </button>
        )}
      </div>
      {blocked && (
        <div {...stylex.props(sessionStyles.note)}>
          {inHomeScreenApp
            ? `notifications are off for Focus Friends — you can allow them in your ${thisDevice}'s settings`
            : 'your browser is blocking notifications — you can allow them in its site settings'}
        </div>
      )}
      {needsHomeScreen && state.account !== null && (
        <div {...stylex.props(sessionStyles.note)}>
          to get an alert when your {thisDevice} is locked, add Focus Friends to your Home Screen
          (in the share menu) and open it from there
        </div>
      )}
    </Section>
  );
}

const styles = stylex.create({
  alerts: {
    marginTop: '8px',
  },
});
