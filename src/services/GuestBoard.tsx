import type { ReactNode } from 'react';
import { FateClient } from 'react-fate';
import { BoardWriter, guestBoard, type LocalBoard } from './tasks';

export function GuestBoard({ children }: { children: ReactNode }) {
  return <LocalBoardProvider board={guestBoard}>{children}</LocalBoardProvider>;
}

export function LocalBoardProvider({
  board,
  children,
}: {
  board: LocalBoard;
  children: ReactNode;
}) {
  return (
    <FateClient client={board.client}>
      <BoardWriter value={board.write}>{children}</BoardWriter>
    </FateClient>
  );
}
