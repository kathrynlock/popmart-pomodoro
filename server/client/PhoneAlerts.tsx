import { useEffect, useEffectEvent } from 'react';
import { useAppState } from '../../src/context/AppContext.tsx';
import { canPush, notifyAllowed } from '../../src/services/alerts.ts';

const call = async (method: string, body?: unknown) => {
  const response = await fetch('/api/alerts', {
    method,
    ...(body !== undefined && {
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json' },
    }),
  });
  if (!response.ok) throw new Error(`Alerts answered ${response.status}.`);
  return response;
};

async function update(on: boolean) {
  const { pushManager } = await navigator.serviceWorker.ready;
  const current = await pushManager.getSubscription();
  if (!on) {
    if (!current) return;
    await current.unsubscribe();
    await call('DELETE', { endpoint: current.endpoint });
    return;
  }
  const subscription =
    current ??
    (await pushManager.subscribe({
      applicationServerKey: ((await (await call('GET')).json()) as { key: string }).key,
      userVisibleOnly: true,
    }));
  await call('POST', subscription);
}

let last = Promise.resolve();

// Tells the server whether to alert this phone when the account's timer ends. It repeats that on
// every opening, because browsers replace subscriptions and each sign-in needs its own.
export function PhoneAlerts({ onFail }: { onFail: () => void }) {
  const { notify } = useAppState().state;
  const on = canPush && notify && notifyAllowed();
  const fail = useEffectEvent(onFail);

  useEffect(() => {
    if (!canPush) return;
    last = last
      .then(() => update(on))
      .catch((error: unknown) => {
        console.error('Phone alerts failed:', error);
        if (on && navigator.onLine) fail();
      });
  }, [on]);

  return null;
}
