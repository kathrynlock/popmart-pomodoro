import { defineAuth } from 'void/auth';
import { z } from 'zod';

// Google signs people in, and the app never calls Google for them afterwards, so its tokens
// aren't kept.
const withoutTokens = async <Account extends object>(account: Account) => ({
  data: { ...account, accessToken: null, idToken: null, refreshToken: null },
});

async function deleteSavedData({ id }: { id: string }) {
  const { db, eq } = await import('void/db');
  const { getVoidFatePersistenceKey } = await import('void-fate/persistence');
  const { fateMutationReceipts, focusSession, ownedBox, pushSubscription, shelf, taskBoard } =
    await import('./db/schema.ts');
  await db.batch([
    db.delete(taskBoard).where(eq(taskBoard.id, id)),
    db.delete(ownedBox).where(eq(ownedBox.userId, id)),
    db.delete(focusSession).where(eq(focusSession.userId, id)),
    db
      .delete(fateMutationReceipts)
      .where(eq(fateMutationReceipts.scope, getVoidFatePersistenceKey(id))),
    db.delete(pushSubscription).where(eq(pushSubscription.userId, id)),
    db.delete(shelf).where(eq(shelf.userId, id)),
  ]);
}

export default defineAuth(({ defaults }) => ({
  ...defaults,
  databaseHooks: {
    account: { create: { before: withoutTokens }, update: { before: withoutTokens } },
  },
  // Deleting an account needs a session younger than this. 0 turns that off, because the app asks
  // for confirmation instead of a new sign-in.
  session: { ...defaults.session, freshAge: 0 },
  user: {
    ...defaults.user,
    additionalFields: {
      // What the app calls the person. Null until they choose; empty means no name.
      nickname: {
        type: 'string',
        required: false,
        validator: { input: z.string().trim().max(30).nullable() },
      },
    },
    deleteUser: {
      enabled: true,
      // Saved data goes first, so a failure leaves the account in place to try again. It goes
      // again afterwards in case another open device recreated some in between.
      beforeDelete: deleteSavedData,
      afterDelete: deleteSavedData,
    },
  },
}));
