import { defineQueue } from 'void';
import { sendAlerts } from '../alerts.ts';
import type { TimerEnd } from '../push.ts';

// One at a time, so an alert never waits for others to fill a batch.
export const maxBatchSize = 1;
export const maxRetries = 3;
export const retryDelay = 10;

export default defineQueue<TimerEnd>(async (batch) => {
  for (const { body } of batch.messages) await sendAlerts(body);
});
