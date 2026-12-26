import { useSyncExternalStore } from 'react';

// A value kept outside React, so changing it renders only the components that read it.
export function createStore<Value>(value: Value) {
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (next: Value) => {
      value = next;
      for (const changed of listeners) changed();
    },
    subscribe: (changed: () => void) => {
      listeners.add(changed);
      return () => void listeners.delete(changed);
    },
  };
}

export type Store<Value> = ReturnType<typeof createStore<Value>>;

export const useStore = <Value>({ get, subscribe }: Store<Value>) =>
  useSyncExternalStore(subscribe, get);
