import { useState } from 'react';

const NAME_KEY = 'focus-friends-user-name';

// null = not asked yet, '' = user skipped
function loadName(): string | null {
  try {
    return localStorage.getItem(NAME_KEY);
  } catch {
    return null;
  }
}

// `save` is missing until the account can take a new name.
export type AccountName = { name: string; save?: (name: string) => Promise<void> };
export type UseAccountName = (typedName: string | null) => AccountName | null; // null while signed out

// The account's name, or the one typed in this browser while signed out.
export function useUserName(useAccountName: UseAccountName) {
  const [typedName, setTypedName] = useState(loadName);
  const account = useAccountName(typedName);

  const saveTypedName = (name: string) => {
    setTypedName(name);
    try {
      localStorage.setItem(NAME_KEY, name);
    } catch {
      // ignore storage failures; name just won't persist
    }
  };

  return {
    userName: account?.name ?? typedName ?? '',
    rename: account ? account.save : saveTypedName,
    askingName: typedName === null && !account,
    saveTypedName,
  };
}
