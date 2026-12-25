import { defineHandler } from 'void';
import { requireAuth } from 'void/auth';
import { and, db, eq, gte, sql } from 'void/db';
import { z } from 'zod';
import { focusSession, ownedBox, shelf } from '../../db/schema.ts';

// A focus session earns one box, so this is far more than anyone collects.
const BOX_LIMIT = 20_000;

// Devices keep only recent sessions. Older ones stay in the database.
const SESSION_DAYS = 90;

const id = z.string().regex(/^[\w-]{1,64}$/);
const input = z.object({
  boxes: z
    .array(z.object({ color: z.number().int().min(0).max(99), figure: id.nullable(), id }))
    .max(1000),
  displayed: z.array(id).max(500).optional(),
  // Missing from a tab opened before sessions were recorded.
  sessions: z
    .array(
      z.object({
        endedAt: z.number().int().positive(),
        id,
        seconds: z.number().int().min(1).max(86_400),
        task: z.string().max(300).nullable(),
      }),
    )
    .max(1000)
    .default([]),
});

// Adds the sent boxes and sessions, and returns the account's boxes and recent sessions. A box that's already here keeps the
// figure it was first opened with, so sending the same boxes again changes nothing.
export const POST = defineHandler(async (c) => {
  const { id: userId } = requireAuth(c);
  const parsed = input.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'That collection is not valid.' }, 400);
  const { boxes, displayed, sessions } = parsed.data;

  if (boxes.length) {
    if ((await db.$count(ownedBox, eq(ownedBox.userId, userId))) + boxes.length > BOX_LIMIT) {
      return c.json({ error: 'This collection is full.' }, 422);
    }
    // One JSON parameter, because D1 allows 100 parameters in a query.
    await db.run(sql`
      insert into owned_box (user_id, id, color, figure)
      select ${userId}, value ->> 'id', value ->> 'color', value ->> 'figure'
      from json_each(${JSON.stringify(boxes)})
      where true
      on conflict (user_id, id) do update set figure = excluded.figure
      where owned_box.figure is null and excluded.figure is not null
    `);
  }
  if (sessions.length) {
    if (
      (await db.$count(focusSession, eq(focusSession.userId, userId))) + sessions.length >
      BOX_LIMIT
    ) {
      return c.json({ error: 'This focus history is full.' }, 422);
    }
    await db.run(sql`
      insert into focus_session (user_id, id, ended_at, seconds, task)
      select ${userId}, value ->> 'id', value ->> 'endedAt', value ->> 'seconds', value ->> 'task'
      from json_each(${JSON.stringify(sessions)})
      where true
      on conflict (user_id, id) do nothing
    `);
  }
  if (displayed) {
    await db
      .insert(shelf)
      .values({ displayed, userId })
      .onConflictDoUpdate({ set: { displayed }, target: shelf.userId });
  }

  const [saved, [savedShelf], savedSessions] = await db.batch([
    db
      .select({ color: ownedBox.color, figure: ownedBox.figure, id: ownedBox.id })
      .from(ownedBox)
      .where(eq(ownedBox.userId, userId))
      .orderBy(sql`rowid`),
    db.select().from(shelf).where(eq(shelf.userId, userId)),
    db
      .select({
        endedAt: focusSession.endedAt,
        id: focusSession.id,
        seconds: focusSession.seconds,
        task: focusSession.task,
      })
      .from(focusSession)
      .where(
        and(
          eq(focusSession.userId, userId),
          gte(focusSession.endedAt, Date.now() - SESSION_DAYS * 86_400_000),
        ),
      )
      .orderBy(focusSession.endedAt),
  ]);
  c.header('Cache-Control', 'no-store');
  return c.json({
    boxes: saved,
    displayed: savedShelf?.displayed ?? null,
    sessions: savedSessions,
  });
});
