import { useEffect } from 'react';

// Keeps a phone's screen on while the timer counts down. A computer is left alone, since people
// often leave the timer open there while they work on something else.
export function useScreenAwake(on: boolean): void {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator) || !matchMedia('(pointer: coarse)').matches) return;
    let lock: WakeLockSentinel | undefined;
    let ended = false;
    const ask = async () => {
      try {
        lock = await navigator.wakeLock.request('screen');
        if (ended) await lock.release();
      } catch {
        // The phone can refuse, for example when its battery is low.
      }
    };
    const keep = () => {
      if (!document.hidden) void ask();
    };
    keep();
    // Browsers let the screen sleep again once the app is hidden, so ask on each return.
    document.addEventListener('visibilitychange', keep);
    return () => {
      ended = true;
      document.removeEventListener('visibilitychange', keep);
      void lock?.release();
    };
  }, [on]);
}
