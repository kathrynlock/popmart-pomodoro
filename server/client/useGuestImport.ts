import { useState } from 'react';
import { storage } from '../../src/services/storage.ts';
import type { Task } from '../../src/types/index.ts';

const GUEST_BOARD_KEY = 'focus-friends-guest-board';

function readGuestBoardId() {
  try {
    return localStorage.getItem(GUEST_BOARD_KEY);
  } catch {
    return null;
  }
}

// The id is stored before the import is sent, so a retry after a lost response reuses it.
function rememberGuestBoardId() {
  const id = readGuestBoardId() ?? crypto.randomUUID();
  try {
    localStorage.setItem(GUEST_BOARD_KEY, id);
  } catch {
    // Without storage there is no guest board to import.
  }
  return id;
}

// Offers to bring this browser's own tasks into the account. Null when there are none to bring, or
// the account already has them.
export function useGuestImport({
  imported,
  onRefused,
  onUnreachable,
  send,
}: {
  imported: readonly string[]; // ids of the guest boards the account already has
  onRefused: (message: string) => void;
  onUnreachable: () => Promise<unknown>;
  send: (input: {
    importId: string;
    tasks: Task[];
  }) => Promise<{ error?: { message: string } | null }>;
}) {
  const [tasks] = useState(() => storage.getTasks());
  const [guestBoardId, setGuestBoardId] = useState(readGuestBoardId);
  const [importing, setImporting] = useState(false);

  if (!tasks?.length || (guestBoardId && imported.includes(guestBoardId))) return null;

  const start = async () => {
    const importId = rememberGuestBoardId();
    setGuestBoardId(importId);
    setImporting(true);
    try {
      const { error } = await send({ importId, tasks });
      if (error) onRefused(error.message);
    } catch (error) {
      console.error('Guest import failed:', error);
      onRefused("Couldn't reach the sync server, so your tasks weren't brought over yet.");
      await onUnreachable();
    }
    setImporting(false);
  };

  return { count: tasks.length, importing, start };
}
