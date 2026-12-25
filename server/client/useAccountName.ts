import { useEffect } from 'react';
import type { AuthUser } from 'void/auth';
import { auth } from 'void/client/react';
import type { AccountName } from '../../src/App.tsx';
import { storage } from '../../src/services/storage.ts';
import { sessionCheckFailed } from './sessionCheck.ts';

// The name chosen on any device wins. Until there is one, use the name typed in this browser, then
// the first name from Google.
export function useAccountName(typedName: string | null): AccountName | null {
  const session = auth.useSession();
  // The browser client's own type leaves out the fields added in server/auth.ts.
  const user = session.data?.user as AuthUser | undefined;
  const name = user && (user.nickname ?? (typedName || user.name.split(' ')[0]));

  useEffect(() => {
    if (user && name !== undefined) storage.setAccountName(user.id, name);
  }, [name, user]);

  if (session.isPending || sessionCheckFailed(session)) {
    const lastName = storage.getAccountName();
    return lastName === null ? null : { name: lastName };
  }
  if (name === undefined) return null;
  return {
    name,
    save: async (nickname) => {
      const change: Partial<AuthUser> = { nickname };
      const { error } = await auth.updateUser(change as Parameters<typeof auth.updateUser>[0]);
      if (error) throw new Error(error.message);
      await session.refetch();
    },
  };
}
