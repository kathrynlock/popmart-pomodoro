// Loads the code that opens the saved board only when there is one to remove.
export async function forgetBoard(userId: string, options?: { discardPending?: boolean }) {
  try {
    await (await import('./savedBoard.ts')).forgetBoard(userId, options);
  } catch (error) {
    console.warn('Could not remove the saved board:', error);
  }
}
