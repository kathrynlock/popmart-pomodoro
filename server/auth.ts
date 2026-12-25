import { defineAuth } from 'void/auth';

// Google signs people in, and the app never calls Google for them afterwards, so its tokens
// aren't kept.
const withoutTokens = async <Account extends object>(account: Account) => ({
  data: { ...account, accessToken: null, idToken: null, refreshToken: null },
});

async function deleteBoard({ id }: { id: string }) {
  const { db, eq } = await import('void/db');
  const { taskBoard } = await import('./db/schema.ts');
  await db.delete(taskBoard).where(eq(taskBoard.id, id));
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
    deleteUser: {
      enabled: true,
      // The board goes first, so a failure leaves the account in place to try again. It goes again
      // afterwards in case another open device recreated it in between.
      beforeDelete: deleteBoard,
      afterDelete: deleteBoard,
    },
  },
}));
