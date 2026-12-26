import { defineHandler } from 'void';
import { getSession, requireAuth } from 'void/auth';
import { and, db, desc, eq, inArray } from 'void/db';
import { env } from 'void/env';
import { z } from 'zod';
import { pushSubscription } from '../../db/schema.ts';
import { isPushService, publicKey } from '../../push.ts';

const PHONE_LIMIT = 10;

const endpoint = z.string().max(2000).refine(isPushService);
const input = z.object({
  endpoint,
  keys: z.object({
    auth: z.string().regex(/^[\w-]{22}$/),
    p256dh: z.string().regex(/^[\w-]{87}$/),
  }),
});

export const GET = defineHandler((c) => {
  requireAuth(c);
  return c.json({ key: publicKey(env.VAPID_PRIVATE_KEY) });
});

// Adds this phone, or moves it to the account and session that's signed in now.
export const POST = defineHandler(async (c) => {
  const { id: userId } = requireAuth(c);
  const sessionId = getSession()?.session.id;
  if (!sessionId) return c.json({ error: 'Sign in first.' }, 401);
  const parsed = input.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'That phone is not valid.' }, 400);
  const { endpoint, keys } = parsed.data;
  const phone = { ...keys, savedAt: Date.now(), sessionId, userId };
  await db
    .insert(pushSubscription)
    .values({ endpoint, ...phone })
    .onConflictDoUpdate({ set: phone, target: pushSubscription.endpoint });
  const extra = await db
    .select({ endpoint: pushSubscription.endpoint })
    .from(pushSubscription)
    .where(eq(pushSubscription.userId, userId))
    .orderBy(desc(pushSubscription.savedAt))
    .limit(PHONE_LIMIT)
    .offset(PHONE_LIMIT);
  if (extra.length) {
    await db.delete(pushSubscription).where(
      inArray(
        pushSubscription.endpoint,
        extra.map(({ endpoint }) => endpoint),
      ),
    );
  }
  return c.body(null, 204);
});

export const DELETE = defineHandler(async (c) => {
  const { id: userId } = requireAuth(c);
  const parsed = z.object({ endpoint }).safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'That phone is not valid.' }, 400);
  await db
    .delete(pushSubscription)
    .where(
      and(eq(pushSubscription.endpoint, parsed.data.endpoint), eq(pushSubscription.userId, userId)),
    );
  return c.body(null, 204);
});
