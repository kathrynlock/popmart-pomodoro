import { createFateServer, dataView, type Entity, FateRequestError } from '@nkzw/fate/server';
import { createDrizzleSourceAdapter } from '@nkzw/fate/server/drizzle';
import {
  createVoidFateLive,
  createVoidMutationIdempotency,
  getVoidFatePersistenceKey,
} from 'void-fate/server';
import { waitUntil } from 'void';
import { getSession } from 'void/auth';
import { and, db, eq, sql } from 'void/db';
import { applyChange } from '../../src/services/taskChanges.ts';
import { scheduleAlert } from '../alerts.ts';
import * as schema from '../db/schema.ts';
import {
  appendGuestTasks,
  type ChangeTasksInput,
  changeTasksInput,
  type ImportGuestInput,
  importGuestInput,
  type ReplaceTasksInput,
  replaceTasksInput,
  type SetTimerInput,
  setTimerInput,
  TASK_LIMIT,
} from './board.ts';

type Context = { userId: string | null };
type BoardRow = typeof schema.taskBoard.$inferSelect;
type Resolve<Input = unknown> = { ctx: Context; input: Input; select: Array<string> };

export const taskBoardView = dataView<BoardRow>('TaskBoard')({
  guestImports: true,
  id: true,
  revision: true,
  tasks: true,
  timer: true,
});

export type TaskBoard = Entity<typeof taskBoardView, 'TaskBoard'>;

export const Root = { board: taskBoardView };

// Every read, including Fate's generic byId lookups, sees only the signed-in account's row.
const sources = createDrizzleSourceAdapter<Context>({
  db: ({ userId }) =>
    db.with(
      db
        .$with('task_board', {})
        .as(sql`select * from main."task_board" where "user_id" = ${userId}`),
    ),
  schema,
  views: Root,
});

export const fateLive = createVoidFateLive();

const { taskBoard } = schema;

const requireUser = ({ userId }: Context) => {
  if (!userId) throw new FateRequestError('UNAUTHORIZED', 'Sign in to sync your tasks.');
  return userId;
};

const staleBoard = () =>
  new FateRequestError(
    'VALIDATION_ERROR',
    'Your board changed on another device, so this is the latest version.',
  );

const ensureBoard = (userId: string) =>
  db
    .insert(taskBoard)
    .values({ guestImports: [], id: userId, revision: 0, tasks: [] })
    .onConflictDoNothing();

const readBoard = async (userId: string) => {
  const [board] = await db.select().from(taskBoard).where(eq(taskBoard.id, userId));
  if (!board) throw new Error('The board is gone.');
  return board;
};

// Compare-and-swap: the write lands only if nobody saved since `revision` was read. A saved write
// tells the account's other devices to load what changed.
const saveBoard = async (
  userId: string,
  revision: number,
  next: Pick<BoardRow, 'tasks'> & Partial<Pick<BoardRow, 'guestImports'>>,
) => {
  const saved = await db
    .update(taskBoard)
    .set({ ...next, revision: revision + 1 })
    .where(and(eq(taskBoard.id, userId), eq(taskBoard.revision, revision)))
    .returning({ id: taskBoard.id });
  if (saved.length === 0) return false;
  fateLive.live.update('TaskBoard', userId, { changed: ['guestImports', 'revision', 'tasks'] });
  return true;
};

const resolveBoard = (ctx: Context, userId: string, select: Array<string>) =>
  sources.resolveById({ ctx, id: userId, input: { select }, view: taskBoardView });

export const fateServer = createFateServer({
  context: (): Context => ({ userId: getSession()?.user.id ?? null }),
  // A device sends a change again until it gets an answer. The receipt answers a repeat without
  // saving it twice. Receipts hold no task text: devices ask only for the board's id back.
  idempotency: createVoidMutationIdempotency<Context>({
    db,
    scope: ({ userId }) => (userId ? getVoidFatePersistenceKey(userId) : ''),
    table: schema.fateMutationReceipts,
  }),
  live: {
    authorize: ({ ctx, topic }) =>
      topic.kind === 'entity' && topic.type === 'TaskBoard' && topic.id === ctx.userId,
    bus: fateLive.live,
  },
  mutations: {
    // One edit, applied to the board as it is now, so edits from several devices combine.
    'board.changeTasks': {
      input: changeTasksInput,
      resolve: async ({ ctx, input, select }: Resolve<ChangeTasksInput>) => {
        const userId = requireUser(ctx);
        if (input.id !== userId) throw new FateRequestError('FORBIDDEN', 'That is not your board.');
        await ensureBoard(userId);
        for (let attempt = 0; ; attempt++) {
          const board = await readBoard(userId);
          const tasks = applyChange(board.tasks, input.change);
          if (JSON.stringify(tasks) === JSON.stringify(board.tasks)) break;
          if (tasks.length > TASK_LIMIT) {
            throw new FateRequestError(
              'VALIDATION_ERROR',
              `A board holds up to ${TASK_LIMIT} tasks.`,
            );
          }
          if (await saveBoard(userId, board.revision, { tasks })) break;
          // Someone else keeps saving in between. Not a refusal: the device tries again later.
          if (attempt === 4) throw new Error('The board is busy.');
        }
        return resolveBoard(ctx, userId, select);
      },
      type: 'TaskBoard',
    },
    'board.importGuest': {
      input: importGuestInput,
      resolve: async ({ ctx, input, select }: Resolve<ImportGuestInput>) => {
        const userId = requireUser(ctx);
        await ensureBoard(userId);
        for (let attempt = 0; ; attempt++) {
          const board = await readBoard(userId);
          if (board.guestImports.includes(input.importId)) break;
          const tasks = appendGuestTasks(board.tasks, input.tasks);
          if (tasks.length > TASK_LIMIT) {
            throw new FateRequestError(
              'VALIDATION_ERROR',
              `A board holds up to ${TASK_LIMIT} tasks.`,
            );
          }
          const guestImports = [...board.guestImports, input.importId];
          if (await saveBoard(userId, board.revision, { guestImports, tasks })) break;
          if (attempt === 2) throw staleBoard();
        }
        return resolveBoard(ctx, userId, select);
      },
      type: 'TaskBoard',
    },
    'board.replaceTasks': {
      input: replaceTasksInput,
      resolve: async ({ ctx, input, select }: Resolve<ReplaceTasksInput>) => {
        const userId = requireUser(ctx);
        if (input.id !== userId) throw new FateRequestError('FORBIDDEN', 'That is not your board.');
        if (!(await saveBoard(userId, input.revision, { tasks: input.tasks }))) throw staleBoard();
        return resolveBoard(ctx, userId, select);
      },
      type: 'TaskBoard',
    },
    // The newest change wins. An older one is dropped, and its device gets the newer one back.
    'board.setTimer': {
      input: setTimerInput,
      resolve: async ({ ctx, input, select }: Resolve<SetTimerInput>) => {
        const userId = requireUser(ctx);
        if (input.id !== userId) throw new FateRequestError('FORBIDDEN', 'That is not your timer.');
        const saved = await db
          .update(taskBoard)
          .set({ timer: input.timer })
          .where(
            and(
              eq(taskBoard.id, userId),
              sql`coalesce(${taskBoard.timer} ->> '$.timer.changedAt', 0) < ${input.timer.timer.changedAt}`,
            ),
          )
          .returning({ id: taskBoard.id });
        if (saved.length > 0) {
          fateLive.live.update('TaskBoard', userId, { changed: ['timer'] });
          waitUntil(scheduleAlert(userId, input.timer));
        }
        return resolveBoard(ctx, userId, select);
      },
      type: 'TaskBoard',
    },
  },
  onError: (error, { kind, name }) => console.error(`Fate ${kind} ${name ?? ''} failed:`, error),
  queries: {
    board: {
      resolve: async ({ ctx, select }: Omit<Resolve, 'input'>) => {
        const userId = requireUser(ctx);
        await ensureBoard(userId);
        return resolveBoard(ctx, userId, select);
      },
      type: 'TaskBoard',
    },
  },
  roots: Root,
  sources,
});
