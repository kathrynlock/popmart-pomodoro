export { fateMutationReceipts } from 'void-fate/schema-d1';
import { index, integer, primaryKey, sqliteTable, text } from 'void/schema-d1';
import type { SyncedTimer, Task } from '../../src/state/types.ts';

// One ordered snapshot per account. `revision` guards every write; `guestImports` records
// which browser boards were already imported so a retried import is a no-op.
export const taskBoard = sqliteTable('task_board', {
  id: text('user_id').primaryKey(),
  tasks: text('tasks', { mode: 'json' }).$type<Task[]>().notNull(),
  revision: integer('revision').notNull(),
  guestImports: text('guest_imports', { mode: 'json' }).$type<string[]>().notNull(),
  // The focus timer as it was last changed on any device. It has its own stamp, not `revision`.
  timer: text('timer', { mode: 'json' }).$type<SyncedTimer>(),
});

// Every blind box an account has earned. `figure` stays null until the box is opened.
export const ownedBox = sqliteTable(
  'owned_box',
  {
    userId: text('user_id').notNull(),
    id: text('id').notNull(),
    color: integer('color').notNull(),
    figure: text('figure'),
  },
  (table) => [primaryKey({ columns: [table.userId, table.id] })],
);

// Every focus session an account has finished. `task` is the title of the task it was for.
export const focusSession = sqliteTable(
  'focus_session',
  {
    userId: text('user_id').notNull(),
    id: text('id').notNull(),
    endedAt: integer('ended_at').notNull(),
    seconds: integer('seconds').notNull(),
    task: text('task'),
  },
  (table) => [primaryKey({ columns: [table.userId, table.id] })],
);

export const shelf = sqliteTable('shelf', {
  userId: text('user_id').primaryKey(),
  displayed: text('displayed', { mode: 'json' }).$type<string[]>().notNull(),
});

// The phones that get an alert when the account's timer ends. Each belongs to the sign-in it was
// turned on with, so signing out stops its alerts.
export const pushSubscription = sqliteTable(
  'push_subscription',
  {
    endpoint: text('endpoint').primaryKey(),
    auth: text('auth').notNull(),
    p256dh: text('p256dh').notNull(),
    savedAt: integer('saved_at').notNull(),
    sessionId: text('session_id').notNull(),
    userId: text('user_id').notNull(),
  },
  (table) => [index('push_subscription_user').on(table.userId)],
);
