import type { ReactNode } from 'react';
import { FateClient } from 'react-fate';
import { BoardWriter, guestBoard } from './tasks';

export function GuestBoard({ children }: { children: ReactNode }) {
  return (
    <FateClient client={guestBoard.client}>
      <BoardWriter value={guestBoard.write}>{children}</BoardWriter>
    </FateClient>
  );
}
