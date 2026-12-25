import { createIndexedDBStorage } from '@nkzw/fate-indexeddb';
import { createPersistence } from '@nkzw/fate/persistence';
import { createFateClient } from 'react-fate/client';
import { getVoidFatePersistenceKey } from 'void-fate/persistence';

const DAY = 86_400_000;

// How long a device can stay offline and still open its board and send its changes.
export const boardPersistence = { maxAge: 30 * DAY, name: 'focus-friends-boards' };

// Only task edits wait for a connection. The timer sends itself again, and a guest import is a click.
export const durableMutations: Array<'board.changeTasks'> = ['board.changeTasks'];

// Signing out removes the account's board from this browser. Changes the account doesn't have yet
// stay until the same person signs in again, unless they deleted the account. Fate keeps the board
// they were made on with them.
export async function forgetBoard(userId: string, { discardPending = false } = {}) {
  if (typeof indexedDB === 'undefined') return;
  const { persistence } = createFateClient({
    persistence: createPersistence({
      autoConnect: false,
      key: getVoidFatePersistenceKey(userId),
      storage: createIndexedDBStorage({ name: boardPersistence.name }),
    }),
    userId,
  });
  if (!persistence) return;
  try {
    await persistence.ready;
    if (discardPending || !persistence.getSnapshot().mutations.length) {
      await persistence.erase({ discardPending });
    } else {
      await persistence.clearCache();
    }
  } catch (error) {
    console.warn('Could not remove the saved board:', error);
  } finally {
    persistence.dispose();
  }
}
