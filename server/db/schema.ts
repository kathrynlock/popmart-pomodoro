import { integer, sqliteTable, text } from 'void/schema-d1';
import type { Task } from '../../src/types/index.ts';

// One ordered snapshot per account. `revision` guards every write; `guestImports` records
// which browser boards were already imported so a retried import is a no-op.
export const taskBoard = sqliteTable('task_board', {
  id: text('user_id').primaryKey(),
  tasks: text('tasks', { mode: 'json' }).$type<Task[]>().notNull(),
  revision: integer('revision').notNull(),
  guestImports: text('guest_imports', { mode: 'json' }).$type<string[]>().notNull(),
});
