import { defineScheduled } from 'void';
import { db, sql } from 'void/db';

export const cron = '17 9 * * *';

// Better Auth removes an expired session only when that browser comes back, so ones nobody returns
// to would keep their IP address and browser type for good.
export default defineScheduled(async () => {
  const now = Date.now();
  await db.batch([
    db.run(sql`delete from session where expiresAt < ${now}`),
    db.run(sql`delete from verification where expiresAt < ${now}`),
  ]);
});
