import { sessionTable, verificationTable } from '@auth-schema';
import { defineScheduled } from 'void';
import { db, lt } from 'void/db';

export const cron = '17 9 * * *';

// Better Auth removes an expired session only when that browser comes back, so ones nobody returns
// to would keep their IP address and browser type for good.
export default defineScheduled(async () => {
  const now = new Date();
  await db.batch([
    db.delete(sessionTable).where(lt(sessionTable.expiresAt, now)),
    db.delete(verificationTable).where(lt(verificationTable.expiresAt, now)),
  ]);
});
