import { useState, type ReactNode } from 'react';
import { FateClient } from 'react-fate';
import { BoardWriter, createGuestBoard } from './tasks';

export function GuestBoard({ children }: { children: ReactNode }) {
  const [{ client, write }] = useState(createGuestBoard);
  return (
    <FateClient client={client}>
      <BoardWriter value={write}>{children}</BoardWriter>
    </FateClient>
  );
}
