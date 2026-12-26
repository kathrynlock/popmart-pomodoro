import type { ReactNode } from 'react';
import { BoardWriter, guestBoard, TaskList, type LocalBoard } from './tasks';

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
    <TaskList value={board.list}>
      <BoardWriter value={board.write}>{children}</BoardWriter>
    </TaskList>
  );
}
