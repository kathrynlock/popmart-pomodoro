import { sessionTable } from '@auth-schema';
import { and, db, eq, gt } from 'void/db';
import { env } from 'void/env';
import { queues } from 'void/queues';
import { endMessage } from '../src/services/clock.ts';
import type { SyncedTimer } from '../src/types/index.ts';
import { pushSubscription, taskBoard } from './db/schema.ts';
import { encryptPush, isDue, signPush, type Subscription, type TimerEnd } from './push.ts';

// Longer than any timer. A queue holds a message for a day at most.
const LONGEST_WAIT = 12 * 3600;

// Queues an alert for when this timer ends. Nothing cancels it: a timer that changed since then is
// noticed when the alert comes up.
export async function scheduleAlert(userId: string, { timer }: SyncedTimer): Promise<void> {
  const { active, changedAt, endsAt, phase, running } = timer;
  const delaySeconds = Math.ceil((endsAt - Date.now()) / 1000);
  if (!active || !running || delaySeconds <= 0 || delaySeconds > LONGEST_WAIT) return;
  await queues.alerts.send({ changedAt, phase, userId }, { delaySeconds });
}

export async function sendAlerts(end: TimerEnd): Promise<void> {
  const [board] = await db
    .select({ timer: taskBoard.timer })
    .from(taskBoard)
    .where(eq(taskBoard.id, end.userId));
  if (!isDue(end, board?.timer?.timer)) return;
  // Only phones that are still signed in.
  const phones = await db
    .select({
      auth: pushSubscription.auth,
      endpoint: pushSubscription.endpoint,
      p256dh: pushSubscription.p256dh,
    })
    .from(pushSubscription)
    .innerJoin(sessionTable, eq(sessionTable.id, pushSubscription.sessionId))
    .where(and(eq(pushSubscription.userId, end.userId), gt(sessionTable.expiresAt, new Date())));
  const message = JSON.stringify(endMessage(end.phase));
  const results = await Promise.allSettled(phones.map((phone) => send(phone, message)));
  const failed = results.find((result) => result.status === 'rejected');
  // The queue tries again. A phone that already got this alert replaces it with the same one.
  if (failed) throw failed.reason;
}

async function send(phone: Subscription, message: string): Promise<void> {
  const response = await fetch(phone.endpoint, {
    body: await encryptPush(phone, message),
    headers: {
      Authorization: await signPush(phone.endpoint, env.VAPID_PRIVATE_KEY, Date.now()),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      // Seconds to keep trying a phone that's off. Later than that, the alert is no use.
      TTL: '600',
      Urgency: 'high',
    },
    method: 'POST',
  });
  if (response.ok) return;
  if (response.status === 404 || response.status === 410) {
    // The phone turned alerts off or removed the app.
    await db.delete(pushSubscription).where(eq(pushSubscription.endpoint, phone.endpoint));
    return;
  }
  const { host } = new URL(phone.endpoint);
  const problem = `${host} refused an alert: ${response.status} ${(await response.text()).slice(0, 200)}`;
  if (response.status === 429 || response.status >= 500) throw new Error(problem);
  console.error(problem);
}
