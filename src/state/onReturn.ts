// Calls back when someone comes back to this window, or the connection does: whatever other devices
// did in the meantime may not have arrived. Returns what stops it, so an effect can return it too.
export function onReturn(callback: () => void) {
  const shown = () => {
    if (document.visibilityState === 'visible') callback();
  };
  window.addEventListener('focus', callback);
  window.addEventListener('online', callback);
  document.addEventListener('visibilitychange', shown);
  return () => {
    window.removeEventListener('focus', callback);
    window.removeEventListener('online', callback);
    document.removeEventListener('visibilitychange', shown);
  };
}
